import type { S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMediaCleanupRepository } from "../src/modules/media/in_memory_media_cleanup.repository.js";
import {
  MediaStorageService,
  R2MediaStorageDriver
} from "../src/modules/media/media-storage.service.js";
import type { MediaCleanupRepository } from "../src/modules/media/media_cleanup.repository.js";
import { MediaCleanupService } from "../src/modules/media/media_cleanup.service.js";
import { PostgresMediaCleanupRepository } from "../src/modules/media/postgres_media_cleanup.repository.js";
import { InMemorySermonAudioCleanupRepository } from "../src/modules/sermons/in_memory_sermon_audio_cleanup.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import type { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import type { SermonAudioCleanupRepository } from "../src/modules/sermons/sermon_audio_cleanup.repository.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import { S3SermonAudioStorageDriver } from "../src/modules/sermons/sermon_audio_s3_storage.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  firstCleanupAttemptAt,
  objectStoreTimeoutMs
} from "../src/shared/object_cleanup/object_cleanup_task.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const database = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
const audit = new InMemoryAuditRepository();

type Cleanup = {
  schedule(ownerId: string, key: string): Promise<{ id: string }>;
  discardUnbound(ownerId: string, key: string): Promise<void>;
  retry(id: string, actorUserId: string | null): Promise<unknown>;
  status(id: string): Promise<string | undefined>;
};
type Remove = (key: string) => Promise<void>;

const reason = "unbound_upload" as const;

function mediaCleanup(repository: MediaCleanupRepository) {
  return (remove: Remove, now: () => Date): Cleanup => {
    const service = new MediaCleanupService(
      repository,
      { delete: remove } as unknown as MediaStorageService,
      audit,
      now
    );
    return {
      schedule: (mediaAssetId, storageKey) =>
        service.schedule({ mediaAssetId, storageKey, reason }),
      discardUnbound: (id, key) => service.discardUnbound(id, key),
      retry: (id, actor) => service.retry(id, actor),
      status: async (id) => (await repository.getById(id))?.status
    };
  };
}

function sermonCleanup(repository: SermonAudioCleanupRepository) {
  return (remove: Remove, now: () => Date): Cleanup => {
    const service = new SermonAudioCleanupService(
      repository,
      { deleteAudio: remove } as unknown as SermonAudioStorageService,
      audit,
      now
    );
    return {
      schedule: (sermonId, storagePath) =>
        service.schedule({ sermonId, storagePath, reason }),
      discardUnbound: (id, key) => service.discardUnbound(id, key),
      retry: (id, actor) => service.retry(id, actor),
      status: async (id) => (await repository.getById(id))?.status
    };
  };
}

const cleanups = [
  {
    name: "a photo in memory",
    create: mediaCleanup(new InMemoryMediaCleanupRepository(audit))
  },
  {
    name: "sermon audio in memory",
    create: sermonCleanup(new InMemorySermonAudioCleanupRepository(audit))
  },
  ...(database
    ? [
        {
          name: "a photo in Postgres",
          create: mediaCleanup(new PostgresMediaCleanupRepository(database.db))
        },
        {
          name: "sermon audio in Postgres",
          create: sermonCleanup(
            new PostgresSermonAudioCleanupRepository(database.db)
          )
        }
      ]
    : [])
];

describe.each(cleanups)("discarding $name", ({ create }) => {
  it("deletes an object stored while an attempt was already deleting it", async () => {
    const objects = new Set<string>();
    const key = `synthetic:${randomUUID()}`;
    const ownerId = randomUUID();
    let finishFirst!: () => void;
    const firstFinishes = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    let removals = 0;
    let firstLooked!: () => void;
    const firstRemoval = new Promise<void>((resolve) => {
      firstLooked = resolve;
    });
    const clock = { now: new Date("2001-01-01T00:00:00.000Z") };
    const cleanup = create(
      async (stored) => {
        objects.delete(stored);
        removals += 1;
        if (removals === 1) {
          firstLooked();
          await firstFinishes;
        }
      },
      () => clock.now
    );
    const task = await cleanup.schedule(ownerId, key);
    clock.now = new Date("2001-01-01T00:16:00.000Z");
    const attempt = cleanup.retry(task.id, null);
    await firstRemoval;

    objects.add(key);
    clock.now = new Date("2001-01-01T00:16:01.000Z");
    await cleanup.discardUnbound(ownerId, key);
    finishFirst();
    await attempt;

    expect([...objects]).toEqual([]);
    expect(removals).toBe(2);
    expect(await cleanup.status(task.id)).toBe("succeeded");
  });
});

afterAll(() => database?.close());

describe("storing an object", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives up well before the object's cleanup is due", async () => {
    const graceMs = firstCleanupAttemptAt(reason, new Date(0)).getTime();
    expect(objectStoreTimeoutMs).toBeLessThanOrEqual(graceMs / 2);

    // The store never answers; only the signal ends the request.
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => AbortSignal.abort(new Error("timed out")));
    const client = {
      send: (_command: unknown, options?: { abortSignal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          if (options?.abortSignal?.aborted) reject(options.abortSignal.reason);
        })
    } as unknown as S3Client;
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
    const media = new MediaStorageService(
      new R2MediaStorageDriver(config, client)
    );
    const image = {
      id: "asset-1",
      kind: "image" as const,
      publicAccess: true,
      mimeType: "image/png"
    };
    const source = "s3:media-private:private/images/asset-1.png";
    const content = { buffer: Buffer.from("image"), mimeType: "image/png" };
    const failed = { code: "object_upload_failed" };
    await expect(media.put(source, content)).rejects.toMatchObject(failed);
    await expect(
      media.copyRelocation(media.planRelocation(source, image), image)
    ).rejects.toMatchObject(failed);
    await expect(
      new S3SermonAudioStorageDriver(config, client).saveAudio({
        storagePath: "s3:media-public:sermon-audio/sermon-1/audio.mp3",
        mimeType: "audio/mpeg",
        buffer: Buffer.from("audio")
      })
    ).rejects.toThrow("timed out");
    expect(timeout.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [objectStoreTimeoutMs])
    );
  });
});
