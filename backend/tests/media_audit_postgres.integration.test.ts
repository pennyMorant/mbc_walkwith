import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { MediaStorageService } from "../src/modules/media/media-storage.service.js";
import {
  MediaService,
  type UploadMediaImageInput
} from "../src/modules/media/media.service.js";
import { MediaCleanupService } from "../src/modules/media/media_cleanup.service.js";
import { PostgresMediaRepository } from "../src/modules/media/postgres-media.repository.js";
import { PostgresMediaCleanupRepository } from "../src/modules/media/postgres_media_cleanup.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../src/shared/db/schema/media.js";
import { openConnections } from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Two buckets: a photo is in the public one only while it is approved.
class FakeStorage {
  objects = new Set<string>();
  // Every key put, also of objects deleted since.
  stored: string[] = [];
  failDeletes = false;
  // The object is stored, but its answer is lost.
  failPuts = false;
  beforePut: ((storageKey: string) => Promise<unknown>) | null = null;
  private copies = 0;
  private awaitedPuts = 0;
  private releasePuts: (() => void)[] = [];
  beforeCopy: (() => Promise<unknown>) | null = null;
  service = new MediaStorageService({
    plan: ({ id, publicAccess, preview }) => ({
      storageKey: `${objectKey(id, publicAccess)}${preview ? ":preview" : ""}`,
      publicUrl: publicUrl(id, publicAccess)
    }),
    put: async (storageKey) => {
      await this.beforePut?.(storageKey);
      this.objects.add(storageKey);
      this.stored.push(storageKey);
      await this.arrived();
      if (this.failPuts) throw new Error("no answer from the store");
    },
    read: async () => null,
    planRelocation: (sourceStorageKey, { id, publicAccess }) => ({
      sourceStorageKey,
      storageKey: `${objectKey(id, publicAccess)}:${++this.copies}`,
      publicUrl: publicUrl(id, publicAccess),
      requiresCopy: true
    }),
    copyRelocation: async ({ sourceStorageKey, storageKey }) => {
      const beforeCopy = this.beforeCopy;
      this.beforeCopy = null;
      await beforeCopy?.();
      if (!this.objects.has(sourceStorageKey)) {
        throw new Error("source object is gone");
      }
      this.objects.add(storageKey);
    },
    delete: async (storageKey) => {
      if (this.failDeletes) throw new Error("storage unavailable");
      this.objects.delete(storageKey);
    }
  });

  /** Holds the next uploads until count of them have stored their object. */
  waitForPuts(count: number) {
    this.awaitedPuts = count;
  }

  private async arrived() {
    if (this.awaitedPuts === 0) return;
    this.awaitedPuts -= 1;
    if (this.awaitedPuts === 0) {
      for (const release of this.releasePuts.splice(0)) release();
      return;
    }
    await new Promise<void>((release) => this.releasePuts.push(release));
  }
}

function objectKey(id: string, publicAccess: boolean) {
  return `fake:${publicAccess ? "public" : "private"}:${id}`;
}

function publicUrl(id: string, publicAccess: boolean) {
  return publicAccess ? `https://media.example.com/${id}.png` : null;
}

