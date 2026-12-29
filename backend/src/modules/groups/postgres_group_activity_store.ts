import type {
  GroupAttendance,
  GroupMeeting,
  GroupMeetingListQuery,
  GroupMaterialAssignment,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, lt, sql } from "drizzle-orm";

import type { AppDb, AppDbOrTransaction } from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  groupAttendanceRecords,
  groupMaterialAssignments,
  groupMemberships,
  ministryGroups
} from "../../shared/db/schema/groups.js";
import { users } from "../../shared/db/schema/members.js";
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
  attendanceRoster,
  attendanceToSave,
  meetingTime
} from "./group_attendance_roster.js";
import { materialAssignmentFromRow } from "./postgres_group_mappers.js";
import { activeGroupMembershipFilter } from "./postgres_group_membership_queries.js";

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

  async listMeetings(
    groupId: string,
    query: GroupMeetingListQuery
  ): Promise<ListPage<GroupMeeting>> {
    const rows = await this.db
      .select({
        meetingDate: groupAttendanceRecords.meetingDate,
        presentCount: sql<number>`count(*) filter (where ${groupAttendanceRecords.status} = 'present')`,
        memberCount: sql<number>`count(*)`
      })
      .from(groupAttendanceRecords)
      .where(
        and(
          eq(groupAttendanceRecords.groupId, groupId),
          query.cursor
            ? lt(
                groupAttendanceRecords.meetingDate,
                new Date(meetingTime(query.cursor))
              )
            : undefined
        )
      )
      .groupBy(groupAttendanceRecords.meetingDate)
      .orderBy(desc(groupAttendanceRecords.meetingDate))
      .limit(query.limit + 1);
    const items = rows.slice(0, query.limit).map((row) => ({
      date: row.meetingDate.toISOString().slice(0, 10),
      presentCount: Number(row.presentCount),
      memberCount: Number(row.memberCount)
    }));
    return {
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)!.date : null
    };
  }

  async getAttendance(groupId: string, date: string): Promise<GroupAttendance> {
    const { saved, members } = await rosterParts(this.db, groupId, date);
    return attendanceRoster(date, saved, members);
  }

  async saveAttendance(
    groupId: string,
    date: string,
    presentUserIds: string[],
    audit: AuditLogBuilder<GroupAttendance>
  ): Promise<GroupAttendance | { unknownUserId: string } | null> {
    return this.db.transaction(async (transaction) => {
      // Membership changes lock the group too, so the roster holds still, and
      // two admins saving the same meeting take turns.
      const [group] = await transaction
        .select({ id: ministryGroups.id })
        .from(ministryGroups)
        .where(eq(ministryGroups.id, groupId))
        .for("update");
      if (!group) {
        return null;
      }
      const { saved, members } = await rosterParts(transaction, groupId, date);
      const result = attendanceToSave(
        attendanceRoster(date, saved, members),
        saved,
        presentUserIds
      );
      if ("unknownUserId" in result) {
        return result;
      }
      if (result.members.length > 0) {
        await transaction
          .insert(groupAttendanceRecords)
          .values(
            result.members.map((member) => ({
              groupId,
              meetingDate: new Date(meetingTime(date)),
              memberUserId: member.userId,
              memberDisplayName: member.displayName,
              status: member.present ? ("present" as const) : ("absent" as const),
              updatedAt: new Date()
            }))
          )
          .onConflictDoUpdate({
            target: [
              groupAttendanceRecords.groupId,
              groupAttendanceRecords.meetingDate,
              groupAttendanceRecords.memberUserId
            ],
            set: {
              status: sql`excluded.status`,
              updatedAt: sql`excluded.updated_at`
            }
          });
      }
      const attendance = attendanceRoster(date, result.members, members);
      await new PostgresAuditRepository(transaction).record(audit(attendance));
      return attendance;
    });
  }
}

async function rosterParts(
  db: AppDbOrTransaction,
  groupId: string,
  date: string
) {
  const saved = await db
    .select({
      userId: groupAttendanceRecords.memberUserId,
      displayName: groupAttendanceRecords.memberDisplayName,
      status: groupAttendanceRecords.status
    })
    .from(groupAttendanceRecords)
    .where(
      and(
        eq(groupAttendanceRecords.groupId, groupId),
        eq(groupAttendanceRecords.meetingDate, new Date(meetingTime(date)))
      )
    );
  const members = await db
    .select({ userId: groupMemberships.userId, displayName: users.displayName })
    .from(groupMemberships)
    .innerJoin(users, sql`${users.id}::text = ${groupMemberships.userId}`)
    .where(activeGroupMembershipFilter(groupId));
  return {
    saved: saved.map(({ status, ...member }) => ({
      ...member,
      present: status === "present"
    })),
    members
  };
}
