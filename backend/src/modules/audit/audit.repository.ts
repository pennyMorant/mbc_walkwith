import type { AuditLog, AuditLogListQuery } from "@mbc/api-contracts";

export type AuditLogInput = {
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeJson?: unknown;
  afterJson?: unknown;
};

export type AuditLogPage = {
  logs: AuditLog[];
  nextCursor: string | null;
};

export interface AuditRepository {
  record(input: AuditLogInput): Promise<void>;
  list(query: AuditLogListQuery): Promise<AuditLogPage>;
  listAiRecords(): Promise<AuditLog[]>;
}

/**
 * Records audit rows. One bound to a transaction commits or rolls back its
 * rows with the change they describe.
 */
export type AuditLogWriter = Pick<AuditRepository, "record">;

/**
 * Builds the audit row for the result of a change. The repository records it
 * in the change's transaction, so the row commits or rolls back with it.
 */
export type AuditLogBuilder<T> = (result: T) => AuditLogInput;
