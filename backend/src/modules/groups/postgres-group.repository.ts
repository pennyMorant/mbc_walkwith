import type {
  GroupApplication,
  GroupApplicationListQuery,
  GroupAttendance,
  GroupMeeting,
  GroupMeetingListQuery,
  GroupMaterialAssignment,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest,
  GroupMembership,
  GroupMembershipListQuery,
  GroupMembershipStatus,
  MinistryGroup,
  MinistryGroupListQuery,
  MinistryGroupUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  groupApplications,
  groupMemberships,
  ministryGroups
} from "../../shared/db/schema/groups.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  GroupApplicationAttempt,
  GroupApplicationCreateInput,
  GroupApplicationSubmissionDecision,
  GroupApplicationTransitionAttempt,
  GroupApplicationTransitionDecision,
  GroupApplicationTransitionInput,
  GroupMembershipTransitionAttempt,
  GroupMembershipTransitionDecision,
  GroupMembershipTransitionInput,
  GroupRepository,
  GroupUpdateAttempt,
  GroupUpdateValidator
} from "./group.repository.js";
import type { GroupCreateRecord } from "./group_client_request.js";
import { PostgresGroupActivityStore } from "./postgres_group_activity_store.js";
import {
  countActiveMembers,
  PostgresGroupApplicationStore
} from "./postgres_group_application_store.js";
import { PostgresGroupMembershipStore } from "./postgres_group_membership_store.js";
import { activeGroupMembershipFilter } from "./postgres_group_membership_queries.js";

export class PostgresGroupRepository implements GroupRepository {
  private readonly activityStore: PostgresGroupActivityStore;
  private readonly applicationStore: PostgresGroupApplicationStore;
  private readonly membershipStore: PostgresGroupMembershipStore;

  constructor(private readonly db: AppDb) {
    this.activityStore = new PostgresGroupActivityStore(db);
    this.applicationStore = new PostgresGroupApplicationStore(db);
    this.membershipStore = new PostgresGroupMembershipStore(db);
  }

  async list(query: MinistryGroupListQuery): Promise<ListPage<MinistryGroup>> {
    const { items, nextCursor } = await this.selectGroups(query);
    return {
      items: await Promise.all(items.map((row) => this.groupFromRow(row))),
      nextCursor
    };
  }

  async listForPublic(query: MinistryGroupListQuery): Promise<ListPage<MinistryGroup>> {
    const { items, nextCursor } = await this.selectGroups(query, undefined, true);
    return {
      items: await Promise.all(items.map((row) => this.groupFromRow(row))),
      nextCursor
    };
  }

  async listForMember(
    query: MinistryGroupListQuery,
    userId: string
  ): Promise<ListPage<MinistryGroup>> {
    const { items, nextCursor } = await this.selectGroups(query, userId);
    return {
      items: await Promise.all(
        items.map(async (row) =>
          this.withMemberState(await this.groupFromRow(row), userId)
        )
      ),
      nextCursor
    };
  }

