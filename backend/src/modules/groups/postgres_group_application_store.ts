import type {
  GroupApplication,
  GroupApplicationListQuery,
  GroupMembershipStatus
} from "@mbc/api-contracts";
import { and, desc, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  groupApplications,
  groupMemberships,
  ministryGroups
} from "../../shared/db/schema/groups.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { PostgresMemberRepository } from "../members/postgres-member.repository.js";
import type {
  GroupApplicationAttempt,
  GroupApplicationCreateInput,
  GroupApplicationSubmissionDecision,
  GroupApplicationTransitionAttempt,
  GroupApplicationTransitionDecision,
  GroupApplicationTransitionInput
} from "./group.repository.js";
import { isInGroup, projectMemberGroup } from "./group_member_projection.js";
import { lockGroupMember } from "./postgres_group_member_lock.js";
import { applicationFromRow } from "./postgres_group_mappers.js";
import {
  activeGroupMembershipFilter,
  groupMembershipFilter,
  otherActiveGroupId
} from "./postgres_group_membership_queries.js";

export class PostgresGroupApplicationStore {
  constructor(private readonly db: AppDb) {}

  async list(
    groupId: string,
    query: GroupApplicationListQuery
  ): Promise<ListPage<GroupApplication>> {
    const filters = [
      eq(groupApplications.groupId, groupId),
      query.status ? eq(groupApplications.status, query.status) : undefined,
      query.query
        ? or(
            containsText(groupApplications.memberDisplayName, query.query),
            containsText(groupApplications.memberEmail, query.query),
            containsText(groupApplications.note, query.query)
          )
        : undefined,
      afterListCursor(
        groupApplications.updatedAt,
        groupApplications.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(groupApplications)
      .where(and(...filters))
      .orderBy(desc(groupApplications.updatedAt), desc(groupApplications.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      applicationFromRow
    );
  }

  async getById(
    groupId: string,
    applicationId: string
  ): Promise<GroupApplication | null> {
    const [row] = await this.db
      .select()
      .from(groupApplications)
      .where(
        and(
          eq(groupApplications.groupId, groupId),
          eq(groupApplications.id, applicationId)
        )
      )
      .limit(1);
    return row ? applicationFromRow(row) : null;
  }

  async submit(
    input: GroupApplicationCreateInput,
    decide: GroupApplicationSubmissionDecision,
    audit: AuditLogBuilder<GroupApplicationAttempt>
  ): Promise<GroupApplicationAttempt | null> {
    return this.db.transaction(async (transaction) => {
      const audited = async (attempt: GroupApplicationAttempt) => {
        await new PostgresAuditRepository(transaction).record(audit(attempt));
        return attempt;
      };
      const [group] = await transaction
        .select({
          status: ministryGroups.status,
          visibility: ministryGroups.visibility,
          capacity: ministryGroups.capacity
        })
        .from(ministryGroups)
        .where(eq(ministryGroups.id, input.groupId))
        .for("update")
        .limit(1);
      if (!group) {
        return null;
      }
      const [existing] = await transaction
        .select()
        .from(groupApplications)
        .where(
          and(
            eq(groupApplications.groupId, input.groupId),
            eq(groupApplications.userId, input.userId),
            eq(groupApplications.status, "submitted")
          )
        )
        .orderBy(desc(groupApplications.updatedAt))
        .limit(1);
      if (existing) {
        return audited({
          application: applicationFromRow(existing),
          created: false
        });
      }
      const [membership] = await transaction
        .select({ status: groupMemberships.status })
        .from(groupMemberships)
        .where(groupMembershipFilter(input.groupId, input.userId))
        .limit(1);
      const activeMemberCount = await countActiveMembers(
        transaction,
        input.groupId
      );
      decide({
        groupStatus: group.status,
        visibility: group.visibility,
        capacity: group.capacity,
        activeMemberCount,
        membershipStatus: membership?.status ?? null
      });
      const [row] = await transaction
        .insert(groupApplications)
        .values({
          groupId: input.groupId,
          userId: input.userId,
          memberDisplayName: input.memberDisplayName,
          memberEmail: input.memberEmail,
          status: "submitted",
          note: input.note?.trim() ?? "",
          updatedAt: new Date()
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create group application.");
      }
      return audited({ application: applicationFromRow(row), created: true });
    });
  }

  async transition(
    input: GroupApplicationTransitionInput,
    decide: GroupApplicationTransitionDecision,
    audit: AuditLogBuilder<GroupApplicationTransitionAttempt>
  ): Promise<GroupApplicationTransitionAttempt | null> {
    return this.db.transaction(async (transaction) => {
      const audited = async (attempt: GroupApplicationTransitionAttempt) => {
        await new PostgresAuditRepository(transaction).record(audit(attempt));
        return attempt;
      };
      const [group] = await transaction
        .select({ status: ministryGroups.status, capacity: ministryGroups.capacity })
        .from(ministryGroups)
        .where(eq(ministryGroups.id, input.groupId))
        .for("update")
        .limit(1);
      if (!group) {
        return null;
      }
      const [application] = await transaction
        .select()
        .from(groupApplications)
        .where(
          and(
            eq(groupApplications.groupId, input.groupId),
            eq(groupApplications.id, input.applicationId),
            input.expectedUserId
              ? eq(groupApplications.userId, input.expectedUserId)
              : undefined
          )
        )
        .for("update")
        .limit(1);
      if (!application) {
        return null;
      }
      const [membership] = await transaction
        .select({ status: groupMemberships.status })
        .from(groupMemberships)
        .where(groupMembershipFilter(input.groupId, application.userId))
        .limit(1);
      const membershipStatus = membership?.status ?? null;
      decide({
        groupStatus: group.status,
        capacity: group.capacity,
        activeMemberCount: await countActiveMembers(transaction, input.groupId),
        currentStatus: application.status,
        nextStatus: input.status,
        userId: application.userId,
        memberExists: await lockGroupMember(transaction, application.userId),
        membershipStatus
      });
      if (application.status === input.status) {
        return audited({
          application: applicationFromRow(application),
          changed: false
        });
      }
      const [row] = await transaction
        .update(groupApplications)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(groupApplications.id, input.applicationId))
        .returning();
      if (!row) {
        return null;
      }
      if (input.status === "approved") {
        // Someone staff already put in the group stays as they are, a
        // leader too.
        if (!isInGroup(membershipStatus)) {
          await transaction
            .insert(groupMemberships)
            .values({
              groupId: input.groupId,
              userId: application.userId,
              status: "active",
              updatedAt: new Date()
            })
            .onConflictDoUpdate({
              target: [groupMemberships.groupId, groupMemberships.userId],
              set: { status: "active", updatedAt: new Date() }
            });
        }
        await projectMemberGroup(
          new PostgresMemberRepository(transaction),
          input.groupId,
          application.userId,
          "active",
          () => otherActiveGroupId(transaction, input.groupId, application.userId)
        );
      }
      return audited({ application: applicationFromRow(row), changed: true });
    });
  }

  async getMembershipStatus(
    groupId: string,
    userId: string
  ): Promise<GroupMembershipStatus | null> {
    const [row] = await this.db
      .select({ status: groupMemberships.status })
      .from(groupMemberships)
      .where(groupMembershipFilter(groupId, userId))
      .limit(1);
    return row?.status ?? null;
  }

  async countActiveMembers(groupId: string): Promise<number> {
    return countActiveMembers(this.db, groupId);
  }
}

type QueryDb = Pick<AppDb, "select">;

export async function countActiveMembers(db: QueryDb, groupId: string) {
  const [row] = await db
    .select({ total: sql<number>`count(*)` })
    .from(groupMemberships)
    .where(activeGroupMembershipFilter(groupId));
  return Number(row?.total ?? 0);
}
