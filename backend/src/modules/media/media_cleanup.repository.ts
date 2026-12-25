import type {
  MediaCleanupListQuery,
  MediaCleanupReason,
  MediaCleanupTask
} from "@mbc/api-contracts";

import type {
  CleanupAttemptResult,
  CleanupClaimTarget,
  CleanupTaskSchedule
} from "../../shared/object_cleanup/object_cleanup_task.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type MediaCleanupTaskRecord = Omit<MediaCleanupTask, "retryable"> &
  CleanupTaskSchedule & { storageKey: string };

export type ScheduleMediaCleanupInput = {
  mediaAssetId: string;
  storageKey: string;
  reason: MediaCleanupReason;
};

export type MediaCleanupClaimTarget = CleanupClaimTarget<MediaCleanupReason>;

export interface MediaCleanupRepository {
  // A relocated photo returns to a key it had before, so an earlier task of
  // the key starts over with the new reason. Null when an attempt is
  // deleting that object right now.
  schedule(
    input: ScheduleMediaCleanupInput,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null>;
  // As schedule, but also takes the task from a running attempt, whose
  // outcome is then not recorded. Only for an object its owner gave up.
  restart(input: ScheduleMediaCleanupInput, now: Date): Promise<void>;
  list(query: MediaCleanupListQuery): Promise<ListPage<MediaCleanupTaskRecord>>;
  getById(id: string): Promise<MediaCleanupTaskRecord | null>;
  // Null when no such task can be claimed. A task whose object is in use is
  // removed instead of claimed.
  claim(
    target: MediaCleanupClaimTarget,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null>;
  // Null when the claim ended and another attempt took the task. An admin's
  // retry passes audit: its row is recorded in the transaction that records
  // the attempt. Automatic attempts are not audited.
  completeAttempt(
    claimed: MediaCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<MediaCleanupTaskRecord>
  ): Promise<MediaCleanupTaskRecord | null>;
  // Ends the claim of an attempt that could not be recorded, so a retry can
  // claim the task at once. It stays claimed in the past, never unclaimed:
  // its object may be gone and must not be bound.
  expireClaim(claimed: MediaCleanupTaskRecord, now: Date): Promise<void>;
}
