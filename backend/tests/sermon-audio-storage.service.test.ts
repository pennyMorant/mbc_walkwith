import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import type { SermonAudioUpload } from "../src/modules/sermons/sermon_audio_storage_support.js";
import { S3SermonAudioStorageDriver } from "../src/modules/sermons/sermon_audio_s3_storage.js";
import { testConfig } from "./route_test_harness.js";

describe("SermonAudioStorageService", () => {
  it("keeps local audio reads inside the configured media root", async () => {
    const mediaUploadDir = await mkdtemp(join(tmpdir(), "mbc-sermon-media-"));
    const storage = SermonAudioStorageService.fromConfig({
      ...testConfig,
      mediaUploadDir
    });

    try {
      const stored = await save(storage, {
        sermonId: "sermon-1",
        buffer: Buffer.from("safe audio bytes"),
        fileName: "sermon.mp3",
        mimeType: "audio/mpeg"
      });
      expect(stored.storagePath.startsWith(`local:${mediaUploadDir}`)).toBe(true);
      expect(stored.storagePath).toContain("/sermon-audio/");

      const audio = await storage.readAudio({
        storagePath: stored.storagePath,
        mimeType: stored.mimeType,
        rangeHeader: undefined
      });
      expect(await streamText(audio.stream)).toBe("safe audio bytes");

      const outsidePath = join(mediaUploadDir, "outside.mp3");
      await writeFile(outsidePath, "outside audio");
      await expect(
        storage.readAudio({
          storagePath: `local:${outsidePath}`,
          mimeType: "audio/mpeg",
          rangeHeader: undefined
        })
      ).rejects.toMatchObject({
        code: "object_not_found",
        category: "not_found",
        sourceLayer: "capability",
        statusCode: 404
      });
      await expect(
        storage.deleteAudio(`local:${outsidePath}`)
      ).rejects.toMatchObject({
        code: "object_delete_failed",
        category: "validation_error",
        sourceLayer: "capability",
        statusCode: 400,
        retryable: false
      });
      await storage.deleteAudio(stored.storagePath);
      await expect(storage.deleteAudio(stored.storagePath)).resolves.toBeUndefined();
      await expect(
        storage.readAudio({
          storagePath: outsidePath,
          mimeType: "audio/mpeg",
          rangeHeader: undefined
        })
      ).rejects.toMatchObject({
        code: "object_not_found",
        category: "not_found",
        sourceLayer: "capability",
        statusCode: 404
      });
    } finally {
      await rm(mediaUploadDir, { recursive: true, force: true });
    }
  });

  it("returns structured object storage errors for invalid uploads", async () => {
    const storage = new SermonAudioStorageService({
      newStoragePath: () => "memory:unused",
      async saveAudio() {
        throw new Error("driver should not be called");
      },
      async deleteAudio() {},
      async readAudio() {
        throw new Error("driver should not be called");
      }
    });

    await expect(
      Promise.resolve().then(() =>
        save(storage, {
          sermonId: "sermon-1",
          buffer: Buffer.from("not audio"),
          fileName: "sermon.txt",
          mimeType: "text/plain"
        })
      )
    ).rejects.toMatchObject({
      code: "object_upload_failed",
      category: "validation_error",
      sourceLayer: "capability",
      statusCode: 400,
      recoverable: true,
      retryable: false,
      nextAction: "review_request"
    });
    await expect(
      save(storage, {
        sermonId: "sermon-1",
        buffer: Buffer.alloc(0),
        fileName: "sermon.mp3",
        mimeType: "audio/mpeg"
      })
    ).rejects.toMatchObject({
      code: "object_upload_failed",
      category: "validation_error",
      statusCode: 400,
      retryable: false
    });
  });

  it("reports a store that fails to write an accepted file as a retryable 503", async () => {
    const storage = new SermonAudioStorageService({
      newStoragePath: () => "memory:unused",
      async saveAudio() {
        throw new Error("SlowDown: please reduce your request rate");
      },
      async deleteAudio() {},
      async readAudio() {
        throw new Error("driver should not be called");
      }
    });

    await expect(
      save(storage, {
        sermonId: "sermon-1",
        buffer: Buffer.from("audio"),
        fileName: "sermon.mp3",
        mimeType: "audio/mpeg"
      })
    ).rejects.toMatchObject({
      code: "object_upload_failed",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      statusCode: 503,
      recoverable: true,
      retryable: true,
      nextAction: "retry",
      evidence: { sermonId: "sermon-1" }
    });
  });

  it("gives two uploads of one file at the same moment their own path", () => {
    const upload = {
      sermonId: "sermon-1",
      buffer: Buffer.from("audio"),
      fileName: "sermon.mp3",
      mimeType: "audio/mpeg"
    };
    vi.useFakeTimers();
    try {
      for (const storage of [
        SermonAudioStorageService.fromConfig(testConfig),
        new SermonAudioStorageService(
          new S3SermonAudioStorageDriver({ ...testConfig, s3Bucket: "audio" })
        )
      ]) {
        const paths = [upload, upload].map(
          (input) => storage.planAudio(input).storagePath
        );
        expect(paths[0]).toMatch(/-sermon\.mp3$/);
        expect(paths[1]).not.toBe(paths[0]);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports a local disk write failure as a retryable 503", async () => {
    const mediaUploadDir = await mkdtemp(join(tmpdir(), "mbc-sermon-media-"));
    // A file where the audio folder should be makes every write fail.
    await writeFile(join(mediaUploadDir, "sermon-audio"), "not a folder");
    const storage = SermonAudioStorageService.fromConfig({
      ...testConfig,
      mediaUploadDir
    });

    try {
      await expect(
        save(storage, {
          sermonId: "sermon-1",
          buffer: Buffer.from("audio"),
          fileName: "sermon.mp3",
          mimeType: "audio/mpeg"
        })
      ).rejects.toMatchObject({
        code: "object_upload_failed",
        category: "external_dependency_failed",
        statusCode: 503,
        retryable: true
      });
    } finally {
      await rm(mediaUploadDir, { recursive: true, force: true });
    }
  });

  it("wraps provider deletion failures as retryable capability errors", async () => {
    const storage = new SermonAudioStorageService({
      newStoragePath: () => "memory:unused",
      async saveAudio() {
        throw new Error("driver should not be called");
      },
      async deleteAudio() {
        throw new Error("provider unavailable");
      },
      async readAudio() {
        throw new Error("driver should not be called");
      }
    });

    await expect(
      storage.deleteAudio("memory:sermon/audio.mp3")
    ).rejects.toMatchObject({
      code: "object_delete_failed",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      statusCode: 503,
      recoverable: true,
      retryable: true,
      nextAction: "retry"
    });
  });
});

async function streamText(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function save(storage: SermonAudioStorageService, upload: SermonAudioUpload) {
  const planned = storage.planAudio(upload);
  await storage.saveAudio(upload.sermonId, planned, upload.buffer);
  return planned;
}
