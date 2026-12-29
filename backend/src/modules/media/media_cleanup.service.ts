import type {
  MediaCleanupListQuery,
  MediaCleanupReason,
  MediaCleanupTask
} from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import {
  cleanupRetryAvailableAt,
  isCleanupRetryable,
  nextCleanupAttemptAt
} from "../../shared/object_cleanup/object_cleanup_task.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import type { MediaStorageService } from "./media-storage.service.js";
import { mediaCleanupNotReady } from "./media.errors.js";
import { mediaCleanupRetryAudit } from "./media_audit.js";
import type {
  MediaCleanupRepository,
  MediaCleanupTaskRecord,
  ScheduleMediaCleanupInput
} from "./media_cleanup.repository.js";

export class MediaCleanupService {
  constructor(
    private readonly repository: MediaCleanupRepository,
    private readonly storage: MediaStorageService,
    private readonly audit: AuditLogWriter,
    private readonly now: () => Date = () => new Date()
  ) {}

  async list(query: MediaCleanupListQuery) {
    const page = await this.repository.list(query);
    return {
      ...page,
      items: page.items.map((task) => toPublicTask(task, this.now()))
    };
  }

  async schedule(input: ScheduleMediaCleanupInput) {
    const task = await this.repository.schedule(input, this.now());
    if (!task) {
      // Every stored copy has a key of its own, so a new one has no attempt.
      throw new Error("The object's cleanup task is being attempted.");
    }
    return task;
  }

  /**
   * Deletes an object right after the change that left it behind. A failure
   * stays with the task for the retry scheduler.
   */
  async processBestEffort(
    storageKey: string,
    reason: MediaCleanupReason
  ): Promise<void> {
    try {
      const task = await this.repository.claim(
        { key: storageKey, reason },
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
   * Deletes an object that was not bound, or not even stored completely.
   * Its task starts over first, even when an attempt is running: that one may
   * have looked for the object before it was there. Its outcome is then not
   * recorded, and a finished task would delete nothing.
   */
  async discardUnbound(
    mediaAssetId: string,
    storageKey: string
  ): Promise<void> {
    const reason = "unbound_upload";
    await this.repository
      .restart({ mediaAssetId, storageKey, reason }, this.now())
      .catch(() => null);
    await this.processBestEffort(storageKey, reason);
  }

  async retryNextDue(): Promise<MediaCleanupTaskRecord | null> {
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
  ): Promise<MediaCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task) return null;
    if (task.status === "succeeded") {
      return this.auditFinished(task, actorUserId);
    }
    const claimed = await this.repository.claim({ id }, this.now());
    if (!claimed) {
      return this.refuseRetry(id, actorUserId);
    }
    const attempted = await this.attempt(claimed, (after) =>
      mediaCleanupRetryAudit(
        actorUserId,
        withoutInternals(claimed),
        toPublicTask(after, this.now())
      )
    );
    return attempted && toPublicTask(attempted, this.now());
  }

  private async auditFinished(
    task: MediaCleanupTaskRecord,
    actorUserId: string | null
  ) {
    const publicTask = toPublicTask(task, this.now());
    await this.audit.record(
      mediaCleanupRetryAudit(actorUserId, withoutInternals(task), publicTask)
    );
    return publicTask;
  }

  // Not claimable: too new, being attempted, or finished or removed since
  // it was read.
  private async refuseRetry(id: string, actorUserId: string | null) {
    const task = await this.repository.getById(id);
    if (!task) return null;
    if (task.status === "succeeded") {
      return this.auditFinished(task, actorUserId);
    }
    throw mediaCleanupNotReady(id, cleanupRetryAvailableAt(task, this.now()));
  }

  // Deletes the claimed task's object, then records how that went.
  private async attempt(
    task: MediaCleanupTaskRecord,
    audit?: AuditLogBuilder<MediaCleanupTaskRecord>
  ) {
    const outcome = await this.storage.delete(task.storageKey).then(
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
  if (isAppError(error)) return `${error.code}: ${error.message}`;
  return "object_delete_failed: Media object deletion failed.";
}

function toPublicTask(
  task: MediaCleanupTaskRecord,
  now: Date
): MediaCleanupTask {
  return {
    ...withoutInternals(task),
    retryable: isCleanupRetryable(task, now)
  };
}

function withoutInternals(task: MediaCleanupTaskRecord) {
  const {
    storageKey: _storageKey,
    nextAttemptAt: _nextAttemptAt,
    claimedUntil: _claimedUntil,
    ...publicTask
  } = task;
  return publicTask;
}
