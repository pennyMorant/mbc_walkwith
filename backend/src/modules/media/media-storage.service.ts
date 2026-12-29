import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";

import type { MediaAssetKind } from "@mbc/api-contracts";

import type { AppConfig } from "../../config/env.js";
import {
  objectDeleteTimeoutMs,
  objectStoreTimeoutMs
} from "../../shared/object_cleanup/object_cleanup_task.js";
import { localMediaUploadDir } from "./local_media_path.js";
import {
  mediaObjectDeleteFailed,
  mediaObjectUploadFailed
} from "./media.errors.js";
import {
  isMissingLocalFile,
  isMissingS3Object,
  objectReadFailed
} from "./object_storage_read_errors.js";

export type MediaObjectInput = {
  id: string;
  kind: MediaAssetKind;
  publicAccess: boolean;
  mimeType: string;
  /** The image's small copy, stored beside it. */
  preview?: boolean;
};

export type MediaObjectContent = { mimeType: string; buffer: Buffer };

/** Where a new object goes, known before it is stored. */
export type PlannedMediaObject = {
  storageKey: string;
  publicUrl: string | null;
};

export type MediaRelocationPlan = PlannedMediaObject & {
  sourceStorageKey: string;
  requiresCopy: boolean;
};

export type ReadMediaObjectResult = {
  stream: NodeJS.ReadableStream;
  sizeBytes: number;
};

export interface MediaStorageDriver {
  plan(input: MediaObjectInput): PlannedMediaObject;
  /** Stores the content under a planned key. */
  put(storageKey: string, content: MediaObjectContent): Promise<void>;
  read(storageKey: string): Promise<ReadMediaObjectResult | null>;
  /**
   * Where the object goes when its access changes. A copy gets a key of its
   * own, so two changes at once never store or delete the same object.
   */
  planRelocation(
    storageKey: string,
    input: MediaObjectInput
  ): MediaRelocationPlan;
  copyRelocation(
    plan: MediaRelocationPlan,
    input: MediaObjectInput
  ): Promise<void>;
  delete(storageKey: string): Promise<void>;
}

export class MediaStorageService implements MediaStorageDriver {
  constructor(private readonly driver: MediaStorageDriver) {}

  static fromConfig(config: AppConfig) {
    return new MediaStorageService(
      config.mediaStorageDriver === "s3"
        ? new R2MediaStorageDriver(config)
        : new LocalMediaStorageDriver(config)
    );
  }

  plan(input: MediaObjectInput) {
    return this.driver.plan(input);
  }

  put(storageKey: string, content: MediaObjectContent) {
    return this.driver.put(storageKey, content);
  }

  read(storageKey: string) {
    return this.driver.read(storageKey);
  }

  planRelocation(
    storageKey: string,
    input: MediaObjectInput
  ) {
    return this.driver.planRelocation(storageKey, input);
  }

  copyRelocation(
    plan: MediaRelocationPlan,
    input: MediaObjectInput
  ) {
    return this.driver.copyRelocation(plan, input);
  }

  delete(storageKey: string) {
    return this.driver.delete(storageKey);
  }
}

class LocalMediaStorageDriver implements MediaStorageDriver {
  private readonly uploadDir: string;
  private readonly publicApiBaseUrl: string;

  constructor(config: AppConfig) {
    this.uploadDir = localMediaUploadDir(config, "media");
    this.publicApiBaseUrl = config.publicApiBaseUrl.replace(/\/$/, "");
  }

  plan(input: MediaObjectInput): PlannedMediaObject {
    return {
      storageKey: `local:${objectName(input)}${extensionForMimeType(input.mimeType)}`,
      publicUrl: this.publicUrl(input)
    };
  }

  async put(storageKey: string, content: MediaObjectContent): Promise<void> {
    const fileName = localFileName(storageKey);
    if (!fileName) {
      throw mediaObjectUploadFailed();
    }
    try {
      await mkdir(this.uploadDir, { recursive: true });
      await writeFile(join(this.uploadDir, fileName), content.buffer);
    } catch {
      throw mediaObjectUploadFailed();
    }
  }

  private publicUrl(input: MediaObjectInput) {
    return input.publicAccess
      ? `${this.publicApiBaseUrl}/media/${input.id}/content${input.preview ? "?size=preview" : ""}`
      : null;
  }

  planRelocation(
    storageKey: string,
    input: MediaObjectInput
  ): MediaRelocationPlan {
    if (!localFileName(storageKey)) {
      throw mediaObjectUploadFailed();
    }
    return {
      sourceStorageKey: storageKey,
      storageKey,
      requiresCopy: false,
      publicUrl: this.publicUrl(input)
    };
  }

  async copyRelocation(): Promise<void> {}

  async delete(storageKey: string): Promise<void> {
    const fileName = localFileName(storageKey);
    if (!fileName) {
      throw mediaObjectDeleteFailed();
    }
    try {
      await unlink(join(this.uploadDir, fileName));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw mediaObjectDeleteFailed();
      }
    }
  }

  async read(storageKey: string): Promise<ReadMediaObjectResult | null> {
    const fileName = localFileName(storageKey);
    if (!fileName) {
      return null;
    }
    const path = join(this.uploadDir, fileName);
    try {
      const file = await stat(path);
      return { stream: createReadStream(path), sizeBytes: file.size };
    } catch (error) {
      if (isMissingLocalFile(error)) {
        return null;
      }
      throw objectReadFailed("local", error);
    }
  }
}

export class R2MediaStorageDriver implements MediaStorageDriver {
  private readonly client: S3Client;
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string;

