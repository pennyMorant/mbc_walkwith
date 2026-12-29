import {
  GetObjectCommand,
  NoSuchBucket,
  NoSuchKey,
  S3Client,
  S3ServiceException
} from "@aws-sdk/client-s3";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";

import {
  MediaStorageService,
  R2MediaStorageDriver
} from "../src/modules/media/media-storage.service.js";
import { testConfig } from "./route_test_harness.js";

const r2Config = {
  ...testConfig,
  mediaStorageDriver: "s3" as const,
  s3Endpoint: "https://r2.example.test",
  s3Bucket: "media-public",
  s3PrivateBucket: "media-private",
  s3AccessKeyId: "test-access-key",
  s3SecretAccessKey: "test-secret",
  mediaPublicBaseUrl: "https://media.example.test"
};
const storageKey = "s3:media-private:private/images/asset-1.png";

function storageWhoseGetObject(result: () => unknown) {
  const client = {
    async send(sent: unknown) {
      if (!(sent instanceof GetObjectCommand)) {
        throw new Error("unexpected command");
      }
      return result();
    }
  } as unknown as S3Client;
  return new MediaStorageService(new R2MediaStorageDriver(r2Config, client));
}

const readFailed = {
  code: "object_read_failed",
  category: "external_dependency_failed",
  sourceLayer: "capability",
  statusCode: 503,
  retryable: true,
  nextAction: "retry"
};

describe("R2 media reads", () => {
  it("reads a missing object as absent", async () => {
    const storage = storageWhoseGetObject(() => {
      throw new NoSuchKey({ message: "The specified key does not exist.", $metadata: { httpStatusCode: 404 } });
    });

    await expect(storage.read(storageKey)).resolves.toBeNull();
  });

  it("reports any other store failure as a retryable 503", async () => {
    const failures: Array<[string, Error]> = [
      [
        "403",
        new S3ServiceException({
          name: "AccessDenied",
          $fault: "client",
          message: "Access Denied",
          $metadata: { httpStatusCode: 403 }
        })
      ],
      [
        "503",
        new S3ServiceException({
          name: "ServiceUnavailable",
          $fault: "server",
          message: "Please reduce your request rate.",
          $metadata: { httpStatusCode: 503 }
        })
      ],
      [
        "missing bucket",
        new NoSuchBucket({ message: "The specified bucket does not exist.", $metadata: { httpStatusCode: 404 } })
      ],
      [
        "network",
        Object.assign(new Error("getaddrinfo ENOTFOUND r2.example.test"), {
          code: "ENOTFOUND",
          $metadata: { attempts: 3 }
        })
      ]
    ];

    for (const [name, error] of failures) {
      const storage = storageWhoseGetObject(() => {
        throw error;
      });
      await expect(storage.read(storageKey), name).rejects.toMatchObject(readFailed);
    }
  });

  it("reports an answer without a body as the store's failure", async () => {
    const storage = storageWhoseGetObject(() => ({ ContentLength: 3 }));

    await expect(storage.read(storageKey)).rejects.toMatchObject(readFailed);
  });

  it("streams the object when it is there", async () => {
    const storage = storageWhoseGetObject(() => ({
      Body: Readable.from([Buffer.from("png")]),
      ContentLength: 3
    }));

    await expect(storage.read(storageKey)).resolves.toMatchObject({ sizeBytes: 3 });
  });
});

describe("local media reads", () => {
  it("reads only a missing file as absent", async () => {
    const mediaUploadDir = await mkdtemp(join(tmpdir(), "mbc-media-read-errors-"));
    const storage = MediaStorageService.fromConfig({ ...testConfig, mediaUploadDir });
    try {
      await mkdir(join(mediaUploadDir, "media"));
      await expect(storage.read("local:missing.png")).resolves.toBeNull();

      // The media folder replaced by a file: ENOTDIR is the disk's failure.
      await rm(join(mediaUploadDir, "media"), { recursive: true });
      await writeFile(join(mediaUploadDir, "media"), "not a folder");
      await expect(storage.read("local:asset.png")).rejects.toMatchObject({
        ...readFailed,
        evidence: { storageDriver: "local" }
      });
    } finally {
      await rm(mediaUploadDir, { recursive: true, force: true });
    }
  });
});

describe("media storage writes", () => {
  const photo = {
    id: "asset-1",
    kind: "image" as const,
    publicAccess: true,
    mimeType: "image/png"
  };
  const failingDriver = () => {
    const client = new S3Client({ region: "auto" });
    client.send = () => Promise.reject(new Error("SlowDown"));
    return new R2MediaStorageDriver(r2Config, client);
  };

  it("names a failed deletion and a failed upload for what they are", async () => {
    const storage = failingDriver();
    await expect(storage.delete(storageKey)).rejects.toMatchObject({
      code: "object_delete_failed",
      statusCode: 503,
      retryable: true
    });
    await expect(
      storage.put(storageKey, { mimeType: "image/png", buffer: Buffer.from("x") })
    ).rejects.toMatchObject({
      code: "object_upload_failed",
      statusCode: 503,
      retryable: true
    });
    const local = MediaStorageService.fromConfig({
      ...testConfig,
      mediaStorageDriver: "local"
    });
    await expect(local.delete("local:../outside.png")).rejects.toMatchObject({
      code: "object_delete_failed"
    });
  });

  it("gives each copy of a photo a key of its own", () => {
    const storage = failingDriver();
    const copies = [1, 2].map(() => storage.planRelocation(storageKey, photo));
    expect(copies[0]).toMatchObject({
      sourceStorageKey: storageKey,
      requiresCopy: true
    });
    expect(copies[0]!.storageKey).toMatch(
      /^s3:media-public:public\/images\/asset-1-[0-9a-f-]{36}\.png$/
    );
    expect(copies[1]!.storageKey).not.toBe(copies[0]!.storageKey);
  });
});
