import type {
  GroupMembership,
  GroupMembershipListQuery
} from "@mbc/api-contracts";
import { and, desc, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  groupMemberships,
  ministryGroups
} from "../../shared/db/schema/groups.js";
import { users } from "../../shared/db/schema/members.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { PostgresMemberRepository } from "../members/postgres-member.repository.js";
import type {
  GroupMembershipTransitionAttempt,
  GroupMembershipTransitionDecision,
  GroupMembershipTransitionInput
} from "./group.repository.js";
import { isInGroup, projectMemberGroup } from "./group_member_projection.js";
import { lockGroupMember } from "./postgres_group_member_lock.js";
import {
  activeGroupMembershipFilter,
  otherActiveGroupId
} from "./postgres_group_membership_queries.js";

export class PostgresGroupMembershipStore {
  constructor(private readonly db: AppDb) {}

  async list(
    groupId: string,
    query: GroupMembershipListQuery
  ): Promise<ListPage<GroupMembership>> {
    const filters = [
      eq(groupMemberships.groupId, groupId),
      query.status ? eq(groupMemberships.status, query.status) : undefined,
      query.query
        ? or(
            containsText(groupMemberships.userId, query.query),
            containsText(users.displayName, query.query),
            containsText(users.email, query.query)
          )
        : undefined,
      afterListCursor(
        groupMemberships.updatedAt,
        groupMemberships.userId,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select({ membership: groupMemberships, user: users })
      .from(groupMemberships)
      .leftJoin(users, membershipUserJoin())
      .where(and(...filters))
      // A membership has no id of its own: within its group the member id,
      // a text column, breaks ties, in the byte order the cursor compares.
      .orderBy(
        desc(groupMemberships.updatedAt),
        sql`${groupMemberships.userId} collate "C" desc`
      )
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      ({ membership }) => ({ at: membership.updatedAt, id: membership.userId }),
      ({ membership, user }) => projection(membership, user)
    );
  }

  async transition(
    groupId: string,
    userId: string,
    input: GroupMembershipTransitionInput,
    decide: GroupMembershipTransitionDecision,
    audit: AuditLogBuilder<GroupMembershipTransitionAttempt>
  ): Promise<GroupMembershipTransitionAttempt | null> {
    return this.db.transaction(async (transaction) => {
      const [group] = await transaction
        .select({ status: ministryGroups.status, capacity: ministryGroups.capacity })
        .from(ministryGroups)
        .where(eq(ministryGroups.id, groupId))
        .for("update")
        .limit(1);
      if (!group) {
        return null;
      }
      const [membership] = await transaction
        .select()
        .from(groupMemberships)
        .where(
          and(
            eq(groupMemberships.groupId, groupId),
            eq(groupMemberships.userId, userId)
          )
        )
        .for("update")
        .limit(1);
      if (!membership && !input.add) {
        return null;
      }
      const currentStatus = membership?.status ?? null;
      const nextStatus =
        input.add && isInGroup(currentStatus) ? currentStatus! : input.status;
      const [countRow] = await transaction
        .select({ total: sql<number>`count(*)` })
        .from(groupMemberships)
        .where(activeGroupMembershipFilter(groupId));
      decide({
        groupStatus: group.status,
        capacity: group.capacity,
        activeMemberCount: Number(countRow?.total ?? 0),
        currentStatus,
        nextStatus,
        memberExists: await lockGroupMember(transaction, userId)
      });
      const changed = currentStatus !== nextStatus;
      const [row] = changed
        ? await transaction
            .insert(groupMemberships)
            .values({ groupId, userId, status: nextStatus, updatedAt: new Date() })
            .onConflictDoUpdate({
              target: [groupMemberships.groupId, groupMemberships.userId],
              set: { status: nextStatus, updatedAt: new Date() }
            })
            .returning()
        : [membership];
      if (!row) {
        return null;
      }
      await projectMemberGroup(
        new PostgresMemberRepository(transaction),
        groupId,
        userId,
        row.status,
        () => otherActiveGroupId(transaction, groupId, userId)
      );
      const [user] = await transaction
        .select()
        .from(users)
        .where(sql`${users.id}::text = ${row.userId}`)
        .limit(1);
      const attempt: GroupMembershipTransitionAttempt = {
        membership: projection(row, user ?? null),
        previousStatus: currentStatus,
        changed
      };
      await new PostgresAuditRepository(transaction).record(audit(attempt));
      return attempt;
    });
  }
}

function membershipUserJoin() {
  return sql`${users.id}::text = ${groupMemberships.userId}`;
}

function projection(
  membership: typeof groupMemberships.$inferSelect,
  user: typeof users.$inferSelect | null
): GroupMembership {
  return {
    groupId: membership.groupId,
    userId: membership.userId,
    memberDisplayName: user?.displayName ?? membership.userId,
    memberEmail: user?.email ?? null,
    status: membership.status,
    createdAt: membership.createdAt.toISOString(),
    updatedAt: membership.updatedAt.toISOString()
  };
}
