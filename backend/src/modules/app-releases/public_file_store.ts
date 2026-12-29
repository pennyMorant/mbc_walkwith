import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { basename } from "node:path";

import type { AppConfig } from "../../config/env.js";
import { androidAppStorageMissing } from "./android_app_errors.js";

const uploadTimeoutMs = 10 * 60_000;

/** Stores a file of the public bucket and returns its public address. */
export type PublicFileStore = (key: string, content: Buffer) => Promise<string>;

export function publicBucketStore(config: AppConfig): PublicFileStore {
  const { s3Endpoint, s3Bucket, s3AccessKeyId, s3SecretAccessKey } = config;
  const publicBaseUrl = config.mediaPublicBaseUrl?.replace(/\/$/, "");
  if (
    !s3Endpoint ||
    !s3Bucket ||
    !s3AccessKeyId ||
    !s3SecretAccessKey ||
    !publicBaseUrl
  ) {
    throw androidAppStorageMissing();
  }
  const client = new S3Client({
    endpoint: s3Endpoint,
    region: config.s3Region,
    forcePathStyle: config.s3ForcePathStyle,
    credentials: {
      accessKeyId: s3AccessKeyId,
      secretAccessKey: s3SecretAccessKey
    }
  });
  return async (key, content) => {
    await client.send(
      new PutObjectCommand({
        Bucket: s3Bucket,
        Key: key,
        Body: content,
        ContentLength: content.length,
        ContentType: "application/vnd.android.package-archive",
        ContentDisposition: `attachment; filename="${basename(key)}"`,
        CacheControl: "public, max-age=31536000, immutable"
      }),
      { abortSignal: AbortSignal.timeout(uploadTimeoutMs) }
    );
    return `${publicBaseUrl}/${key}`;
  };
}
