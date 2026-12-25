import type { Sermon, UpdateSermonRequest } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import type { AuditLogBuilder } from "../src/modules/audit/audit.repository.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySermonRepository } from "../src/modules/sermons/in-memory-sermon.repository.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { InMemorySermonAudioCleanupRepository } from "../src/modules/sermons/in_memory_sermon_audio_cleanup.repository.js";
import type {
  SermonAudioInput,
  SermonUpdateOptions
} from "../src/modules/sermons/sermon.repository.js";
import { SermonService } from "../src/modules/sermons/sermon.service.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import {
  createTestDraft,
  testSermonAudit
} from "./sermon_test_audit.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

describe("SermonService", () => {
  it("revalidates the canonical sermon after a concurrent publish change", async () => {
    const repository = new StaleOnceSermonRepository(auditLog, testNotificationOutbox());
    const sermon = await createTestDraft(repository, {
      title: "Concurrent Publish",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    await repository.attachAudio(sermon.id, {
      storagePath: "local:/tmp/concurrent-publish.mp3",
      url: `/v1/sermons/${sermon.id}/audio`,
      fileName: "concurrent-publish.mp3",
      mimeType: "audio/mpeg",
      sizeBytes: 128,
      uploadedAt: new Date()
    }, {}, testSermonAudit);
    const ready = await repository.update(sermon.id, {
      transcript: {
        text: "Reviewed transcript.",
        source: "manual",
        updatedAt: null
      },
      outline: [
        {
          title: "Opening",
          summary: "Reviewed outline.",
          startSeconds: 0
        }
      ],
      references: [
        {
          reference: "John 15:5",
          verseId: "jhn.15.5",
          note: "Main text",
          startSeconds: 30
        }
      ]
    }, {}, testSermonAudit);
    repository.removeTranscriptBeforeNextGuardedUpdate = true;
    const service = new SermonService(
      repository,
      unusedAudioStorage,
      cleanupServiceFor(unusedAudioStorage)
    );

    await expect(
      service.publish(sermon.id, mutationContext(ready!, true))
    ).rejects.toMatchObject({
      code: "review_required",
      evidence: {
        sermonId: sermon.id,
        missing: expect.arrayContaining(["transcript"])
      }
    });
    expect((await repository.getById(sermon.id))?.status).toBe("draft");
  });

  it("removes a newly stored object when the sermon changes before audio binding", async () => {
    const cleanupRepository = new InMemorySermonAudioCleanupRepository(
      auditLog
    );
    const repository = new StaleAttachSermonRepository(
      auditLog,
      testNotificationOutbox(),
      cleanupRepository
    );
    const sermon = await createTestDraft(repository, {
      title: "Concurrent Audio",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    repository.changeBeforeNextGuardedAttach = true;
    const deletedPaths: string[] = [];
    const storage = new SermonAudioStorageService({
      saveAudio: async (input) => ({
        storagePath: `memory:${input.sermonId}/${input.fileName}`,
        url: `/v1/sermons/${input.sermonId}/audio`,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        uploadedAt: new Date()
      }),
      deleteAudio: async (storagePath) => {
        if (storagePath) {
          deletedPaths.push(storagePath);
        }
      },
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const cleanupService = new SermonAudioCleanupService(
      cleanupRepository,
      storage,
      auditLog
    );
    const service = new SermonService(repository, storage, cleanupService);

    await expect(
      service.attachAudio(sermon.id, {
        buffer: Buffer.from("audio"),
        fileName: "sermon.mp3",
        mimeType: "audio/mpeg"
      }, mutationContext(sermon))
    ).rejects.toMatchObject({ code: "sermon_state_changed" });

    expect(deletedPaths).toEqual([`memory:${sermon.id}/sermon.mp3`]);
    expect(await repository.getAudioRecord(sermon.id)).toBeNull();
    expect(
      (await cleanupService.list({ status: "succeeded", limit: 50 })).items
    ).toEqual([
      expect.objectContaining({
        sermonId: sermon.id,
        reason: "unbound_upload",
        attempts: 1
      })
    ]);
  });

  it("deletes a new object when its cleanup candidate cannot be persisted", async () => {
    const cleanupRepository = new FailingScheduleCleanupRepository(auditLog);
    const repository = new InMemorySermonRepository(
      auditLog,
      testNotificationOutbox(),
      cleanupRepository
    );
    const sermon = await createTestDraft(repository, {
      title: "Candidate persistence",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    const deletedPaths: string[] = [];
    const storage = new SermonAudioStorageService({
      saveAudio: async (input) => ({
        storagePath: `memory:${input.sermonId}/${input.fileName}`,
        url: `/v1/sermons/${input.sermonId}/audio`,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        uploadedAt: new Date()
      }),
      deleteAudio: async (storagePath) => {
        if (storagePath) {
          deletedPaths.push(storagePath);
        }
      },
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const service = new SermonService(
      repository,
      storage,
      new SermonAudioCleanupService(cleanupRepository, storage, auditLog)
    );

    await expect(
      service.attachAudio(
        sermon.id,
        audioUpload("candidate.mp3"),
        mutationContext(sermon)
      )
    ).rejects.toThrow("cleanup persistence unavailable");
    expect(deletedPaths).toEqual([
      `memory:${sermon.id}/candidate.mp3`
    ]);
    expect(await repository.getAudioRecord(sermon.id)).toBeNull();
  });

  it("keeps a failing store a retryable upload_failed and a bad file a 400", async () => {
    const repository = new InMemorySermonRepository(auditLog, testNotificationOutbox());
    const sermon = await createTestDraft(repository, {
      title: "Store outage",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    const storage = new SermonAudioStorageService({
      saveAudio: () => Promise.reject(new Error("ECONNRESET")),
      deleteAudio: () => Promise.resolve(),
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const service = new SermonService(
      repository,
      storage,
      cleanupServiceFor(storage)
    );

    await expect(
      service.attachAudio(sermon.id, audioUpload("outage.mp3"), mutationContext(sermon))
    ).rejects.toMatchObject({
      code: "upload_failed",
      category: "external_dependency_failed",
      statusCode: 503,
      retryable: true,
      nextAction: "retry",
      evidence: { sermonId: sermon.id }
    });
    await expect(
      service.attachAudio(
        sermon.id,
        { ...audioUpload("notes.txt"), mimeType: "text/plain" },
        mutationContext(sermon)
      )
    ).rejects.toMatchObject({
      code: "upload_failed",
      category: "validation_error",
      statusCode: 400,
      retryable: false,
      nextAction: "review_request"
    });
    expect(await repository.getAudioRecord(sermon.id)).toBeNull();
  });

  it("rechecks published-content permission after a concurrent publish", async () => {
    const repository = new PublishBeforeUpdateSermonRepository(auditLog, testNotificationOutbox());
    const sermon = await createTestDraft(repository, {
      title: "Permission Race",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    repository.publishBeforeNextGuardedUpdate = true;
    const service = new SermonService(
      repository,
      unusedAudioStorage,
      cleanupServiceFor(unusedAudioStorage)
    );

    await expect(
      service.update(
        sermon.id,
        { summary: "Unauthorized live edit." },
        mutationContext(sermon)
      )
    ).rejects.toMatchObject({
      code: "publish_permission_denied",
      evidence: { sermonId: sermon.id }
    });
    expect((await repository.getById(sermon.id))?.summary).toBeNull();
  });

  it("does not overwrite a concurrent admin edit", async () => {
    const repository = new ConcurrentEditSermonRepository(auditLog, testNotificationOutbox());
    const sermon = await createTestDraft(repository, {
      title: "Concurrent Edit",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });
    repository.editBeforeNextGuardedUpdate = true;
    const service = new SermonService(
      repository,
      unusedAudioStorage,
      cleanupServiceFor(unusedAudioStorage)
    );

    await expect(
      service.update(
        sermon.id,
        { summary: "Stale request edit." },
        mutationContext(sermon)
      )
    ).rejects.toMatchObject({ code: "sermon_state_changed" });
    expect((await repository.getById(sermon.id))?.summary).toBe(
      "Concurrent canonical edit."
    );
  });

  it("preserves a replacement and retries failed old-audio cleanup", async () => {
    const cleanupRepository = new InMemorySermonAudioCleanupRepository(
      auditLog
    );
    const repository = new InMemorySermonRepository(
      auditLog,
      testNotificationOutbox(),
      cleanupRepository
    );
    let saveCount = 0;
    let deletionFails = true;
    const deletedPaths: string[] = [];
    const storage = new SermonAudioStorageService({
      saveAudio: async (input) => ({
        storagePath: `memory:${input.sermonId}/${++saveCount}-${input.fileName}`,
        url: `/v1/sermons/${input.sermonId}/audio`,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        uploadedAt: new Date()
      }),
      deleteAudio: async (storagePath) => {
        if (storagePath) {
          deletedPaths.push(storagePath);
        }
        if (deletionFails) {
          throw new Error("storage unavailable");
        }
      },
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const cleanupService = new SermonAudioCleanupService(
      cleanupRepository,
      storage,
      auditLog
    );
    const service = new SermonService(repository, storage, cleanupService);
    const sermon = await createTestDraft(repository, {
      title: "Replace audio",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });

    const first = await service.attachAudio(
      sermon.id,
      audioUpload("first.mp3"),
      mutationContext(sermon)
    );
    const replaced = await service.attachAudio(
      sermon.id,
      audioUpload("second.mp3"),
      mutationContext(first!)
    );

    expect(replaced?.audio.fileName).toBe("second.mp3");
    expect((await repository.getAudioRecord(sermon.id))?.storagePath).toContain(
      "2-second.mp3"
    );
    const {
      items: [failed]
    } = await cleanupService.list({ status: "failed", limit: 50 });
    expect(failed).toMatchObject({
      sermonId: sermon.id,
      reason: "audio_replaced",
      attempts: 1,
      status: "failed"
    });
    expect(failed).not.toHaveProperty("storagePath");
    expect((await cleanupService.list({ limit: 50 })).items).toHaveLength(1);

    deletionFails = false;
    const retried = await cleanupService.retry(failed!.id, null);

    expect(retried).toMatchObject({ status: "succeeded", attempts: 2 });
    expect(deletedPaths).toEqual([
      `memory:${sermon.id}/1-first.mp3`,
      `memory:${sermon.id}/1-first.mp3`
    ]);
  });

  it("tracks cleanup after audio removal and sermon deletion", async () => {
    const cleanupRepository = new InMemorySermonAudioCleanupRepository(
      auditLog
    );
    const repository = new InMemorySermonRepository(
      auditLog,
      testNotificationOutbox(),
      cleanupRepository
    );
    let saveCount = 0;
    const storage = new SermonAudioStorageService({
      saveAudio: async (input) => ({
        storagePath: `memory:${input.sermonId}/${++saveCount}-${input.fileName}`,
        url: `/v1/sermons/${input.sermonId}/audio`,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        uploadedAt: new Date()
      }),
      deleteAudio: () => Promise.reject(new Error("storage unavailable")),
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const cleanupService = new SermonAudioCleanupService(
      cleanupRepository,
      storage,
      auditLog
    );
    const service = new SermonService(repository, storage, cleanupService);
    const sermon = await createTestDraft(repository, {
      title: "Remove audio",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });

    const first = await service.attachAudio(
      sermon.id,
      audioUpload("remove.mp3"),
      mutationContext(sermon)
    );
    const removed = await service.removeAudio(
      sermon.id,
      mutationContext(first!)
    );
    expect(removed?.audio.status).toBe("missing");

    const second = await service.attachAudio(
      sermon.id,
      audioUpload("delete.mp3"),
      mutationContext(removed!)
    );
    expect(
      await service.delete(sermon.id, mutationContext(second!))
    ).toBe(true);
    expect(await repository.getById(sermon.id)).toBeNull();

    const { items: failed } = await cleanupService.list({ status: "failed", limit: 50 });
    expect(failed.map((task) => task.reason).sort()).toEqual([
      "audio_removed",
      "sermon_deleted"
    ]);
  });

  it("keeps the canonical replacement when cleanup state persistence fails", async () => {
    const cleanupRepository = new FailingCompletionCleanupRepository(auditLog);
    const repository = new InMemorySermonRepository(
      auditLog,
      testNotificationOutbox(),
      cleanupRepository
    );
    let saveCount = 0;
    const deletedPaths: string[] = [];
    const storage = new SermonAudioStorageService({
      saveAudio: async (input) => ({
        storagePath: `memory:${input.sermonId}/${++saveCount}-${input.fileName}`,
        url: `/v1/sermons/${input.sermonId}/audio`,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.buffer.length,
        uploadedAt: new Date()
      }),
      deleteAudio: async (storagePath) => {
        if (storagePath) {
          deletedPaths.push(storagePath);
        }
      },
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const cleanupService = new SermonAudioCleanupService(
      cleanupRepository,
      storage,
      auditLog
    );
    const service = new SermonService(repository, storage, cleanupService);
    const sermon = await createTestDraft(repository, {
      title: "Cleanup persistence",
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    });

    const first = await service.attachAudio(
      sermon.id,
      audioUpload("first.mp3"),
      mutationContext(sermon)
    );
    const replaced = await service.attachAudio(
      sermon.id,
      audioUpload("second.mp3"),
      mutationContext(first!)
    );

    expect(replaced?.audio.fileName).toBe("second.mp3");
    expect(deletedPaths).toEqual([`memory:${sermon.id}/1-first.mp3`]);
    expect((await cleanupService.list({ limit: 50 })).items).toEqual([
      expect.objectContaining({
        sermonId: sermon.id,
        reason: "audio_replaced",
        status: "pending",
        attempts: 0
      })
    ]);
  });
});

function audioUpload(fileName: string) {
  return {
    buffer: Buffer.from("audio"),
    fileName,
    mimeType: "audio/mpeg"
  };
}

function mutationContext(sermon: Sermon, canPublish = false) {
  return {
    canPublish,
    expectedRevision: sermon.revision,
    actorUserId: null
  };
}

const auditLog = new InMemoryAuditRepository();

function cleanupServiceFor(storage: SermonAudioStorageService) {
  return new SermonAudioCleanupService(
    new InMemorySermonAudioCleanupRepository(auditLog),
    storage,
    auditLog
  );
}

class StaleOnceSermonRepository extends InMemorySermonRepository {
  removeTranscriptBeforeNextGuardedUpdate = false;

  override async update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    if (
      options.expectedRevision !== undefined &&
      this.removeTranscriptBeforeNextGuardedUpdate
    ) {
      this.removeTranscriptBeforeNextGuardedUpdate = false;
      await super.update(id, { transcript: null }, {}, testSermonAudit);
    }
    return super.update(id, input, options, audit);
  }
}

class StaleAttachSermonRepository extends InMemorySermonRepository {
  changeBeforeNextGuardedAttach = false;

  override async attachAudio(
    id: string,
    input: SermonAudioInput,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    if (
      options.expectedRevision !== undefined &&
      this.changeBeforeNextGuardedAttach
    ) {
      this.changeBeforeNextGuardedAttach = false;
      await super.update(
        id,
        { summary: "Concurrent admin edit." },
        {},
        testSermonAudit
      );
    }
    return super.attachAudio(id, input, options, audit);
  }
}

class PublishBeforeUpdateSermonRepository extends InMemorySermonRepository {
  publishBeforeNextGuardedUpdate = false;

  override async update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    if (
      options.expectedRevision !== undefined &&
      this.publishBeforeNextGuardedUpdate
    ) {
      this.publishBeforeNextGuardedUpdate = false;
      await super.update(id, { status: "published" }, {}, testSermonAudit);
    }
    return super.update(id, input, options, audit);
  }
}

class ConcurrentEditSermonRepository extends InMemorySermonRepository {
  editBeforeNextGuardedUpdate = false;

  override async update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    if (
      options.expectedRevision !== undefined &&
      this.editBeforeNextGuardedUpdate
    ) {
      this.editBeforeNextGuardedUpdate = false;
      await super.update(
        id,
        { summary: "Concurrent canonical edit." },
        {},
        testSermonAudit
      );
    }
    return super.update(id, input, options, audit);
  }
}

class FailingCompletionCleanupRepository extends InMemorySermonAudioCleanupRepository {
  override completeAttempt(): Promise<never> {
    return Promise.reject(new Error("cleanup persistence unavailable"));
  }
}

class FailingScheduleCleanupRepository extends InMemorySermonAudioCleanupRepository {
  override schedule(): Promise<never> {
    return Promise.reject(new Error("cleanup persistence unavailable"));
  }
}

const unusedAudioStorage = new SermonAudioStorageService({
  saveAudio: () => Promise.reject(new Error("not used")),
  deleteAudio: () => Promise.resolve(),
  readAudio: () => Promise.reject(new Error("not used"))
});
