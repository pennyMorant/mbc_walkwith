import type { MediaCleanupListQuery } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  cleanupClaimEnd,
  firstCleanupAttemptAt,
  isCleanupClaimable,
  isCleanupClaimed,
  type CleanupAttemptResult
} from "../../shared/object_cleanup/object_cleanup_task.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  MediaCleanupClaimTarget,
  MediaCleanupRepository,
  MediaCleanupTaskRecord,
  ScheduleMediaCleanupInput
} from "./media_cleanup.repository.js";

export class InMemoryMediaCleanupRepository
  implements MediaCleanupRepository
{
  private readonly tasks = new Map<string, MediaCleanupTaskRecord>();
  private readonly boundObjects: Array<(storageKey: string) => boolean> = [];

  constructor(private readonly audit: AuditLogWriter) {}

  /**
   * Remembers a photo's cleanup tasks and returns the rollback that puts
   * them back, for a photo change that binds or schedules them.
   */
  rememberTasks(mediaAssetId: string): () => void {
    return rememberEntries(
      this.tasks,
      (task) => task.mediaAssetId === mediaAssetId
    );
  }

  /** Each repository that keeps objects tells which are in use. */
  addBoundObjects(isBound: (storageKey: string) => boolean) {
    this.boundObjects.push(isBound);
  }

  async schedule(
    input: ScheduleMediaCleanupInput,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null> {
    return this.scheduleNow(input, now);
  }

  scheduleNow(
    input: ScheduleMediaCleanupInput,
    now: Date
  ): MediaCleanupTaskRecord | null {
    const existing = [...this.tasks.values()].find(
      (task) => task.storageKey === input.storageKey
    );
    if (existing && isCleanupClaimed(existing, now)) {
      return null;
    }
    return this.startOver(existing, input, now);
  }

  async restart(input: ScheduleMediaCleanupInput, now: Date): Promise<void> {
    const existing = [...this.tasks.values()].find(
      (task) => task.storageKey === input.storageKey
    );
    this.startOver(existing, input, now);
  }

  private startOver(
    existing: MediaCleanupTaskRecord | undefined,
    input: ScheduleMediaCleanupInput,
    now: Date
  ): MediaCleanupTaskRecord {
    const task: MediaCleanupTaskRecord = {
      id: existing?.id ?? randomUUID(),
      ...input,
      status: "pending",
      attempts: 0,
      lastError: null,
      completedAt: null,
      nextAttemptAt: firstCleanupAttemptAt(input.reason, now).toISOString(),
      claimedUntil: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async list(
    query: MediaCleanupListQuery
  ): Promise<ListPage<MediaCleanupTaskRecord>> {
    return pageAfterListCursor(
      [...this.tasks.values()].filter(
        (task) => !query.status || task.status === query.status
      ),
      (task) => ({ at: task.updatedAt, id: task.id }),
      query
    );
  }

  async getById(id: string): Promise<MediaCleanupTaskRecord | null> {
    return this.tasks.get(id) ?? null;
  }

  async claim(
    target: MediaCleanupClaimTarget,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null> {
    const claimable = [...this.tasks.values()]
      .filter((task) =>
        isCleanupClaimable({ ...task, key: task.storageKey }, target, now)
      )
      .sort((left, right) =>
        left.nextAttemptAt.localeCompare(right.nextAttemptAt)
      );
    for (const task of claimable) {
      if (this.boundObjects.some((isBound) => isBound(task.storageKey))) {
        this.tasks.delete(task.id);
        continue;
      }
      const claimed = {
        ...task,
        claimedUntil: cleanupClaimEnd(now).toISOString()
      };
      this.tasks.set(task.id, claimed);
      return claimed;
    }
    return null;
  }

  /** Removes a new upload's task as its object is bound; false if it cannot. */
  bind(input: {
    id: string;
    mediaAssetId: string;
    storageKey: string;
  }): boolean {
    const task = this.tasks.get(input.id);
    if (
      task?.mediaAssetId !== input.mediaAssetId ||
      task.storageKey !== input.storageKey ||
      task.status !== "pending" ||
      task.claimedUntil !== null
    ) {
      return false;
    }
    return this.tasks.delete(input.id);
  }

  async completeAttempt(
    claimed: MediaCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<MediaCleanupTaskRecord>
  ): Promise<MediaCleanupTaskRecord | null> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const completed = this.completeAttemptNow(claimed, result);
        if (completed && audit) {
          await writer.record(audit(completed));
        }
        return completed;
      },
      rememberEntries(this.tasks, (_, id) => id === claimed.id)
    );
  }

  private completeAttemptNow(
    claimed: MediaCleanupTaskRecord,
    result: CleanupAttemptResult
  ): MediaCleanupTaskRecord | null {
    const task = this.tasks.get(claimed.id);
    if (!task || task.claimedUntil !== claimed.claimedUntil) return null;
    const now = new Date().toISOString();
    const updated: MediaCleanupTaskRecord = {
      ...task,
      status: result.succeeded ? "succeeded" : "failed",
      attempts: task.attempts + 1,
      lastError: result.error,
      completedAt: result.succeeded ? now : null,
      nextAttemptAt: result.nextAttemptAt.toISOString(),
      claimedUntil: null,
      updatedAt: now
    };
    this.tasks.set(task.id, updated);
    return updated;
  }

  async expireClaim(claimed: MediaCleanupTaskRecord, now: Date): Promise<void> {
    const task = this.tasks.get(claimed.id);
    if (task && task.claimedUntil === claimed.claimedUntil) {
      this.tasks.set(task.id, { ...task, claimedUntil: now.toISOString() });
    }
  }
}
