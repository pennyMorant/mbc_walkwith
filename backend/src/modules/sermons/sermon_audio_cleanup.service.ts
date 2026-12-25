import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupReason,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  cleanupRetryAvailableAt,
  nextCleanupAttemptAt
} from "../../shared/object_cleanup/object_cleanup_task.js";
import type { SermonAudioStorageService } from "./sermon-audio-storage.service.js";
import { sermonAudioCleanupRetryAudit } from "./sermon_audit.js";
import { sermonAudioCleanupNotReady } from "./sermon-errors.js";
import {
  toPublicSermonAudioCleanupTask,
  type ScheduleSermonAudioCleanupInput,
  type SermonAudioCleanupRepository,
  type SermonAudioCleanupTaskRecord
} from "./sermon_audio_cleanup.repository.js";

export class SermonAudioCleanupService {
  constructor(
    private readonly repository: SermonAudioCleanupRepository,
    private readonly storage: SermonAudioStorageService,
    private readonly audit: AuditLogWriter,
    private readonly now: () => Date = () => new Date()
  ) {}

  list(query: SermonAudioCleanupListQuery) {
    return this.repository.list(query);
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  async schedule(input: ScheduleSermonAudioCleanupInput) {
    const task = await this.repository.schedule(input, this.now());
    if (!task) {
      // Every upload has a path of its own, so a new one has no attempt.
      throw new Error("The object's cleanup task is being attempted.");
    }
    return task;
  }

  /**
   * Deletes an object right after the change that left it behind. A failure
   * stays with the task for the retry scheduler.
   */
  async processBestEffort(
    storagePath: string,
    reason: SermonAudioCleanupReason
  ): Promise<void> {
    try {
      const task = await this.repository.claim(
        { key: storagePath, reason },
        this.now()
      );
      if (task) {
        await this.attempt(task);
      }
    } catch {
      // The task is still scheduled.
    }
  }

  /**
   * Deletes an upload that was not bound, or not even stored completely.
   * Its task starts over first, even when an attempt is running: that one may
   * have looked for the object before it was there. Its outcome is then not
   * recorded, and a finished task would delete nothing.
   */
  async discardUnbound(sermonId: string, storagePath: string): Promise<void> {
    const reason = "unbound_upload";
    await this.repository
      .restart({ sermonId, storagePath, reason }, this.now())
      .catch(() => null);
    await this.processBestEffort(storagePath, reason);
  }

  async retryNextDue(): Promise<SermonAudioCleanupTaskRecord | null> {
    const task = await this.repository.claim({ due: true }, this.now());
    return task && (await this.attempt(task));
  }

  /**
   * An admin's retry, audited. The attempt's record and its audit row
   * commit together; the object deletion before them is idempotent, so a
   * retry after a failed audit deletes again and records the attempt once.
   * A finished task is not attempted again, but the retry is still audited.
   */
  async retry(
    id: string,
    actorUserId: string | null
  ): Promise<SermonAudioCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task) {
      return null;
    }
    if (task.status === "succeeded") {
      return this.auditFinished(actorUserId, task);
    }
    const claimed = await this.repository.claim({ id }, this.now());
    if (!claimed) {
      return this.refuseRetry(id, actorUserId);
    }
    const attempted = await this.attempt(claimed, (after) =>
      sermonAudioCleanupRetryAudit(actorUserId, claimed, after)
    );
    return attempted && toPublicSermonAudioCleanupTask(attempted);
  }

  private async auditFinished(
    actorUserId: string | null,
    task: SermonAudioCleanupTaskRecord
  ) {
    await this.audit.record(
      sermonAudioCleanupRetryAudit(actorUserId, task, task)
    );
    return toPublicSermonAudioCleanupTask(task);
  }

  // Not claimable: too new, being attempted, or finished or removed since
  // it was read.
  private async refuseRetry(id: string, actorUserId: string | null) {
    const task = await this.repository.getById(id);
    if (!task) {
      return null;
    }
    if (task.status === "succeeded") {
      return this.auditFinished(actorUserId, task);
    }
    throw sermonAudioCleanupNotReady(
      id,
      cleanupRetryAvailableAt(task, this.now())
    );
  }

  // Deletes the claimed task's object, then records how that went. Only a
  // storage failure is recorded as a failed attempt; a failure to record
  // propagates.
  private async attempt(
    task: SermonAudioCleanupTaskRecord,
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    const outcome = await this.storage.deleteAudio(task.storagePath).then(
      () => ({ succeeded: true, error: null }),
      (error: unknown) => ({ succeeded: false, error: safeCleanupError(error) })
    );
    try {
      return await this.repository.completeAttempt(
        task,
        {
          ...outcome,
          nextAttemptAt: nextCleanupAttemptAt(task.attempts + 1, this.now())
        },
        audit
      );
    } catch (error) {
      await this.repository.expireClaim(task, this.now()).catch(() => undefined);
      throw error;
    }
  }
}

function safeCleanupError(error: unknown): string {
  if (isAppError(error)) {
    return `${error.code}: ${error.message}`;
  }
  return "object_delete_failed: Audio object deletion failed.";
}
