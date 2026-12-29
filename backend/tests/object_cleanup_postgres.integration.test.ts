import { randomUUID } from "node:crypto";
import type { MediaAsset } from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { mediaUploadAudit } from "../src/modules/media/media_audit.js";
import { MediaStorageService } from "../src/modules/media/media-storage.service.js";
import { MediaCleanupService } from "../src/modules/media/media_cleanup.service.js";
import { PostgresMediaRepository } from "../src/modules/media/postgres-media.repository.js";
import { PostgresMediaCleanupRepository } from "../src/modules/media/postgres_media_cleanup.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../src/shared/db/schema/media.js";
import {
  sermonAudioCleanupTasks,
  sermons
} from "../src/shared/db/schema/sermons.js";
import { newClientRequest } from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const minute = 60_000;

describeIfDatabase("object cleanup claims in Postgres", () => {
  const cleanups: (() => Promise<unknown>)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  // Each test runs in its own far past, where the tasks other test files
  // schedule meanwhile are not due.
  let year = 1990;
  function setup() {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    cleanups.push(close);
    const mediaId = randomUUID();
    cleanups.push(async () => {
      await db.delete(mediaAssets).where(eq(mediaAssets.id, mediaId));
      await db
        .delete(mediaObjectCleanupTasks)
        .where(eq(mediaObjectCleanupTasks.mediaAssetId, mediaId));
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, mediaId));
    });
    year += 1;
    const clock = { now: new Date(`${year}-01-01T00:00:00.000Z`) };
    const deleted: string[] = [];
    const storage = {
      fails: false,
      service: new MediaStorageService({
        plan: () => {
          throw new Error("not used");
        },
        put: () => Promise.reject(new Error("not used")),
        read: () => Promise.reject(new Error("not used")),
        planRelocation: () => {
          throw new Error("not used");
        },
        copyRelocation: () => Promise.reject(new Error("not used")),
        delete: async (key) => {
          deleted.push(key);
          if (storage.fails) throw new Error("storage unavailable");
        }
      })
    };
    // Two API processes over one database.
    const services = [0, 1].map(
      () =>
        new MediaCleanupService(
          new PostgresMediaCleanupRepository(db),
          storage.service,
          new PostgresAuditRepository(db),
          () => clock.now
        )
    );
    const key = (name: string) => `s3:synthetic:${mediaId}/${name}.png`;
    return {
      db,
      mediaId,
      clock,
      deleted,
      storage,
      services,
      service: services[0]!,
      repository: new PostgresMediaCleanupRepository(db),
      media: new PostgresMediaRepository(db),
      key
    };
  }

  it("shares due tasks between processes and backs off after a failure", async () => {
    const { services, service, storage, deleted, clock, mediaId, key } =
      setup();
    const keys = ["a", "b", "c"].map(key);
    for (const storageKey of keys) {
      await service.schedule({
        mediaAssetId: mediaId,
        storageKey,
        reason: "relocated_source"
      });
    }
    storage.fails = true;
    const attempts = await Promise.all(
      [...services, ...services].map((process) => process.retryNextDue())
    );
    expect(attempts.filter(Boolean)).toHaveLength(3);
    expect([...deleted].sort()).toEqual(keys);

    clock.now = new Date(clock.now.getTime() + minute - 1);
    expect(await service.retryNextDue()).toBeNull();
    clock.now = new Date(clock.now.getTime() + 1);
    storage.fails = false;
    expect(await service.retryNextDue()).toMatchObject({
      status: "succeeded",
      attempts: 2
    });
  });

  it("keeps a new upload's grace period, then deletes the abandoned object", async () => {
    const { service, deleted, clock, mediaId, key } = setup();
    await service.schedule({
      mediaAssetId: mediaId,
      storageKey: key("new"),
      reason: "unbound_upload"
    });
    clock.now = new Date(clock.now.getTime() + 14 * minute);
    expect(await service.retryNextDue()).toBeNull();
    clock.now = new Date(clock.now.getTime() + minute);
    expect(await service.retryNextDue()).toMatchObject({ status: "succeeded" });
    expect(deleted).toEqual([key("new")]);
  });

  it("drops the task of an object that is in use instead of deleting it", async () => {
    const { db, service, repository, media, deleted, clock, mediaId, key } =
      setup();
    const upload = await service.schedule({
      mediaAssetId: mediaId,
      storageKey: key("bound"),
      reason: "unbound_upload"
    });
    await media.create(asset(mediaId, key("bound")), newClientRequest(), upload.id, uploadAudit);
    // A second relocation that started before the first one committed.
    const stray = await service.schedule({
      mediaAssetId: mediaId,
      storageKey: key("bound"),
      reason: "unbound_upload"
    });
    await service.processBestEffort(key("bound"), "unbound_upload");
    clock.now = new Date(clock.now.getTime() + 60 * minute);
    expect(await service.retryNextDue()).toBeNull();
    expect(deleted).toEqual([]);
    expect(await repository.getById(stray.id)).toBeNull();
    expect(
      await db.select().from(mediaAssets).where(eq(mediaAssets.id, mediaId))
    ).toHaveLength(1);
  });

  it("never binds an object whose deletion may have started", async () => {
    const { service, repository, media, clock, mediaId, key } = setup();
    const upload = await service.schedule({
      mediaAssetId: mediaId,
      storageKey: key("claimed"),
      reason: "unbound_upload"
    });
    const later = new Date(clock.now.getTime() + 15 * minute);
    const claimed = await repository.claim({ due: true }, later);
    expect(claimed?.id).toBe(upload.id);
    await expect(
      media.create(asset(mediaId, key("claimed")), newClientRequest(), upload.id, uploadAudit)
    ).rejects.toThrow("cleanup candidate was not found");

    // Nor after the attempt gave its claim up without a result.
    await repository.expireClaim(claimed!, later);
    await expect(
      media.create(asset(mediaId, key("claimed")), newClientRequest(), upload.id, uploadAudit)
    ).rejects.toThrow("cleanup candidate was not found");
    expect(await media.getById(mediaId)).toBeNull();
    expect((await repository.claim({ due: true }, later))?.id).toBe(upload.id);
  });

  it("starts a failed deletion over when its object is scheduled again", async () => {
    const { service, repository, storage, clock, mediaId, key } = setup();
    const input = { mediaAssetId: mediaId, storageKey: key("public") };
    await service.schedule({ ...input, reason: "relocated_source" });
    storage.fails = true;
    await service.retryNextDue();

    clock.now = new Date(clock.now.getTime() + 5 * minute);
    const returned = await service.schedule({
      ...input,
      reason: "unbound_upload"
    });
    expect(returned).toMatchObject({ status: "pending", attempts: 0 });
    expect(await service.retryNextDue()).toBeNull();

    // While the object is being deleted, its task cannot start over.
    await repository.claim(
      { key: key("public"), reason: "unbound_upload" },
      clock.now
    );
    await expect(
      service.schedule({ ...input, reason: "unbound_upload" })
    ).rejects.toThrow("is being attempted");
  });

  it("claims sermon audio the same way and keeps bound audio", async () => {
    const { db, clock } = setup();
    const repository = new PostgresSermonAudioCleanupRepository(db);
    const [sermon] = await db
      .insert(sermons)
      .values({
        title: "Synthetic cleanup sermon",
        speaker: "Synthetic Speaker",
        sermonDate: new Date("2026-07-12"),
        audioStoragePath: `memory:${randomUUID()}`
      })
      .returning();
    cleanups.push(async () => {
      await db
        .delete(sermonAudioCleanupTasks)
        .where(eq(sermonAudioCleanupTasks.sermonId, sermon!.id));
      await db.delete(sermons).where(eq(sermons.id, sermon!.id));
    });
    const schedule = (storagePath: string) =>
      repository.schedule(
        { sermonId: sermon!.id, storagePath, reason: "audio_replaced" },
        clock.now
      );
    const bound = await schedule(sermon!.audioStoragePath!);
    const orphan = await schedule(`memory:${randomUUID()}`);

    const claims = await Promise.all([
      repository.claim({ due: true }, clock.now),
      repository.claim({ due: true }, clock.now)
    ]);
    expect(claims.filter(Boolean).map((task) => task!.id)).toEqual([orphan!.id]);
    expect(await repository.claim({ due: true }, clock.now)).toBeNull();
    expect(await repository.getById(bound!.id)).toBeNull();
    const finished = await repository.completeAttempt(
      claims.find(Boolean)!,
      { succeeded: true, error: null, nextAttemptAt: clock.now }
    );
    expect(finished).toMatchObject({ status: "succeeded", attempts: 1 });
  });
});

const uploadAudit = (uploaded: MediaAsset) => mediaUploadAudit(null, uploaded);

function asset(id: string, storageKey: string) {
  return {
    id,
    kind: "image" as const,
    visibility: "private" as const,
    consentStatus: "pending" as const,
    storageKey,
    url: null,
    previewUrl: null,
    originalFileName: "synthetic.png",
    mimeType: "image/png",
    sizeBytes: 1,
    width: null,
    height: null,
    focalX: 50,
    focalY: 50,
    altText: "",
    caption: "",
    copyrightSource: null
  };
}
