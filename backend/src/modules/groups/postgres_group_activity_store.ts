import type {
  GroupAttendanceListQuery,
  GroupAttendanceRecord,
  GroupMaterialAssignment,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, gte, lte } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  groupAttendanceRecords,
  groupMaterialAssignments,
  groupMemberships,
  ministryGroups
} from "../../shared/db/schema/groups.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { GroupMaterialCreateRecord } from "./group_client_request.js";
import {
  attendanceRecordFromRow,
  materialAssignmentFromRow
} from "./postgres_group_mappers.js";
import { groupMembershipFilter } from "./postgres_group_membership_queries.js";
import type { GroupAttendanceUpsertInput } from "./group.repository.js";

export class PostgresGroupActivityStore {
  constructor(private readonly db: AppDb) {}

  async listMaterialAssignments(
    groupId: string,
    query: GroupMaterialAssignmentListQuery
  ): Promise<ListPage<GroupMaterialAssignment>> {
    const filters = [
      eq(groupMaterialAssignments.groupId, groupId),
      query.status
        ? eq(groupMaterialAssignments.status, query.status)
        : undefined,
      query.materialType
        ? eq(groupMaterialAssignments.materialType, query.materialType)
        : undefined,
      afterListCursor(
        groupMaterialAssignments.updatedAt,
        groupMaterialAssignments.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(groupMaterialAssignments)
      .where(and(...filters))
      .orderBy(desc(groupMaterialAssignments.updatedAt), desc(groupMaterialAssignments.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      materialAssignmentFromRow
    );
  }

  async createMaterialAssignment(
    groupId: string,
    input: GroupMaterialCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<ClientRequestResult<GroupMaterialAssignment>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: groupMaterialAssignments,
        within: eq(groupMaterialAssignments.groupId, groupId),
        request: clientRequest,
        toRecord: materialAssignmentFromRow,
        create: async (requestValues) => {
          requireAllowed();
          const [row] = await transaction
            .insert(groupMaterialAssignments)
            .values({
              ...details,
              ...requestValues,
              groupId,
              dueAt: details.dueAt ? new Date(details.dueAt) : null,
              updatedAt: new Date()
            })
            .returning();
          if (!row) {
            throw new Error("Failed to create group material assignment.");
          }
          const material = materialAssignmentFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(material));
          return material;
        }
      })
    );
  }

  async getMaterialAssignment(
    groupId: string,
    assignmentId: string
  ): Promise<GroupMaterialAssignment | null> {
    const [row] = await this.db
      .select()
      .from(groupMaterialAssignments)
      .where(
        and(
          eq(groupMaterialAssignments.groupId, groupId),
          eq(groupMaterialAssignments.id, assignmentId)
        )
      )
      .limit(1);
    return row ? materialAssignmentFromRow(row) : null;
  }

  async updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<GroupMaterialAssignment | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(groupMaterialAssignments)
        .where(
          and(
            eq(groupMaterialAssignments.groupId, groupId),
            eq(groupMaterialAssignments.id, assignmentId)
          )
        )
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      const [row] = await transaction
        .update(groupMaterialAssignments)
        .set({
          materialType: input.materialType ?? existing.materialType,
          materialId:
            input.materialId === undefined
              ? existing.materialId
              : input.materialId.trim(),
          title:
            input.title === undefined ? existing.title : input.title.trim(),
          status: input.status ?? existing.status,
          dueAt:
            input.dueAt === undefined
              ? existing.dueAt
              : input.dueAt
                ? new Date(input.dueAt)
                : null,
          updatedAt: new Date()
        })
        .where(eq(groupMaterialAssignments.id, assignmentId))
        .returning();
      if (!row) {
        return null;
      }
      const assignment = materialAssignmentFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(assignment));
      return assignment;
    });
  }

  async listAttendanceRecords(
    groupId: string,
    query: GroupAttendanceListQuery
  ): Promise<ListPage<GroupAttendanceRecord>> {
    const filters = [
      eq(groupAttendanceRecords.groupId, groupId),
      query.from
        ? gte(groupAttendanceRecords.meetingDate, new Date(query.from))
        : undefined,
      query.to
        ? lte(groupAttendanceRecords.meetingDate, new Date(query.to))
        : undefined,
      query.status ? eq(groupAttendanceRecords.status, query.status) : undefined,
      afterListCursor(
        groupAttendanceRecords.meetingDate,
        groupAttendanceRecords.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(groupAttendanceRecords)
      .where(and(...filters))
      .orderBy(desc(groupAttendanceRecords.meetingDate), desc(groupAttendanceRecords.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.meetingDate, id: row.id }),
      attendanceRecordFromRow
    );
  }

  async upsertAttendanceRecord(
    groupId: string,
    input: GroupAttendanceUpsertInput,
    audit: AuditLogBuilder<GroupAttendanceRecord>
  ): Promise<GroupAttendanceRecord | null> {
    return this.db.transaction(async (transaction) => {
      const memberUserId = input.memberUserId.trim();
      // The group before the membership, as membership changes lock them. The
      // insert's foreign key locks the group too, and would do so last.
      await transaction
        .select({ id: ministryGroups.id })
        .from(ministryGroups)
        .where(eq(ministryGroups.id, groupId))
        .for("key share");
      const [membership] = await transaction
        .select({ status: groupMemberships.status })
        .from(groupMemberships)
        .where(groupMembershipFilter(groupId, memberUserId))
        .for("update")
        .limit(1);
      if (
        !membership ||
        (membership.status !== "active" && membership.status !== "leader")
      ) {
        return null;
      }
      const meetingDate = new Date(input.meetingDate);
      const [row] = await transaction
        .insert(groupAttendanceRecords)
        .values({
          groupId,
          meetingDate,
          memberUserId,
          memberDisplayName: input.memberDisplayName.trim(),
          status: input.status,
          note: input.note.trim(),
          updatedAt: new Date()
        })
        .onConflictDoUpdate({
          target: [
            groupAttendanceRecords.groupId,
            groupAttendanceRecords.meetingDate,
            groupAttendanceRecords.memberUserId
          ],
          set: {
            memberDisplayName: input.memberDisplayName.trim(),
            status: input.status,
            note: input.note.trim(),
            updatedAt: new Date()
          }
        })
        .returning();
      if (!row) {
        throw new Error("Failed to upsert group attendance record.");
      }
      const record = attendanceRecordFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(record));
      return record;
    });
  }
}
