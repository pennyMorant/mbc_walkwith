import type {
  ServingAvailabilityListQuery,
  ServingAvailabilityRecord,
  ServingAvailabilityUpsertRequest,
  ServingCheckInListQuery,
  ServingCheckInRecord,
  ServingCheckInUpsertRequest
} from "@mbc/api-contracts";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  servingAssignments,
  servingAvailabilityRecords,
  servingCheckIns
} from "../../shared/db/schema/serving.js";
import {
  decodeListCursor,
  listPageFromRows,
  mapListPage,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  availabilityFromRow,
  checkInFromRow
} from "./postgres_serving_mappers.js";
import { lockServingWriters } from "./postgres_serving_write_locks.js";
import type {
  ServingAvailabilityWriteDecision,
  ServingCheckInWriteDecision
} from "./serving.repository.js";
import {
  assignmentScheduleState,
  availabilityConflictIds
} from "./serving_schedule_rules.js";

export class PostgresServingSubresourceRepository {
  constructor(private readonly db: AppDb) {}

  async listAvailability(
    query: ServingAvailabilityListQuery
  ): Promise<ListPage<ServingAvailabilityRecord>> {
    const filters = [
      query.userId
        ? eq(servingAvailabilityRecords.userId, query.userId)
        : undefined,
      query.status
        ? eq(servingAvailabilityRecords.status, query.status)
        : undefined,
      query.from
        ? gte(servingAvailabilityRecords.startsAt, new Date(query.from))
        : undefined,
      query.to
        ? lte(servingAvailabilityRecords.startsAt, new Date(query.to))
        : undefined,
      afterListCursor(
        servingAvailabilityRecords.startsAt,
        servingAvailabilityRecords.id,
        query.cursor ? decodeListCursor(query.cursor) : null,
        "oldest_first"
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(servingAvailabilityRecords)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(
        asc(servingAvailabilityRecords.startsAt),
        asc(servingAvailabilityRecords.id)
      )
      .limit(query.limit + 1);
    return mapListPage(
      listPageFromRows(rows, query.limit, (row) => ({
        at: row.startsAt,
        id: row.id
      })),
      availabilityFromRow
    );
  }

  async createAvailability(
    userId: string,
    input: ServingAvailabilityUpsertRequest,
    decide: ServingAvailabilityWriteDecision,
    audit: AuditLogBuilder<ServingAvailabilityRecord>
  ): Promise<ServingAvailabilityRecord> {
    return this.db.transaction(async (transaction) => {
      await lockServingWriters(transaction, "availability", [userId]);
      const existingRows = await transaction
        .select()
        .from(servingAvailabilityRecords)
        .where(eq(servingAvailabilityRecords.userId, userId))
        .for("update");
      decide({
        userId,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        conflictingRecordIds: availabilityConflictIds(existingRows, {
          userId,
          startsAt: input.startsAt,
          endsAt: input.endsAt
        })
      });
      const [created] = await transaction
        .insert(servingAvailabilityRecords)
        .values({
          userId,
          startsAt: new Date(input.startsAt),
          endsAt: new Date(input.endsAt),
          status: input.status,
          note: input.note.trim(),
          updatedAt: new Date()
        })
        .returning();
      if (!created) {
        throw new Error("Failed to create serving availability.");
      }
      const record = availabilityFromRow(created);
      await new PostgresAuditRepository(transaction).record(audit(record));
      return record;
    });
  }

  async listCheckIns(
    query: ServingCheckInListQuery
  ): Promise<ListPage<ServingCheckInRecord>> {
    const filters = [
      query.assignmentId
        ? eq(servingCheckIns.assignmentId, query.assignmentId)
        : undefined,
      query.userId ? eq(servingCheckIns.userId, query.userId) : undefined,
      query.status ? eq(servingCheckIns.status, query.status) : undefined,
      afterListCursor(
        servingCheckIns.updatedAt,
        servingCheckIns.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(servingCheckIns)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(servingCheckIns.updatedAt), desc(servingCheckIns.id))
      .limit(query.limit + 1);
    return mapListPage(
      listPageFromRows(rows, query.limit, (row) => ({
        at: row.updatedAt,
        id: row.id
      })),
      checkInFromRow
    );
  }

  async upsertCheckIn(
    assignmentId: string,
    input: ServingCheckInUpsertRequest,
    decide: ServingCheckInWriteDecision,
    audit: AuditLogBuilder<ServingCheckInRecord>
  ): Promise<ServingCheckInRecord | null> {
    return this.db.transaction(async (transaction) => {
      const [assignment] = await transaction
        .select()
        .from(servingAssignments)
        .where(eq(servingAssignments.id, assignmentId))
        .for("update")
        .limit(1);
      if (!assignment) {
        return null;
      }
      const [existing] = await transaction
        .select()
        .from(servingCheckIns)
        .where(eq(servingCheckIns.assignmentId, assignmentId))
        .for("update")
        .limit(1);
      decide({
        assignment: assignmentScheduleState(assignment),
        current: existing ? checkInFromRow(existing) : null,
        nextStatus: input.status
      });
      const now = new Date();
      const checkedInAt = resolveCheckedInAt(input, existing?.checkedInAt, now);
      const [saved] = await transaction
        .insert(servingCheckIns)
        .values({
          assignmentId,
          userId: assignment.userId,
          status: input.status,
          checkedInAt,
          note: input.note.trim(),
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: servingCheckIns.assignmentId,
          set: {
            userId: assignment.userId,
            status: input.status,
            checkedInAt,
            note: input.note.trim(),
            updatedAt: now
          }
        })
        .returning();
      if (!saved) {
        throw new Error("Failed to save serving check-in.");
      }
      const record = checkInFromRow(saved);
      await new PostgresAuditRepository(transaction).record(audit(record));
      return record;
    });
  }
}

function resolveCheckedInAt(
  input: ServingCheckInUpsertRequest,
  existing: Date | null | undefined,
  now: Date
) {
  if (input.status !== "checked_in") {
    return null;
  }
  if (input.checkedInAt === undefined || input.checkedInAt === null) {
    return existing ?? now;
  }
  return new Date(input.checkedInAt);
}
