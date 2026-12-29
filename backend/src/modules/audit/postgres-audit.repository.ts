import type { AuditLog } from "@mbc/api-contracts";
import { and, desc, eq, like, lt, notLike, or } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { containsText } from "../../shared/db/contains_text.js";
import { auditLogs } from "../../shared/db/schema/audit.js";
import {
  decodeAuditCursor,
  encodeAuditCursor
} from "./audit_cursor.js";
import {
  auditReadVerbs,
  type AuditLogInput,
  type AuditLogPage,
  type AuditLogSearch,
  type AuditRepository
} from "./audit.repository.js";

export class PostgresAuditRepository implements AuditRepository {
  // A transaction makes the rows part of the caller's change.
  constructor(private readonly db: AppDbOrTransaction) {}

  async record(input: AuditLogInput): Promise<void> {
    await this.recordAll([input]);
  }

  // One statement, so its rows are written together or not at all.
  async recordAll(inputs: readonly AuditLogInput[]): Promise<void> {
    if (inputs.length === 0) {
      return;
    }
    await this.db.insert(auditLogs).values(
      inputs.map((input) => ({
        actorUserId: input.actorUserId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        beforeJson: input.beforeJson,
        afterJson: input.afterJson
      }))
    );
  }

  async list(query: AuditLogSearch): Promise<AuditLogPage> {
    const cursor = query.cursor ? decodeAuditCursor(query.cursor) : null;
    const filters = [
      query.actorUserId ? eq(auditLogs.actorUserId, query.actorUserId) : undefined,
      query.action ? containsText(auditLogs.action, query.action) : undefined,
      query.resourceType
        ? eq(auditLogs.resourceType, query.resourceType)
        : undefined,
      query.resourceId ? eq(auditLogs.resourceId, query.resourceId) : undefined,
      ...(query.scope === "changes"
        ? auditReadVerbs.map((verb) => notLike(auditLogs.action, `%.${verb}`))
        : []),
      cursor
        ? or(
            lt(auditLogs.createdAt, new Date(cursor.createdAt)),
            and(
              eq(auditLogs.createdAt, new Date(cursor.createdAt)),
              lt(auditLogs.id, cursor.id)
            )
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(query.limit + 1);
    const mappedRows = rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      beforeJson: row.beforeJson ?? null,
      afterJson: row.afterJson ?? null,
      createdAt: row.createdAt.toISOString()
    }));
    const logs = mappedRows.slice(0, query.limit);
    const lastLog = logs.at(-1);
    return {
      logs,
      nextCursor:
        mappedRows.length > query.limit && lastLog
          ? encodeAuditCursor(lastLog)
          : null
    };
  }

  async listAiRecords(): Promise<AuditLog[]> {
    const rows = await this.db
      .select()
      .from(auditLogs)
      .where(like(auditLogs.action, "ai.%"))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id));
    return rows.map((row) => ({ id: row.id, actorUserId: row.actorUserId, action: row.action, resourceType: row.resourceType, resourceId: row.resourceId, beforeJson: row.beforeJson ?? null, afterJson: row.afterJson ?? null, createdAt: row.createdAt.toISOString() }));
  }
}
