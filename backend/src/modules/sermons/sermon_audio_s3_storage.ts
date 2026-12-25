import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { Readable } from "node:stream";

import type { AppConfig } from "../../config/env.js";
import { objectDeleteTimeoutMs } from "../../shared/object_cleanup/object_cleanup_task.js";
import {
  isMissingS3Object,
  objectReadFailed
} from "../media/object_storage_read_errors.js";
import {
  objectDeleteFailed,
  objectNotFound,
  parseRange,
  safeFileName,
  type ReadAudioInput,
  type SaveAudioInput,
  type SermonAudioReadResult,
  type SermonAudioStorageDriver,
  type StoredSermonAudio
} from "./sermon_audio_storage_support.js";

export class S3SermonAudioStorageDriver implements SermonAudioStorageDriver {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: AppConfig, client?: S3Client) {
    if (!config.s3Bucket) {
      throw new Error("S3_BUCKET is required when MEDIA_STORAGE_DRIVER=s3.");
    }
    this.bucket = config.s3Bucket;
    this.client =
      client ??
      new S3Client({
        region: config.s3Region,
        ...(config.s3Endpoint ? { endpoint: config.s3Endpoint } : {}),
        forcePathStyle: config.s3ForcePathStyle,
        ...(config.s3AccessKeyId && config.s3SecretAccessKey
          ? {
              credentials: {
                accessKeyId: config.s3AccessKeyId,
                secretAccessKey: config.s3SecretAccessKey
              }
            }
          : {})
      });
  }

  async saveAudio(input: SaveAudioInput): Promise<StoredSermonAudio> {
    const key = `sermon-audio/${input.sermonId}/${Date.now()}-${safeFileName(
      input.fileName,
      input.mimeType
    )}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
        ContentLength: input.buffer.length
      })
    );

    return {
      storagePath: `s3:${this.bucket}:${key}`,
      url: `/v1/sermons/${input.sermonId}/audio`,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.length,
      uploadedAt: new Date()
    };
  }

  async deleteAudio(storagePath: string | null | undefined) {
    if (!storagePath) {
      return;
    }
    const location = s3Location(storagePath, this.bucket);
    if (!location) {
      throw objectDeleteFailed("Audio storage path is invalid.", undefined, false);
    }
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: location.bucket,
        Key: location.key
      }),
      { abortSignal: AbortSignal.timeout(objectDeleteTimeoutMs) }
    );
  }

  async readAudio(input: ReadAudioInput): Promise<SermonAudioReadResult> {
    const location = s3Location(input.storagePath, this.bucket);
    if (!location) {
      throw objectNotFound("Audio storage path is invalid.", {
        storagePath: input.storagePath
      });
    }
    const head = await this.client
      .send(
        new HeadObjectCommand({
          Bucket: location.bucket,
          Key: location.key
        })
      )
      .catch((error: unknown) => {
        throw audioReadError(input.storagePath, error);
      });
    const sizeBytes = head.ContentLength ?? 0;
    const range = parseRange(input.rangeHeader, sizeBytes);
    const response = await this.client
      .send(
        new GetObjectCommand({
          Bucket: location.bucket,
          Key: location.key,
          Range: `bytes=${range.start}-${range.end}`
        })
      )
      .catch((error: unknown) => {
        throw audioReadError(input.storagePath, error);
      });
    if (!response.Body) {
      // The object answered without its bytes: the store failed, the
      // object is not missing.
      throw objectReadFailed("s3", new Error("GetObject returned no body."));
    }
    return {
      stream: response.Body instanceof Readable
        ? response.Body
        : Readable.from(response.Body as AsyncIterable<Uint8Array>),
      mimeType: input.mimeType,
      sizeBytes,
      rangeStart: range.start,
      rangeEnd: range.end,
      partial: range.partial
    };
  }
}

// Only a missing object is "not found"; any other S3 failure is retryable.
function audioReadError(storagePath: string, error: unknown) {
  return isMissingS3Object(error)
    ? objectNotFound("Audio object was not found.", { storagePath })
    : objectReadFailed("s3", error);
}

function s3Location(
  storagePath: string | null | undefined,
  expectedBucket: string
) {
  if (!storagePath?.startsWith("s3:")) {
    return null;
  }
  const [, bucket, ...keyParts] = storagePath.split(":");
  const key = keyParts.join(":");
  if (!bucket || !key || bucket !== expectedBucket) {
    return null;
  }
  return { bucket, key };
}
