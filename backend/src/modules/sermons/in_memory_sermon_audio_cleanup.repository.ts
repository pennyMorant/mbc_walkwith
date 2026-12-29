import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";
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
import {
  toPublicSermonAudioCleanupTask,
  type ScheduleSermonAudioCleanupInput,
  type SermonAudioCleanupClaimTarget,
  type SermonAudioCleanupRepository,
  type SermonAudioCleanupTaskRecord
} from "./sermon_audio_cleanup.repository.js";

export class InMemorySermonAudioCleanupRepository
  implements SermonAudioCleanupRepository
{
  private readonly tasks = new Map<string, SermonAudioCleanupTaskRecord>();

  private isBound: (storagePath: string) => boolean = () => false;

  constructor(private readonly audit: AuditLogWriter) {}

  /** The sermon repository tells which objects are in use. */
  setBoundObjects(isBound: (storagePath: string) => boolean) {
    this.isBound = isBound;
  }

  /**
   * Remembers a sermon's cleanup tasks and returns the rollback that puts
   * them back, for a sermon change that schedules or discards them in its
   * transaction.
   */
  rememberTasks(sermonId: string): () => void {
    return rememberEntries(this.tasks, (task) => task.sermonId === sermonId);
  }

  async schedule(
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    const existing = [...this.tasks.values()].find(
      (task) => task.storagePath === input.storagePath
    );
    if (existing && isCleanupClaimed(existing, now)) {
      return null;
    }
    return this.startOver(existing, input, now);
  }

  async restart(
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): Promise<void> {
    const existing = [...this.tasks.values()].find(
      (task) => task.storagePath === input.storagePath
    );
    this.startOver(existing, input, now);
  }

  private startOver(
    existing: SermonAudioCleanupTaskRecord | undefined,
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): SermonAudioCleanupTaskRecord {
    const task: SermonAudioCleanupTaskRecord = {
      id: existing?.id ?? randomUUID(),
      sermonId: input.sermonId,
      storagePath: input.storagePath,
      reason: input.reason,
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
    query: SermonAudioCleanupListQuery
  ): Promise<ListPage<SermonAudioCleanupTask>> {
    return pageAfterListCursor(
      [...this.tasks.values()]
        .filter((task) => !query.status || task.status === query.status)
        .map(toPublicSermonAudioCleanupTask),
      (task) => ({ at: task.updatedAt, id: task.id }),
      query
    );
  }

  async getById(id: string): Promise<SermonAudioCleanupTaskRecord | null> {
    return this.tasks.get(id) ?? null;
  }

  /** Removes a new upload's candidate as the upload is bound. */
  discardCandidate(storagePath: string) {
    const task = [...this.tasks.values()].find(
      (candidate) => candidate.storagePath === storagePath
    );
    if (task?.status !== "pending" || task.claimedUntil !== null) {
      throw new Error("Sermon audio cleanup candidate was not found.");
    }
    this.tasks.delete(task.id);
  }

  async claim(
    target: SermonAudioCleanupClaimTarget,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    const claimable = [...this.tasks.values()]
      .filter((task) =>
        isCleanupClaimable({ ...task, key: task.storagePath }, target, now)
      )
      .sort((left, right) =>
        left.nextAttemptAt.localeCompare(right.nextAttemptAt)
      );
    for (const task of claimable) {
      if (this.isBound(task.storagePath)) {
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

  // With audit, like the Postgres transaction: the row is written only once
  // the attempt was recorded, and a failed audit undoes the record.
  async completeAttempt(
    claimed: SermonAudioCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    if (!audit) {
      return this.completeAttemptNow(claimed, result);
    }
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const completed = this.completeAttemptNow(claimed, result);
        if (completed) {
          await writer.record(audit(completed));
        }
        return completed;
      },
      rememberEntries(this.tasks, (_, key) => key === claimed.id)
    );
  }

  private completeAttemptNow(
    claimed: SermonAudioCleanupTaskRecord,
    result: CleanupAttemptResult
  ): SermonAudioCleanupTaskRecord | null {
    const existing = this.tasks.get(claimed.id);
    if (!existing || existing.claimedUntil !== claimed.claimedUntil) {
      return null;
    }
    const now = new Date().toISOString();
    const updated: SermonAudioCleanupTaskRecord = {
      ...existing,
      status: result.succeeded ? "succeeded" : "failed",
      attempts: existing.attempts + 1,
      lastError: result.error,
      completedAt: result.succeeded ? now : null,
      nextAttemptAt: result.nextAttemptAt.toISOString(),
      claimedUntil: null,
      updatedAt: now
    };
    this.tasks.set(existing.id, updated);
    return updated;
  }

  async expireClaim(claimed: SermonAudioCleanupTaskRecord, now: Date): Promise<void> {
    const task = this.tasks.get(claimed.id);
    if (task && task.claimedUntil === claimed.claimedUntil) {
      this.tasks.set(task.id, { ...task, claimedUntil: now.toISOString() });
    }
  }
}
