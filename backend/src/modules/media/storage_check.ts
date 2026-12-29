import { randomUUID } from "node:crypto";
import { buffer } from "node:stream/consumers";

import type { AppConfig } from "../../config/env.js";
import {
  MediaStorageService,
  type MediaStorageDriver
} from "./media-storage.service.js";

const publicAddressTimeoutMs = 15_000;

/**
 * Stores, reads and deletes a small file in both buckets, as the app does
 * with an upload, and opens the public one as a visitor does. The error says
 * which setting to correct.
 */
export async function checkStorage(
  config: AppConfig,
  storage: MediaStorageDriver = MediaStorageService.fromConfig(config),
  open: typeof fetch = fetch
) {
  for (const publicAccess of [false, true]) {
    const setting = publicAccess ? "S3_BUCKET" : "S3_PRIVATE_BUCKET";
    const bucket = publicAccess ? config.s3Bucket : config.s3PrivateBucket;
    const content = Buffer.from(randomUUID());
    const { storageKey, publicUrl } = storage.plan({
      id: `storage-check-${randomUUID()}`,
      kind: "image",
      publicAccess,
      mimeType: "image/png"
    });
    try {
      await storage.put(storageKey, { mimeType: "image/png", buffer: content });
    } catch (error) {
      throw new Error(`${setting} "${bucket}": ${storageProblem(error)}`);
    }
    try {
      const stored = await storage.read(storageKey).catch((error: unknown) => {
        throw new Error(`${setting} "${bucket}": ${storageProblem(error)}`);
      });
      if (!stored || !(await buffer(stored.stream)).equals(content)) {
        throw new Error(`${setting} "${bucket}": a stored file did not come back.`);
      }
      if (publicUrl) await openAsVisitor(publicUrl, content, open);
    } finally {
      await storage.delete(storageKey).catch(() => undefined);
    }
  }
}

async function openAsVisitor(url: string, content: Buffer, open: typeof fetch) {
  const address = new URL(url).origin;
  let answer: Response;
  try {
    answer = await open(url, {
      signal: AbortSignal.timeout(publicAddressTimeoutMs)
    });
  } catch {
    throw new Error(
      `MEDIA_PUBLIC_BASE_URL ${address} does not answer. Add it to the public bucket as a custom domain; a new one takes a few minutes.`
    );
  }
  if (!answer.ok || !Buffer.from(await answer.arrayBuffer()).equals(content)) {
    throw new Error(
      `MEDIA_PUBLIC_BASE_URL ${address} does not show the files of the public bucket (HTTP ${answer.status}).`
    );
  }
}

/** The provider's reason in words; the app's own errors carry it as cause. */
function storageProblem(error: unknown): string {
  for (let reason = error; reason instanceof Error; reason = reason.cause) {
    const known = knownProblems[reason.name];
    if (known) return known;
    const status = (reason as { $metadata?: { httpStatusCode?: number } })
      .$metadata?.httpStatusCode;
    if (status === 401 || status === 403) return knownProblems.AccessDenied!;
    if (!(reason.cause instanceof Error)) {
      return `${reason.name}: ${reason.message}. Is S3_ENDPOINT right?`;
    }
  }
  return "the storage did not answer.";
}

const knownProblems: Record<string, string> = {
  NoSuchBucket: "there is no such bucket.",
  InvalidAccessKeyId: "S3_ACCESS_KEY_ID is wrong.",
  SignatureDoesNotMatch: "S3_SECRET_ACCESS_KEY is wrong.",
  AccessDenied:
    "access denied. The key needs Object Read & Write for this bucket, and both parts of it must be right."
};
