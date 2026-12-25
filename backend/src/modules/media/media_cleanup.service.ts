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
import type { MediaStorageService } from "./media-storage.service.js";
import {
  mediaCleanupInProgress,
  mediaCleanupNotReady
} from "./media.errors.js";
import type {
  MediaCleanupRepository,
  MediaCleanupTaskRecord,
  ScheduleMediaCleanupInput
} from "./media_cleanup.repository.js";

export class MediaCleanupService {
  constructor(
    private readonly repository: MediaCleanupRepository,
    private readonly storage: MediaStorageService,
    private readonly now: () => Date = () => new Date()
  ) {}

  async list(query: MediaCleanupListQuery) {
    const tasks = await this.repository.list(query);
    return tasks.map((task) => toPublicTask(task, this.now()));
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  async schedule(input: ScheduleMediaCleanupInput) {
    const task = await this.repository.schedule(input, this.now());
    if (!task) {
      throw mediaCleanupInProgress(input.mediaAssetId);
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

  async retryNextDue(): Promise<MediaCleanupTaskRecord | null> {
    const task = await this.repository.claim({ due: true }, this.now());
    return task && (await this.attempt(task));
  }

  async retry(id: string): Promise<MediaCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task) return null;
    if (task.status === "succeeded") return toPublicTask(task, this.now());
    const claimed = await this.repository.claim({ id }, this.now());
    if (!claimed) {
      return this.refuseRetry(id);
    }
    const attempted = await this.attempt(claimed);
    return attempted && toPublicTask(attempted, this.now());
  }

  // Not claimable: too new, being attempted, or finished or removed since
  // it was read.
  private async refuseRetry(id: string): Promise<MediaCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task || task.status === "succeeded") {
      return task && toPublicTask(task, this.now());
    }
    throw mediaCleanupNotReady(id, cleanupRetryAvailableAt(task, this.now()));
  }

  // Deletes the claimed task's object, then records how that went.
  private async attempt(task: MediaCleanupTaskRecord) {
    const outcome = await this.storage.delete(task.storageKey).then(
      () => ({ succeeded: true, error: null }),
      (error: unknown) => ({ succeeded: false, error: safeCleanupError(error) })
    );
    try {
      return await this.repository.completeAttempt(task, {
        ...outcome,
        nextAttemptAt: nextCleanupAttemptAt(task.attempts + 1, this.now())
      });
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
  const {
    storageKey: _storageKey,
    nextAttemptAt: _nextAttemptAt,
    claimedUntil: _claimedUntil,
    ...publicTask
  } = task;
  return { ...publicTask, retryable: isCleanupRetryable(task, now) };
}
