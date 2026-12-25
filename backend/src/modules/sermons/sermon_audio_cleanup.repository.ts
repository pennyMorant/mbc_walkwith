import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupReason,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";

import type {
  CleanupAttemptResult,
  CleanupClaimTarget,
  CleanupTaskSchedule
} from "../../shared/object_cleanup/object_cleanup_task.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type SermonAudioCleanupTaskRecord = SermonAudioCleanupTask &
  CleanupTaskSchedule & { storagePath: string };

export type ScheduleSermonAudioCleanupInput = {
  sermonId: string;
  storagePath: string;
  reason: SermonAudioCleanupReason;
};

export type SermonAudioCleanupClaimTarget =
  CleanupClaimTarget<SermonAudioCleanupReason>;

/** The task as the API returns it: without its path and schedule. */
export function toPublicSermonAudioCleanupTask(
  task: SermonAudioCleanupTaskRecord
): SermonAudioCleanupTask {
  const {
    storagePath: _storagePath,
    nextAttemptAt: _nextAttemptAt,
    claimedUntil: _claimedUntil,
    ...publicTask
  } = task;
  return publicTask;
}

export interface SermonAudioCleanupRepository {
  // Starts the object's task over when it has one. Null when an attempt is
  // deleting the object right now.
  schedule(
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null>;
  // As schedule, but also takes the task from a running attempt, whose
  // outcome is then not recorded. Only for an object its owner gave up.
  restart(input: ScheduleSermonAudioCleanupInput, now: Date): Promise<void>;
  list(
    query: SermonAudioCleanupListQuery
  ): Promise<ListPage<SermonAudioCleanupTask>>;
  getById(id: string): Promise<SermonAudioCleanupTaskRecord | null>;
  // Null when no such task can be claimed. A task whose object is in use is
  // removed instead of claimed.
  claim(
    target: SermonAudioCleanupClaimTarget,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null>;
  // Null when the claim ended and another attempt took the task. An admin's
  // retry passes audit: its row is recorded in the transaction that records
  // the attempt. Automatic attempts are not audited.
  completeAttempt(
    claimed: SermonAudioCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTaskRecord | null>;
  // Ends the claim of an attempt that could not be recorded, so a retry can
  // claim the task at once. It stays claimed in the past, never unclaimed:
  // its object may be gone and must not be bound.
  expireClaim(claimed: SermonAudioCleanupTaskRecord, now: Date): Promise<void>;
}
