import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { mediaUploadAudit } from "../src/modules/media/media_audit.js";
import type { MediaRepository } from "../src/modules/media/media.repository.js";
import { InMemoryMediaRepository } from "../src/modules/media/in-memory-media.repository.js";
import { InMemoryMediaCleanupRepository } from "../src/modules/media/in_memory_media_cleanup.repository.js";
import {
  MediaStorageService,
  type MediaStorageDriver
} from "../src/modules/media/media-storage.service.js";
import { MediaService } from "../src/modules/media/media.service.js";
import { MediaCleanupService } from "../src/modules/media/media_cleanup.service.js";
import { newClientRequest } from "./client_request_test_helpers.js";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

const auditLog = new InMemoryAuditRepository();

describe("MediaService", () => {
  it("consumes the cleanup candidate when metadata binding succeeds", async () => {
    const storage = new MediaStorageService({
      plan: () => ({ storageKey: "local:bound.png", publicUrl: null }),
      async put() {},
      async read() {
        return null;
      },
      planRelocation() {
        throw new Error("not used");
      },
      async copyRelocation() {
        throw new Error("not used");
      },
      async delete() {}
    });
    const cleanupRepository = new InMemoryMediaCleanupRepository(auditLog);
    const cleanupService = new MediaCleanupService(cleanupRepository, storage, auditLog);
    const service = new MediaService(
      new InMemoryMediaRepository(auditLog, cleanupRepository),
      storage,
      cleanupService
    );

    await service.uploadImage({
      clientRequestId: randomUUID(),
      previewBytes: 0,
      buffer: onePixelPng,
      fileName: "bound.png",
      mimeType: "image/png",
      kind: "image",
      visibility: "private",
      consentStatus: "pending",
      altText: "",
      caption: "",
      copyrightSource: null
    }, null);

    expect((await cleanupService.list({ limit: 50 })).items).toEqual([]);
  });

  it("removes a newly uploaded object when metadata persistence fails", async () => {
    const deleted: string[] = [];
    const storageDriver: MediaStorageDriver = {
      plan: () => ({
          storageKey: "local:uncommitted.png",
          publicUrl: "http://localhost/media/uncommitted/content"
        }),
      async put() {},
      async read() {
        return null;
      },
      planRelocation() {
        throw new Error("not used");
      },
      async copyRelocation() {
        throw new Error("not used");
      },
      async delete(storageKey) {
        deleted.push(storageKey);
      }
    };
    const repository: MediaRepository = {
      async findEarlierUpload() {
        return null;
      },
      async create() {
        throw new Error("database unavailable");
      },
      async getById() {
        return null;
      },
      async getByIds() {
        return [];
      },
      async getStorageKey() {
        return null;
      },
      async getPreviewStorageKey() {
        return null;
      },
      async list() {
        return { items: [], nextCursor: null };
      },
      async update() {
        return null;
      },
      async relocate() {
        return null;
      }
    };
    const service = new MediaService(
      repository,
      new MediaStorageService(storageDriver),
      new MediaCleanupService(
        new InMemoryMediaCleanupRepository(auditLog),
        new MediaStorageService(storageDriver),
        auditLog
      )
    );

    await expect(
      service.uploadImage({
        clientRequestId: randomUUID(),
        previewBytes: 0,
        buffer: onePixelPng,
        fileName: "uncommitted.png",
        mimeType: "image/png",
        kind: "image",
        visibility: "public",
        consentStatus: "approved",
        altText: "",
        caption: "",
        copyrightSource: null
      }, null)
    ).rejects.toThrow("database unavailable");
    expect(deleted).toEqual(["local:uncommitted.png"]);
  });

  it("retains a retryable cleanup task when object deletion fails", async () => {
    let deletionShouldFail = true;
    const storage = new MediaStorageService({
      plan: () => ({ storageKey: "local:orphan.png", publicUrl: null }),
      async put() {},
      async read() {
        return null;
      },
      planRelocation() {
        throw new Error("not used");
      },
      async copyRelocation() {
        throw new Error("not used");
      },
      async delete() {
        if (deletionShouldFail) throw new Error("storage unavailable");
      }
    });
    const cleanupRepository = new InMemoryMediaCleanupRepository(auditLog);
    const cleanupService = new MediaCleanupService(cleanupRepository, storage, auditLog);
    const repository = failingMediaRepository();
    const service = new MediaService(repository, storage, cleanupService);

    await expect(
      service.uploadImage({
        clientRequestId: randomUUID(),
        previewBytes: 0,
        buffer: onePixelPng,
        fileName: "orphan.png",
        mimeType: "image/png",
        kind: "image",
        visibility: "private",
        consentStatus: "pending",
        altText: "",
        caption: "",
        copyrightSource: null
      }, null)
    ).rejects.toThrow("database unavailable");

    const {
      items: [failed]
    } = await cleanupService.list({ status: "failed", limit: 50 });
    expect(failed).toMatchObject({
      reason: "unbound_upload",
      status: "failed",
      attempts: 1
    });
    expect(failed).not.toHaveProperty("storageKey");

    deletionShouldFail = false;
    const retried = await cleanupService.retry(failed!.id, null);
    expect(retried).toMatchObject({ status: "succeeded", attempts: 2 });
  });

  it("blocks active pending cleanup and permits stale recovery", async () => {
    const deleted: string[] = [];
    const storage = new MediaStorageService({
      plan() {
        throw new Error("not used");
      },
      async put() {
        throw new Error("not used");
      },
      async read() {
        return null;
      },
      planRelocation() {
        throw new Error("not used");
      },
      async copyRelocation() {
        throw new Error("not used");
      },
      async delete(storageKey) {
        deleted.push(storageKey);
      }
    });
    const repository = new InMemoryMediaCleanupRepository(auditLog);
    const task = (await repository.schedule({
      mediaAssetId: "00000000-0000-4000-8000-000000000001",
      storageKey: "local:active.png",
      reason: "unbound_upload"
    }, new Date()))!;
    const activeService = new MediaCleanupService(
      repository,
      storage,
      auditLog,
      () => new Date(new Date(task.createdAt).getTime() + 60_000)
    );
    await expect(activeService.retry(task.id, null)).rejects.toMatchObject({
      code: "media_cleanup_not_ready"
    });
    expect(deleted).toEqual([]);
    expect((await activeService.list({ limit: 50 })).items[0]?.retryable).toBe(false);

    const staleService = new MediaCleanupService(
      repository,
      storage,
      auditLog,
      () => new Date(new Date(task.createdAt).getTime() + 16 * 60_000)
    );
    expect((await staleService.list({ limit: 50 })).items[0]?.retryable).toBe(true);
    await expect(staleService.retry(task.id, null)).resolves.toMatchObject({
      status: "succeeded"
    });
    expect(deleted).toEqual(["local:active.png"]);
  });

  it("switches canonical storage before retrying old-source deletion", async () => {
    let sourceDeletionFails = true;
    const copied: string[] = [];
    const deleted: string[] = [];
    const storage = new MediaStorageService({
      plan: (input) => ({
        storageKey: `s3:private:private/images/${input.id}.png`,
        publicUrl: null
      }),
      async put() {},
      async read() {
        return null;
      },
      planRelocation(sourceStorageKey, input) {
        return {
          sourceStorageKey,
          storageKey: `s3:public:public/images/${input.id}.png`,
          publicUrl: `https://media.example/public/images/${input.id}.png`,
          requiresCopy: true
        };
      },
      async copyRelocation(plan) {
        copied.push(plan.storageKey);
      },
      async delete(storageKey) {
        deleted.push(storageKey);
        if (storageKey.startsWith("s3:private:") && sourceDeletionFails) {
          throw new Error("source deletion unavailable");
        }
      }
    });
    const cleanupRepository = new InMemoryMediaCleanupRepository(auditLog);
    const cleanupService = new MediaCleanupService(cleanupRepository, storage, auditLog);
    const mediaRepository = new InMemoryMediaRepository(auditLog, cleanupRepository);
    const service = new MediaService(
      mediaRepository,
      storage,
      cleanupService
    );
    const uploaded = await service.uploadImage({
      clientRequestId: randomUUID(),
      previewBytes: 0,
      buffer: onePixelPng,
      fileName: "relocate.png",
      mimeType: "image/png",
      kind: "image",
      visibility: "public",
      consentStatus: "pending",
      altText: "",
      caption: "",
      copyrightSource: null
    }, null);

    const approved = await service.update(uploaded.id, {
      consentStatus: "approved"
    }, null);
    expect(approved.url).toContain("https://media.example/public/images/");
    expect(copied).toHaveLength(1);
    const {
      items: [failed]
    } = await cleanupService.list({ status: "failed", limit: 50 });
    expect(failed).toMatchObject({
      mediaAssetId: uploaded.id,
      reason: "relocated_source",
      retryable: true
    });

    sourceDeletionFails = false;
    // The retry scheduler deletes it without an admin.
    const laterCleanupService = new MediaCleanupService(
      cleanupRepository,
      storage,
      auditLog,
      () => new Date(Date.now() + 2 * 60_000)
    );
    await expect(laterCleanupService.retryNextDue()).resolves.toMatchObject({
      id: failed!.id,
      status: "succeeded",
      attempts: 2
    });
    expect(deleted.filter((key) => key.startsWith("s3:private:"))).toHaveLength(2);
  });

  it("refuses an approval of a photo restricted while it was copied", async () => {
    const objects = new Set<string>();
    let whileCopying: (() => Promise<unknown>) | null = null;
    let copies = 0;
    const storage = new MediaStorageService({
      plan: (input) => ({ storageKey: `private:${input.id}`, publicUrl: null }),
      async put(storageKey) {
        objects.add(storageKey);
      },
      async read() {
        return null;
      },
      planRelocation: (sourceStorageKey, input) => ({
        sourceStorageKey,
        storageKey: `public:${input.id}:${++copies}`,
        publicUrl: "https://media.example/synthetic.png",
        requiresCopy: true
      }),
      async copyRelocation(plan) {
        await whileCopying?.();
        objects.add(plan.storageKey);
      },
      async delete(storageKey) {
        objects.delete(storageKey);
      }
    });
    const cleanupRepository = new InMemoryMediaCleanupRepository(auditLog);
    const service = new MediaService(
      new InMemoryMediaRepository(auditLog, cleanupRepository),
      storage,
      new MediaCleanupService(cleanupRepository, storage, auditLog)
    );
    const { id } = await service.uploadImage({
      clientRequestId: randomUUID(),
      previewBytes: 0,
      buffer: onePixelPng,
      fileName: "consent.png",
      mimeType: "image/png",
      kind: "image",
      visibility: "public",
      consentStatus: "pending",
      altText: "",
      caption: "",
      copyrightSource: null
    }, null);

    whileCopying = () =>
      service.update(id, { consentStatus: "restricted" }, null);
    await expect(
      service.update(id, { consentStatus: "approved" }, null)
    ).rejects.toMatchObject({ code: "media_asset_state_changed" });
    expect((await service.getById(id)).consentStatus).toBe("restricted");
    expect([...objects]).toEqual([`private:${id}`]);
  });

  it("does not consume a cleanup candidate owned by another media asset", async () => {
    const cleanupRepository = new InMemoryMediaCleanupRepository(auditLog);
    const task = (await cleanupRepository.schedule({
      mediaAssetId: "00000000-0000-4000-8000-000000000001",
      storageKey: "local:shared.png",
      reason: "unbound_upload"
    }, new Date()))!;
    const repository = new InMemoryMediaRepository(auditLog, cleanupRepository);

    await expect(
      repository.create(
        {
          id: "00000000-0000-4000-8000-000000000002",
          kind: "image",
          visibility: "private",
          consentStatus: "pending",
          storageKey: "local:shared.png",
          url: null,
          previewUrl: null,
          originalFileName: "shared.png",
          mimeType: "image/png",
          sizeBytes: onePixelPng.length,
          width: null,
          height: null,
          focalX: 50,
          focalY: 50,
          altText: "",
          caption: "",
          copyrightSource: null
        },
        newClientRequest(),
        task.id,
        (asset) => mediaUploadAudit(null, asset)
      )
    ).rejects.toThrow("cleanup candidate was not found");
    expect(await cleanupRepository.getById(task.id)).not.toBeNull();
  });
});

function failingMediaRepository(): MediaRepository {
  return {
    async findEarlierUpload() {
      return null;
    },
    async create() {
      throw new Error("database unavailable");
    },
    async getById() {
      return null;
    },
    async getByIds() {
      return [];
    },
    async getStorageKey() {
      return null;
    },
    async getPreviewStorageKey() {
      return null;
    },
    async list() {
      return { items: [], nextCursor: null };
    },
    async update() {
      return null;
    },
    async relocate() {
      return null;
    }
  };
}
