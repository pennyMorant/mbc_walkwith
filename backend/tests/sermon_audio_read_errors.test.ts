import {
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchBucket,
  NoSuchKey,
  NotFound,
  S3Client,
  S3ServiceException
} from "@aws-sdk/client-s3";
import { mkdtemp, readdir, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { S3SermonAudioStorageDriver } from "../src/modules/sermons/sermon_audio_s3_storage.js";
import { login, testConfig } from "./route_test_harness.js";

const s3Config = { ...testConfig, mediaStorageDriver: "s3" as const, s3Bucket: "sermons" };
const storagePath = "s3:sermons:sermon-audio/sermon-1/1-sermon.mp3";

// Errors as the AWS SDK throws them: a service error carries the HTTP
// status in `$metadata`; a request that got no answer has none.
const providerErrors = {
  notFound: () =>
    new NotFound({ message: "Not Found", $metadata: { httpStatusCode: 404 } }),
  noSuchKey: () =>
    new NoSuchKey({ message: "The specified key does not exist.", $metadata: { httpStatusCode: 404 } }),
  forbidden: () =>
    new S3ServiceException({
      name: "AccessDenied",
      $fault: "client",
      message: "Access Denied",
      $metadata: { httpStatusCode: 403 }
    }),
  unavailable: () =>
    new S3ServiceException({
      name: "ServiceUnavailable",
      $fault: "server",
      message: "Please reduce your request rate.",
      $metadata: { httpStatusCode: 503 }
    }),
  noSuchBucket: () =>
    new NoSuchBucket({ message: "The specified bucket does not exist.", $metadata: { httpStatusCode: 404 } }),
  network: () =>
    Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:9000"), {
      code: "ECONNREFUSED",
      $metadata: { attempts: 3 }
    })
};

// An S3 client whose HeadObject or GetObject fails with `error`.
function storageFailing(command: "head" | "get", error: Error) {
  const client = {
    async send(sent: unknown) {
      if (sent instanceof HeadObjectCommand) {
        if (command === "head") throw error;
        return { ContentLength: 5 };
      }
      if (sent instanceof GetObjectCommand) {
        if (command === "get") throw error;
        return { Body: Readable.from([Buffer.from("audio")]) };
      }
      throw new Error("unexpected command");
    }
  } as unknown as S3Client;
  return new SermonAudioStorageService(new S3SermonAudioStorageDriver(s3Config, client));
}

function readAudio(storage: SermonAudioStorageService) {
  return storage.readAudio({ storagePath, mimeType: "audio/mpeg", rangeHeader: undefined });
}

const notFound = {
  code: "object_not_found",
  category: "not_found",
  statusCode: 404,
  retryable: false
};

const readFailed = {
  code: "object_read_failed",
  category: "external_dependency_failed",
  sourceLayer: "capability",
  statusCode: 503,
  recoverable: true,
  retryable: true,
  nextAction: "retry"
};

describe("S3 sermon audio reads", () => {
  for (const command of ["head", "get"] as const) {
    it(`reports a missing object as not found (${command})`, async () => {
      await expect(readAudio(storageFailing(command, providerErrors.notFound()))).rejects.toMatchObject(notFound);
      await expect(readAudio(storageFailing(command, providerErrors.noSuchKey()))).rejects.toMatchObject(notFound);
    });

    it(`reports any other store failure as a retryable 503 (${command})`, async () => {
      for (const [name, error] of [
        ["403", providerErrors.forbidden()],
        ["503", providerErrors.unavailable()],
        ["missing bucket", providerErrors.noSuchBucket()],
        ["network", providerErrors.network()]
      ] as const) {
        await expect(readAudio(storageFailing(command, error)), name).rejects.toMatchObject(readFailed);
      }
    });
  }

  it("keeps the provider's text and the storage path out of the evidence", async () => {
    const error = await readAudio(storageFailing("get", providerErrors.forbidden())).catch((caught: unknown) => caught);
    expect(error).toMatchObject({
      evidence: { storageDriver: "s3", providerStatus: 403 },
      details: { name: "AccessDenied", message: "Access Denied" }
    });
    expect(JSON.stringify((error as { evidence: unknown }).evidence)).not.toContain("sermon-audio/");
  });

  it("streams the object when both requests succeed", async () => {
    const client = {
      async send(sent: unknown) {
        return sent instanceof HeadObjectCommand
          ? { ContentLength: 5 }
          : { Body: Readable.from([Buffer.from("audio")]) };
      }
    } as unknown as S3Client;
    const storage = new SermonAudioStorageService(new S3SermonAudioStorageDriver(s3Config, client));

    const audio = await readAudio(storage);
    expect(audio).toMatchObject({ sizeBytes: 5, partial: false });
  });
});

describe("local sermon audio reads", () => {
  it("answers 404 only for a missing file and 503 when the disk fails", async () => {
    const mediaUploadDir = await mkdtemp(join(tmpdir(), "mbc-sermon-read-errors-"));
    const app = await buildApp({ ...testConfig, mediaUploadDir });
    try {
      const { accessToken } = await login(app);
      const upload = await app.inject({
        method: "POST",
        url: "/v1/admin/sermons/sermon-romans-hope/audio",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "audio/mpeg",
          "x-file-name": encodeURIComponent("romans-hope.mp3"),
          "x-sermon-revision": "0"
        },
        payload: Buffer.from("demo audio bytes")
      });
      expect(upload.statusCode).toBe(200);
      const audioDir = join(mediaUploadDir, "sermon-audio");
      const [storedFile] = await readdir(audioDir);

      // The audio folder replaced by a file: stat fails with ENOTDIR, which
      // is the disk's failure, not a missing object.
      await rm(audioDir, { recursive: true });
      await writeFile(audioDir, "not a folder");
      const diskFailure = await app.inject({ method: "GET", url: "/v1/sermons/sermon-romans-hope/audio" });
      expect(diskFailure.statusCode).toBe(503);
      expect(diskFailure.json().error).toMatchObject({
        code: "object_read_failed",
        category: "external_dependency_failed",
        retryable: true,
        message: "Internal server error.",
        details: {}
      });
      expect(diskFailure.body).not.toContain(storedFile);

      await unlink(audioDir);
      const missing = await app.inject({ method: "GET", url: "/v1/sermons/sermon-romans-hope/audio" });
      expect(missing.statusCode).toBe(404);
      expect(missing.json().error).toMatchObject({ code: "media_missing", category: "not_found" });
    } finally {
      await app.close();
      await rm(mediaUploadDir, { recursive: true, force: true });
    }
  });
});