describeIfDatabase("media audits in Postgres", () => {
  const cleanups: (() => Promise<unknown>)[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  function setup() {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const actor = randomUUID();
    const altText = `synthetic ${actor}`;
    const storage = new FakeStorage();
    const cleanup = new MediaCleanupService(
      new PostgresMediaCleanupRepository(db),
      storage.service,
      new PostgresAuditRepository(db)
    );
    const service = new MediaService(
      new PostgresMediaRepository(db),
      storage.service,
      cleanup
    );
    const ids = new Set<string>();
    const plan = storage.service.plan.bind(storage.service);
    vi.spyOn(storage.service, "plan").mockImplementation((input) => {
      ids.add(input.id);
      return plan(input);
    });
    cleanups.push(async () => {
      for (const id of ids) {
        await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
        await db
          .delete(mediaObjectCleanupTasks)
          .where(eq(mediaObjectCleanupTasks.mediaAssetId, id));
      }
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actor));
      await close();
    });
    return {
      db,
      service,
      cleanup,
      storage,
      actor,
      upload: (overrides: Partial<UploadMediaImageInput> = {}) =>
        service.uploadImage(
          {
            clientRequestId: randomUUID(),
            buffer: png,
            previewBytes: 0,
            fileName: "synthetic.png",
            mimeType: "image/png",
            kind: "image",
            visibility: "public",
            consentStatus: "approved",
            altText,
            caption: "",
            copyrightSource: null,
            ...overrides
          },
          actor
        ),
      rows: () =>
        db.select().from(mediaAssets).where(eq(mediaAssets.altText, altText)),
      tasks: async (mediaId: string) =>
        (
          await db
            .select()
            .from(mediaObjectCleanupTasks)
            .where(eq(mediaObjectCleanupTasks.mediaAssetId, mediaId))
        ).map((task) => `${task.reason}:${task.status}:${task.attempts}`),
      taskId: async (mediaId: string) =>
        (
          await db
            .select()
            .from(mediaObjectCleanupTasks)
            .where(eq(mediaObjectCleanupTasks.mediaAssetId, mediaId))
        )[0]!.id,
      audits: async () =>
        db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorUserId, actor))
          .orderBy(asc(auditLogs.createdAt))
    };
  }

  function failAudit() {
    vi.spyOn(
      PostgresAuditRepository.prototype,
      "recordAll"
    ).mockRejectedValueOnce(new Error("audit store unavailable"));
  }

  it("rolls an upload back with its failed audit and deletes its object", async () => {
    const { upload, rows, storage, audits } = setup();
    failAudit();
    await expect(upload()).rejects.toThrow("audit store unavailable");
    expect(await rows()).toEqual([]);
    expect(storage.objects.size).toBe(0);
    expect(await audits()).toEqual([]);

    const asset = await upload();
    expect(await rows()).toHaveLength(1);
    expect(await audits()).toMatchObject([
      { action: "media.upload", resourceId: asset.id, beforeJson: null }
    ]);
  });

  it("keeps one image, object and audit row for a repeated or concurrent upload", async () => {
    const { db, upload, rows, storage, tasks, audits } = setup();
    const repeated = { clientRequestId: randomUUID() };
    const first = await upload(repeated);
    await expect(upload(repeated)).resolves.toEqual(first);
    await expect(
      upload({ ...repeated, buffer: Buffer.concat([png, png]) })
    ).rejects.toMatchObject({
      code: "idempotency_conflict",
      statusCode: 409,
      evidence: { mediaId: first.id }
    });
    expect(storage.stored).toEqual([objectKey(first.id, true)]);

    // Each copy stores its object before any of them creates the asset. The
    // later ones find the first's asset and delete their own object only.
    const copies = 4;
    storage.waitForPuts(copies);
    await openConnections(db, copies);
    const concurrent = { clientRequestId: randomUUID() };
    const [left, ...others] = await Promise.all(
      Array.from({ length: copies }, () => upload(concurrent))
    );
    expect(others).toEqual(others.map(() => left));
    expect(storage.stored).toHaveLength(1 + copies);

    const ids = [first.id, left!.id].sort();
    expect([...storage.objects].sort()).toEqual(
      ids.map((id) => objectKey(id, true))
    );
    expect((await rows()).map((row) => row.id).sort()).toEqual(ids);
    expect((await audits()).map((row) => row.resourceId).sort()).toEqual(ids);
    for (const storageKey of storage.stored) {
      const id = storageKey.slice(objectKey("", true).length);
      expect(await tasks(id)).toEqual(
        ids.includes(id) ? [] : ["unbound_upload:succeeded:1"]
      );
    }
  });

  it("binds a public image's small copy with it, and deletes it once restricted", async () => {
    const { service, upload, storage, tasks, actor } = setup();
    const both = {
      clientRequestId: randomUUID(),
      buffer: Buffer.concat([png, png]),
      previewBytes: png.length
    };
    const asset = await upload(both);
    const key = objectKey(asset.id, true);
    expect(asset.previewUrl).not.toBeNull();
    expect([...storage.objects].sort()).toEqual([key, `${key}:preview`]);
    expect(await tasks(asset.id)).toEqual([]);

    // A failed audit leaves both where they are.
    failAudit();
    const restrict = () =>
      service.update(asset.id, { consentStatus: "restricted" }, actor);
    await expect(restrict()).rejects.toThrow("audit store unavailable");
    expect(storage.objects.has(`${key}:preview`)).toBe(true);

    expect((await restrict()).previewUrl).toBeNull();
    expect([...storage.objects]).toEqual([
      expect.stringContaining(objectKey(asset.id, false))
    ]);

    failAudit();
    const before = storage.objects.size;
    await expect(
      upload({ ...both, clientRequestId: randomUUID() })
    ).rejects.toThrow("audit store unavailable");
    expect(storage.objects.size).toBe(before);
    // A private image has none.
    const hidden = await upload({
      ...both,
      clientRequestId: randomUUID(),
      visibility: "private"
    });
    expect(hidden.previewUrl).toBeNull();
  });

  it("keeps the first's object when deleting a losing copy's object fails", async () => {
    const { db, upload, storage, cleanup, actor, tasks } = setup();
    storage.waitForPuts(2);
    storage.failDeletes = true;
    await openConnections(db, 2);
    const concurrent = { clientRequestId: randomUUID() };
    const [left, right] = await Promise.all([
      upload(concurrent),
      upload(concurrent)
    ]);
    expect(right).toEqual(left);
    const kept = objectKey(left!.id, true);
    const lost = storage.stored.find((storageKey) => storageKey !== kept)!;
    const lostId = lost.slice(objectKey("", true).length);
    expect(await tasks(lostId)).toEqual(["unbound_upload:failed:1"]);

    storage.failDeletes = false;
    await cleanup.retry(
      (await cleanup.list({ status: "failed", limit: 100 })).items.find(
        (task) => task.mediaAssetId === lostId
      )!.id,
      actor
    );
    expect([...storage.objects]).toEqual([kept]);
  });

  it("keeps a photo public when withdrawing its consent rolls back", async () => {
    const { service, upload, storage, actor, tasks, audits } = setup();
    const asset = await upload();
    const restrict = () =>
      service.update(asset.id, { consentStatus: "restricted" }, actor);

    failAudit();
    await expect(restrict()).rejects.toThrow("audit store unavailable");
    expect(await service.getById(asset.id)).toEqual(asset);
    expect([...storage.objects]).toEqual([objectKey(asset.id, true)]);

    const restricted = await restrict();
    expect(restricted).toMatchObject({ consentStatus: "restricted", url: null });
    expect([...storage.objects]).toEqual([`${objectKey(asset.id, false)}:2`]);
    expect((await tasks(asset.id)).sort()).toEqual([
      "relocated_source:succeeded:1",
      "unbound_upload:succeeded:1"
    ]);
    const rows = await audits();
    expect(rows.map((row) => row.action)).toEqual([
      "media.upload",
      "media.update"
    ]);
    expect(rows[1]).toMatchObject({ beforeJson: asset, afterJson: restricted });
  });

  it("rolls a cleanup retry's record back with its failed audit", async () => {
    const { service, cleanup, upload, storage, actor, tasks, taskId, audits } =
      setup();
    const asset = await upload();
    storage.failDeletes = true;
    await service.update(asset.id, { consentStatus: "restricted" }, actor);
    expect(await tasks(asset.id)).toEqual(["relocated_source:failed:1"]);
    storage.failDeletes = false;
    const id = await taskId(asset.id);

    failAudit();
    await expect(cleanup.retry(id, actor)).rejects.toThrow(
      "audit store unavailable"
    );
    expect(await tasks(asset.id)).toEqual(["relocated_source:failed:1"]);

    const retried = await cleanup.retry(id, actor);
    expect(retried).toMatchObject({ status: "succeeded", attempts: 2 });
    expect(storage.objects.has(objectKey(asset.id, true))).toBe(false);
    const row = (await audits()).at(-1)!;
    expect(row).toMatchObject({
      action: "media.cleanup.retry",
      beforeJson: { status: "failed", attempts: 1 },
      afterJson: retried
    });
    expect(JSON.stringify(row)).not.toContain("fake:");
  });

  it("refuses a change whose photo changed its consent meanwhile", async () => {
    const { service, upload, storage, actor } = setup();
    const { id } = await upload();
    await service.update(id, { consentStatus: "pending" }, actor);
    const [kept] = storage.objects;

    // The restriction commits while the approval copies the photo: the
    // approval was decided without knowing of it.
    storage.beforeCopy = () =>
      service.update(id, { consentStatus: "restricted" }, actor);
    await expect(
      service.update(id, { consentStatus: "approved" }, actor)
    ).rejects.toMatchObject({ code: "media_asset_state_changed" });
    expect([...storage.objects]).toEqual([kept]);
    expect(await service.getById(id)).toMatchObject({
      consentStatus: "restricted",
      url: null
    });

    // Sent again after the restriction was read, it applies.
    await service.update(id, { consentStatus: "approved" }, actor);
    expect([...storage.objects]).toEqual([
      expect.stringContaining(objectKey(id, true))
    ]);

    // Two withdrawals at once: the later finds the object already moved, and
    // cleaning up after it keeps the object the photo uses now.
    storage.beforeCopy = () =>
      service.update(id, { consentStatus: "restricted" }, actor);
    await expect(
      service.update(id, { consentStatus: "pending" }, actor)
    ).rejects.toThrow("source object is gone");
    expect([...storage.objects]).toEqual([
      expect.stringContaining(objectKey(id, false))
    ]);
    expect(await service.getById(id)).toMatchObject({
      consentStatus: "restricted",
      url: null
    });
  });

  it("publishes a photo while another approval of it fails", async () => {
    const { service, upload, storage, actor } = setup();
    const { id } = await upload();
    await service.update(id, { consentStatus: "pending" }, actor);

    // The second approval fails and cleans up while the first one copies.
    storage.beforeCopy = async () => {
      storage.beforeCopy = () => Promise.reject(new Error("copy failed"));
      await expect(
        service.update(id, { consentStatus: "approved" }, actor)
      ).rejects.toThrow("copy failed");
    };
    await expect(
      service.update(id, { consentStatus: "approved" }, actor)
    ).resolves.toMatchObject({ consentStatus: "approved" });
    expect([...storage.objects]).toEqual([
      expect.stringContaining(objectKey(id, true))
    ]);
  });

  it("schedules an upload's cleanup before it stores the object", async () => {
    const { db, upload, storage, tasks, taskId, rows } = setup();
    const mediaId = (key: string) => key.slice(objectKey("", true).length);
    let before: string[] = [];
    storage.beforePut = async (key) => {
      before = await tasks(mediaId(key));
    };
    storage.failPuts = true;
    await expect(upload()).rejects.toThrow("no answer from the store");
    expect(before).toEqual(["unbound_upload:pending:0"]);
    expect(storage.objects.size).toBe(0);

    // An upload so slow that its cleanup ran before the object was there is
    // not bound, and its late object is still deleted.
    storage.failPuts = false;
    const later = new MediaCleanupService(
      new PostgresMediaCleanupRepository(db),
      storage.service,
      { record: async () => undefined, recordAll: async () => undefined },
      () => new Date(Date.now() + 16 * 60_000)
    );
    storage.beforePut = async (key) => {
      const done = await later.retry(await taskId(mediaId(key)), null);
      expect(done?.status).toBe("succeeded");
    };
    await expect(upload()).rejects.toThrow("cleanup candidate was not found");
    expect(storage.objects.size).toBe(0);
    expect(await rows()).toEqual([]);
  });

  it("deletes an upload or copy stored while its overdue cleanup was deleting", async () => {
    const { db, service, upload, storage, actor, tasks } = setup();
    const asset = await upload({ consentStatus: "pending" });
    const [source] = storage.objects;
    const later = new MediaCleanupService(
      new PostgresMediaCleanupRepository(db),
      storage.service,
      { record: async () => undefined, recordAll: async () => undefined },
      () => new Date(Date.now() + 16 * 60_000)
    );
    const remove = storage.service.delete.bind(storage.service);
    // The attempt finds nothing to delete, and is recorded only at the end.
    async function startCleanup(mediaId: string) {
      const [task] = await db
        .select()
        .from(mediaObjectCleanupTasks)
        .where(eq(mediaObjectCleanupTasks.mediaAssetId, mediaId));
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => (finish = resolve));
      let attempt!: Promise<unknown>;
      await new Promise<void>((looked) => {
        vi.spyOn(storage.service, "delete").mockImplementationOnce(
          async (key) => {
            await remove(key);
            looked();
            await finished;
          }
        );
        attempt = later.retry(task!.id, null);
      });
      return async () => {
        finish();
        await attempt;
      };
    }

    let finish!: () => Promise<void>;
    let lostId = "";
    storage.beforePut = async (key) => {
      storage.beforePut = null;
      lostId = key.slice(objectKey("", true).length);
      finish = await startCleanup(lostId);
    };
    await expect(upload()).rejects.toThrow("cleanup candidate was not found");
    await finish();
    expect([...storage.objects]).toEqual([source]);
    expect(await tasks(lostId)).toEqual(["unbound_upload:succeeded:1"]);

    storage.beforeCopy = async () => {
      finish = await startCleanup(asset.id);
    };
    await expect(
      service.update(asset.id, { consentStatus: "approved" }, actor)
    ).rejects.toThrow();
    await finish();
    expect([...storage.objects]).toEqual([source]);
  });

  it("refuses to restrict only the row of a photo that became public", async () => {
    const { service, upload, storage, actor } = setup();
    const { id } = await upload();
    await service.update(id, { consentStatus: "pending" }, actor);

    // The restriction read the photo while it was pending, and applies it
    // after an approval made it public.
    const read = service.getById.bind(service);
    vi.spyOn(service, "getById").mockImplementationOnce(async (assetId) => {
      const before = await read(assetId);
      await service.update(id, { consentStatus: "approved" }, actor);
      return before;
    });
    await expect(
      service.update(id, { consentStatus: "restricted" }, actor)
    ).rejects.toMatchObject({ code: "media_asset_state_changed" });
    expect(await service.getById(id)).toMatchObject({
      consentStatus: "approved"
    });

    await service.update(id, { consentStatus: "restricted" }, actor);
    expect([...storage.objects]).toEqual([
      expect.stringContaining(objectKey(id, false))
    ]);
  });
});
