import type { AuditLog, AuditLogListQuery } from "@mbc/api-contracts";

export type AuditLogInput = {
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeJson?: unknown;
  afterJson?: unknown;
};

/** The last part of an action that only looked at something. */
export const auditReadVerbs = ["list", "view"] as const;

/** A list query; without `scope` it finds every row. */
export type AuditLogSearch = Omit<AuditLogListQuery, "scope"> &
  Partial<Pick<AuditLogListQuery, "scope">>;

export type AuditLogPage = {
  logs: AuditLog[];
  nextCursor: string | null;
};

export interface AuditRepository {
  record(input: AuditLogInput): Promise<void>;
  /** Records every row, or none of them when one cannot be written. */
  recordAll(inputs: readonly AuditLogInput[]): Promise<void>;
  list(query: AuditLogSearch): Promise<AuditLogPage>;
  listAiRecords(): Promise<AuditLog[]>;
}

/**
 * Records audit rows. One bound to a transaction commits or rolls back its
 * rows with the change they describe.
 */
export type AuditLogWriter = Pick<AuditRepository, "record" | "recordAll">;

/**
 * Builds the audit row for the result of a change. The repository records it
 * in the change's transaction, so the row commits or rolls back with it.
 */
export type AuditLogBuilder<T> = (result: T) => AuditLogInput;