  constructor(config: AppConfig, client?: S3Client) {
    if (
      !config.s3Endpoint ||
      !config.s3Bucket ||
      !config.s3PrivateBucket ||
      !config.s3AccessKeyId ||
      !config.s3SecretAccessKey ||
      !config.mediaPublicBaseUrl
    ) {
      throw new Error("R2 media storage is not fully configured.");
    }
    if (config.s3Bucket === config.s3PrivateBucket) {
      throw new Error("Public and private R2 media buckets must be different.");
    }
    this.publicBucket = config.s3Bucket;
    this.privateBucket = config.s3PrivateBucket;
    this.publicBaseUrl = config.mediaPublicBaseUrl.replace(/\/$/, "");
    this.client =
      client ??
      new S3Client({
        endpoint: config.s3Endpoint,
        region: config.s3Region,
        forcePathStyle: config.s3ForcePathStyle,
        credentials: {
          accessKeyId: config.s3AccessKeyId,
          secretAccessKey: config.s3SecretAccessKey
        }
      });
  }

  plan(input: MediaObjectInput): PlannedMediaObject {
    return this.placeAt(input, objectName(input));
  }

  private placeAt(input: MediaObjectInput, name: string): PlannedMediaObject {
    const prefix = input.publicAccess ? "public" : "private";
    const bucket = input.publicAccess ? this.publicBucket : this.privateBucket;
    const extension = extensionForMimeType(input.mimeType);
    const key = `${prefix}/${input.kind}s/${name}${extension}`;
    return {
      storageKey: `s3:${bucket}:${key}`,
      publicUrl: input.publicAccess ? `${this.publicBaseUrl}/${key}` : null
    };
  }

  async put(storageKey: string, content: MediaObjectContent): Promise<void> {
    const location = this.parseLocation(storageKey);
    if (!location) {
      throw mediaObjectUploadFailed();
    }
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: location.bucket,
          Key: location.key,
          Body: content.buffer,
          ContentType: content.mimeType,
          ContentLength: content.buffer.length,
          CacheControl: "no-store"
        }),
        { abortSignal: AbortSignal.timeout(objectStoreTimeoutMs) }
      );
    } catch (error) {
      throw Object.assign(mediaObjectUploadFailed(), { cause: error });
    }
  }

  async read(storagePath: string): Promise<ReadMediaObjectResult | null> {
    const location = this.parseLocation(storagePath);
    if (!location) {
      return null;
    }
    const response = await this.client
      .send(new GetObjectCommand({ Bucket: location.bucket, Key: location.key }))
      .catch((error: unknown) => {
        if (isMissingS3Object(error)) {
          return null;
        }
        throw objectReadFailed("s3", error);
      });
    if (!response) {
      return null;
    }
    if (!response.Body) {
      // The object answered without its bytes: the store failed.
      throw objectReadFailed("s3", new Error("GetObject returned no body."));
    }
    return {
      stream:
        response.Body instanceof Readable
          ? response.Body
          : Readable.from(response.Body as AsyncIterable<Uint8Array>),
      sizeBytes: response.ContentLength ?? 0
    };
  }

  planRelocation(
    storagePath: string,
    input: MediaObjectInput
  ): MediaRelocationPlan {
    const source = this.parseLocation(storagePath);
    if (!source) {
      throw mediaObjectUploadFailed();
    }
    // Called only when the access changes, so the bucket always does.
    return {
      sourceStorageKey: storagePath,
      ...this.placeAt(input, `${input.id}-${randomUUID()}`),
      requiresCopy: true
    };
  }

  async copyRelocation(
    plan: MediaRelocationPlan,
    input: MediaObjectInput
  ): Promise<void> {
    if (!plan.requiresCopy) return;
    const source = this.parseLocation(plan.sourceStorageKey);
    const target = this.parseLocation(plan.storageKey);
    if (!source || !target) throw mediaObjectUploadFailed();
    try {
      await this.client.send(
        new CopyObjectCommand({
          Bucket: target.bucket,
          Key: target.key,
          CopySource: `${source.bucket}/${source.key}`,
          ContentType: input.mimeType,
          MetadataDirective: "REPLACE",
          CacheControl: "no-store"
        }),
        { abortSignal: AbortSignal.timeout(objectStoreTimeoutMs) }
      );
    } catch {
      throw mediaObjectUploadFailed();
    }
  }

  async delete(storagePath: string): Promise<void> {
    const location = this.parseLocation(storagePath);
    if (!location) {
      throw mediaObjectDeleteFailed();
    }
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: location.bucket, Key: location.key }),
        { abortSignal: AbortSignal.timeout(objectDeleteTimeoutMs) }
      );
    } catch {
      throw mediaObjectDeleteFailed();
    }
  }

  private parseLocation(storagePath: string) {
    for (const bucket of [this.publicBucket, this.privateBucket]) {
      const prefix = `s3:${bucket}:`;
      if (storagePath.startsWith(prefix)) {
        const key = storagePath.slice(prefix.length);
        return key ? { bucket, key } : null;
      }
    }
    return null;
  }
}

function objectName(input: MediaObjectInput) {
  return input.preview ? `${input.id}-preview` : input.id;
}

function localFileName(storageKey: string) {
  if (!storageKey.startsWith("local:")) {
    return null;
  }
  const fileName = storageKey.slice("local:".length);
  return !fileName || fileName.includes("/") || fileName.includes("\\")
    ? null
    : fileName;
}

function extensionForMimeType(mimeType: string) {
  return {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/avif": ".avif"
  }[mimeType] ?? ".bin";
}
