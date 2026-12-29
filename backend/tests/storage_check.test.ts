import { S3ServiceException } from "@aws-sdk/client-s3";
import type { S3Client } from "@aws-sdk/client-s3";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";

import { R2MediaStorageDriver } from "../src/modules/media/media-storage.service.js";
import { checkStorage } from "../src/modules/media/storage_check.js";
import { testConfig } from "./route_test_harness.js";

const config = {
  ...testConfig,
  mediaStorageDriver: "s3" as const,
  s3Endpoint: "https://r2.example.test",
  s3Bucket: "media-public",
  s3PrivateBucket: "media-private",
  s3AccessKeyId: "test-access-key",
  s3SecretAccessKey: "test-secret",
  mediaPublicBaseUrl: "https://media.example.test"
};

/** A storage in memory; `refuse` may throw for a command and its bucket. */
function storage(refuse: (command: string, bucket: string) => void = () => {}) {
  const files = new Map<string, Buffer>();
  const client = {
    async send(sent: {
      constructor: { name: string };
      input: { Bucket: string; Key: string; Body?: Buffer };
    }) {
      const { Bucket, Key, Body } = sent.input;
      refuse(sent.constructor.name, Bucket);
      const path = `${Bucket}/${Key}`;
      if (Body) files.set(path, Body);
      if (sent.constructor.name === "DeleteObjectCommand") files.delete(path);
      return { Body: Readable.from([files.get(path) ?? Buffer.alloc(0)]) };
    }
  } as unknown as S3Client;
  const visit = (async (url: string) => {
    const file = files.get(`media-public${new URL(url).pathname}`);
    return new Response(file ? new Uint8Array(file) : null, {
      status: file ? 200 : 404
    });
  }) as typeof fetch;
  return { files, driver: new R2MediaStorageDriver(config, client), visit };
}

function refusal(name: string, status: number) {
  return new S3ServiceException({
    name,
    message: name,
    $fault: "client",
    $metadata: { httpStatusCode: status }
  });
}

describe("checkStorage", () => {
  it("tries both buckets and leaves nothing behind", async () => {
    const { files, driver, visit } = storage();
    await checkStorage(config, driver, visit);
    expect(files.size).toBe(0);
  });

  it.each([
    ["NoSuchBucket", 404, "there is no such bucket"],
    ["SignatureDoesNotMatch", 403, "S3_SECRET_ACCESS_KEY is wrong"],
    ["Unauthorized", 401, "access denied"]
  ])("names the bucket and the reason for %s", async (name, status, reason) => {
    const { driver, visit } = storage((_, bucket) => {
      if (bucket === "media-public") throw refusal(name, status);
    });
    const checked = checkStorage(config, driver, visit);
    await expect(checked).rejects.toThrow(`S3_BUCKET "media-public": ${reason}`);
  });

  it("says when visitors do not get the files", async () => {
    const { files, driver } = storage();
    const missing = (async () => new Response(null, { status: 404 })) as typeof fetch;
    await expect(checkStorage(config, driver, missing)).rejects.toThrow(
      "MEDIA_PUBLIC_BASE_URL https://media.example.test does not show"
    );
    const silent = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(checkStorage(config, driver, silent)).rejects.toThrow(
      "does not answer"
    );
    expect(files.size).toBe(0);
  });
});
