import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupReason,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type SermonAudioCleanupTaskRecord = SermonAudioCleanupTask & {
  storagePath: string;
};

export type ScheduleSermonAudioCleanupInput = {
  sermonId: string;
  storagePath: string;
  reason: SermonAudioCleanupReason;
};

export interface SermonAudioCleanupRepository {
  schedule(
    input: ScheduleSermonAudioCleanupInput
  ): Promise<SermonAudioCleanupTaskRecord>;
  list(query: SermonAudioCleanupListQuery): Promise<SermonAudioCleanupTask[]>;
  getById(id: string): Promise<SermonAudioCleanupTaskRecord | null>;
  getByStoragePath(
    storagePath: string
  ): Promise<SermonAudioCleanupTaskRecord | null>;
  discardByStoragePath(storagePath: string): Promise<void>;
  // An admin's retry passes audit: its row is recorded in the transaction
  // that records the attempt. The best-effort cleanup after a sermon change
  // is not audited.
  completeAttempt(
    id: string,
    result: { succeeded: boolean; error: string | null },
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTaskRecord | null>;
}