  async listMine(userId: string): Promise<MinistryGroup[]> {
    const membershipRows = await this.db
      .select({ groupId: groupMemberships.groupId })
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.userId, userId),
          or(
            eq(groupMemberships.status, "active"),
            eq(groupMemberships.status, "leader")
          )
        )
      )
      .orderBy(desc(groupMemberships.updatedAt));
    const groups = await Promise.all(
      membershipRows.map(async ({ groupId }) => {
        const group = await this.getById(groupId);
        return group ? this.withMemberState(group, userId) : null;
      })
    );
    return groups.filter((group): group is MinistryGroup => group !== null);
  }

  async getById(id: string): Promise<MinistryGroup | null> {
    const [row] = await this.db
      .select()
      .from(ministryGroups)
      .where(eq(ministryGroups.id, id))
      .limit(1);
    return row ? this.groupFromRow(row) : null;
  }

  async getByIdForPublic(id: string): Promise<MinistryGroup | null> {
    const [row] = await this.db
      .select()
      .from(ministryGroups)
      .where(
        and(
          eq(ministryGroups.id, id),
          eq(ministryGroups.visibility, "public")
        )
      )
      .limit(1);
    return row ? this.groupFromRow(row) : null;
  }

  async getByIdForMember(
    id: string,
    userId: string
  ): Promise<MinistryGroup | null> {
    const [row] = await this.db
      .select()
      .from(ministryGroups)
      .where(
        and(
          eq(ministryGroups.id, id),
          or(
            eq(ministryGroups.visibility, "public"),
            eq(ministryGroups.visibility, "members"),
            and(
              eq(ministryGroups.visibility, "group"),
              hasActiveGroupMembership(userId)
            )
          )
        )
      )
      .limit(1);
    return row ? this.withMemberState(await this.groupFromRow(row), userId) : null;
  }

  async create(
    input: GroupCreateRecord,
    audit: AuditLogBuilder<MinistryGroup>
  ): Promise<ClientRequestResult<MinistryGroup>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: ministryGroups,
        request: clientRequest,
        toRecord: async (row) =>
          groupFromRowWithCount(
            row,
            await countActiveMembers(transaction, row.id)
          ),
        create: async (requestValues) => {
          const [row] = await transaction
            .insert(ministryGroups)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create group.");
          }
          const group = groupFromRowWithCount(row, 0);
          await new PostgresAuditRepository(transaction).record(audit(group));
          return group;
        }
      })
    );
  }

  async update(
    id: string,
    input: MinistryGroupUpdateRequest,
    validate: GroupUpdateValidator,
    audit: AuditLogBuilder<GroupUpdateAttempt>
  ): Promise<MinistryGroup | null> {
    return this.db.transaction(async (transaction) => {
      const [existingRow] = await transaction
        .select()
        .from(ministryGroups)
        .where(eq(ministryGroups.id, id))
        .for("update")
        .limit(1);
      if (!existingRow) {
        return null;
      }
      const [countRow] = await transaction
        .select({ total: sql<number>`count(*)` })
        .from(groupMemberships)
        .where(activeGroupMembershipFilter(id));
      const existing = groupFromRowWithCount(
        existingRow,
        Number(countRow?.total ?? 0)
      );
      validate({ group: existing, activeMemberCount: existing.memberCount });
      const [updatedRow] = await transaction
        .update(ministryGroups)
        .set({
          name: input.name?.trim() ?? existing.name,
          description:
            input.description === undefined
              ? existing.description
              : input.description.trim(),
          meetingTime:
            input.meetingTime === undefined
              ? existing.meetingTime
              : input.meetingTime.trim(),
          location:
            input.location === undefined
              ? existing.location
              : input.location.trim(),
          leaderName:
            input.leaderName === undefined
              ? existing.leaderName
              : input.leaderName.trim(),
          visibility: input.visibility ?? existing.visibility,
          status: input.status ?? existing.status,
          capacity:
            input.capacity === undefined ? existing.capacity : input.capacity,
          updatedAt: new Date()
        })
        .where(eq(ministryGroups.id, id))
        .returning();
      if (!updatedRow) {
        return null;
      }
      // The group's row lock keeps the member count as it was read.
      const updated = groupFromRowWithCount(updatedRow, existing.memberCount);
      await new PostgresAuditRepository(transaction).record(
        audit({ before: existing, after: updated })
      );
      return updated;
    });
  }

  async listApplications(
    groupId: string,
    query: GroupApplicationListQuery
  ): Promise<ListPage<GroupApplication>> {
    return this.applicationStore.list(groupId, query);
  }

  async getApplicationById(
    groupId: string,
    applicationId: string
  ): Promise<GroupApplication | null> {
    return this.applicationStore.getById(groupId, applicationId);
  }

  async submitApplication(
    input: GroupApplicationCreateInput,
    decide: GroupApplicationSubmissionDecision,
    audit: AuditLogBuilder<GroupApplicationAttempt>
  ): Promise<GroupApplicationAttempt | null> {
    return this.applicationStore.submit(input, decide, audit);
  }

  async transitionApplication(
    input: GroupApplicationTransitionInput,
    decide: GroupApplicationTransitionDecision,
    audit: AuditLogBuilder<GroupApplicationTransitionAttempt>
  ): Promise<GroupApplicationTransitionAttempt | null> {
    return this.applicationStore.transition(input, decide, audit);
  }

  async getMembershipStatus(
    groupId: string,
    userId: string
  ): Promise<GroupMembershipStatus | null> {
    return this.applicationStore.getMembershipStatus(groupId, userId);
  }

  async countActiveMembers(groupId: string): Promise<number> {
    return this.applicationStore.countActiveMembers(groupId);
  }

  async listMemberships(
    groupId: string,
    query: GroupMembershipListQuery
  ): Promise<ListPage<GroupMembership>> {
    return this.membershipStore.list(groupId, query);
  }

  async transitionMembership(
    groupId: string,
    userId: string,
    input: GroupMembershipTransitionInput,
    decide: GroupMembershipTransitionDecision,
    audit: AuditLogBuilder<GroupMembershipTransitionAttempt>
  ): Promise<GroupMembershipTransitionAttempt | null> {
    return this.membershipStore.transition(
      groupId,
      userId,
      input,
      decide,
      audit
    );
  }

  async listMaterialAssignments(
    groupId: string,
    query: GroupMaterialAssignmentListQuery
  ): Promise<ListPage<GroupMaterialAssignment>> {
    return this.activityStore.listMaterialAssignments(groupId, query);
  }

  async getMaterialAssignment(
    groupId: string,
    assignmentId: string
  ): Promise<GroupMaterialAssignment | null> {
    return this.activityStore.getMaterialAssignment(groupId, assignmentId);
  }

  async createMaterialAssignment(
    ...create: Parameters<GroupRepository["createMaterialAssignment"]>
  ): Promise<ClientRequestResult<GroupMaterialAssignment>> {
    return this.activityStore.createMaterialAssignment(...create);
  }

  async updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<GroupMaterialAssignment | null> {
    return this.activityStore.updateMaterialAssignment(
      groupId,
      assignmentId,
      input,
      audit
    );
  }

  async listMeetings(
    groupId: string,
    query: GroupMeetingListQuery
  ): Promise<ListPage<GroupMeeting>> {
    return this.activityStore.listMeetings(groupId, query);
  }

  async getAttendance(groupId: string, date: string): Promise<GroupAttendance> {
    return this.activityStore.getAttendance(groupId, date);
  }

  async saveAttendance(
    ...save: Parameters<GroupRepository["saveAttendance"]>
  ): ReturnType<GroupRepository["saveAttendance"]> {
    return this.activityStore.saveAttendance(...save);
  }

  private async selectGroups(
    query: MinistryGroupListQuery,
    memberVisibleUserId?: string,
    publicOnly = false
  ) {
    const filters = [
      query.status ? eq(ministryGroups.status, query.status) : undefined,
      query.visibility ? eq(ministryGroups.visibility, query.visibility) : undefined,
      publicOnly ? eq(ministryGroups.visibility, "public") : undefined,
      memberVisibleUserId
        ? or(
            eq(ministryGroups.visibility, "public"),
            eq(ministryGroups.visibility, "members"),
            and(
              eq(ministryGroups.visibility, "group"),
              hasActiveGroupMembership(memberVisibleUserId)
            )
          )
        : undefined,
      query.query
        ? or(
            containsText(ministryGroups.name, query.query),
            containsText(ministryGroups.description, query.query),
            containsText(ministryGroups.location, query.query),
            containsText(ministryGroups.leaderName, query.query)
          )
        : undefined,
      afterListCursor(
        ministryGroups.updatedAt,
        ministryGroups.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(ministryGroups)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(ministryGroups.updatedAt), desc(ministryGroups.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      (row) => row
    );
  }

  private async groupFromRow(
    row: typeof ministryGroups.$inferSelect
  ): Promise<MinistryGroup> {
    return groupFromRowWithCount(row, await this.countActiveMembers(row.id));
  }

  private async withMemberState(group: MinistryGroup, userId: string) {
    const [membership] = await this.db
      .select()
      .from(groupMemberships)
      .where(
        and(
          eq(groupMemberships.groupId, group.id),
          eq(groupMemberships.userId, userId)
        )
      )
      .limit(1);
    const [application] = await this.db
      .select()
      .from(groupApplications)
      .where(
        and(
          eq(groupApplications.groupId, group.id),
          eq(groupApplications.userId, userId)
        )
      )
      .orderBy(desc(groupApplications.updatedAt))
      .limit(1);
    return {
      ...group,
      myApplicationId: application?.id ?? null,
      myApplicationStatus: application?.status ?? null,
      myMembershipStatus: membership?.status ?? null
    };
  }
}

function hasActiveGroupMembership(userId: string) {
  return sql`exists (
    select 1
    from group_memberships membership
    where membership.group_id = ${ministryGroups.id}
      and membership.user_id = ${userId}
      and membership.status in ('active', 'leader')
  )`;
}

function groupFromRowWithCount(
  row: typeof ministryGroups.$inferSelect,
  memberCount: number
): MinistryGroup {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    meetingTime: row.meetingTime,
    location: row.location,
    leaderName: row.leaderName,
    visibility: row.visibility,
    status: row.status,
    capacity: row.capacity,
    memberCount,
    myApplicationId: null,
    myApplicationStatus: null,
    myMembershipStatus: null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}
