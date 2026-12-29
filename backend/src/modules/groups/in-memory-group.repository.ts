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
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  mapListPage,
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type { MemberRepository } from "../members/member.repository.js";
import type {
  GroupCreateRecord,
  GroupMaterialCreateRecord
} from "./group_client_request.js";
import { projectMemberGroup } from "./group_member_projection.js";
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
import {
  inMemoryGroupMembershipSeed,
  inMemoryGroupSeed,
  type InMemoryGroupMembership
} from "./in_memory_group_seed.js";
import { membershipKey } from "./in_memory_group_keys.js";
import { InMemoryGroupActivityStore } from "./in_memory_group_activity_store.js";
import { InMemoryGroupApplicationStore } from "./in_memory_group_application_store.js";
import { InMemoryGroupMembershipStore } from "./in_memory_group_membership_store.js";

export class InMemoryGroupRepository implements GroupRepository {
  private groups = new Map<string, MinistryGroup>(
    inMemoryGroupSeed.map((group) => [group.id, group])
  );
  private clientRequests = new InMemoryClientRequests();
  private applications = new Map<string, GroupApplication>();
  private memberships = new Map<string, InMemoryGroupMembership>(
    inMemoryGroupMembershipSeed.map((membership) => [
      membershipKey(membership.groupId, membership.userId),
      membership
    ])
  );
  private readonly activityStore = new InMemoryGroupActivityStore();
  private readonly membershipStore = new InMemoryGroupMembershipStore(
    this.groups,
    this.applications,
    this.memberships
  );
  private readonly applicationStore = new InMemoryGroupApplicationStore(
    this.groups,
    this.applications,
    this.memberships
  );

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly members: MemberRepository
  ) {}

  async list(query: MinistryGroupListQuery): Promise<ListPage<MinistryGroup>> {
    return pageAfterListCursor(this.filteredGroups(query), updatedKey, query);
  }

  async listForPublic(
    query: MinistryGroupListQuery
  ): Promise<ListPage<MinistryGroup>> {
    const groups = this.filteredGroups(query).filter(
      (group) => group.visibility === "public"
    );
    return pageAfterListCursor(groups, updatedKey, query);
  }

  async listForMember(
    query: MinistryGroupListQuery,
    userId: string
  ): Promise<ListPage<MinistryGroup>> {
    const groups = this.filteredGroups(query).filter((group) =>
      this.canMemberAccessGroup(group, userId)
    );
    return mapListPage(
      pageAfterListCursor(groups, updatedKey, query),
      (group) => this.withMemberState(group, userId)
    );
  }

  async listMine(userId: string): Promise<MinistryGroup[]> {
    return [...this.memberships.values()]
      .filter(
        (membership) =>
          membership.userId === userId &&
          activeMembershipStatuses.has(membership.status)
      )
      .map((membership) => this.groups.get(membership.groupId))
      .filter((group): group is MinistryGroup => group !== undefined)
      .map((group) => this.withMemberState(group, userId))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getById(id: string): Promise<MinistryGroup | null> {
    return this.groups.get(id) ?? null;
  }

  async getByIdForPublic(id: string): Promise<MinistryGroup | null> {
    const group = this.groups.get(id);
    return group?.visibility === "public" ? group : null;
  }

  async getByIdForMember(
    id: string,
    userId: string
  ): Promise<MinistryGroup | null> {
    const group = this.groups.get(id);
    if (!group || !this.canMemberAccessGroup(group, userId)) {
      return null;
    }
    return this.withMemberState(group, userId);
  }

  async create(
    input: GroupCreateRecord,
    audit: AuditLogBuilder<MinistryGroup>
  ): Promise<ClientRequestResult<MinistryGroup>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const group: MinistryGroup = {
      id: randomUUID(),
      ...details,
      memberCount: 0,
      myApplicationId: null,
      myApplicationStatus: null,
      myMembershipStatus: null,
      createdAt: now,
      updatedAt: now
    };
    return this.clientRequests.createOnce(
      "group",
      clientRequest,
      this.groups,
      group.id,
      () =>
        this.auditedChange(group.id, audit, () => {
          this.groups.set(group.id, group);
          return group;
        })
    );
  }

  async update(
    id: string,
    input: MinistryGroupUpdateRequest,
    validate: GroupUpdateValidator,
    audit: AuditLogBuilder<GroupUpdateAttempt>
  ): Promise<MinistryGroup | null> {
    const attempt = await this.auditedChange(id, audit, () =>
      this.updateNow(id, input, validate)
    );
    return attempt?.after ?? null;
  }

  private updateNow(
    id: string,
    input: MinistryGroupUpdateRequest,
    validate: GroupUpdateValidator
  ): GroupUpdateAttempt | null {
    const existing = this.groups.get(id);
    if (!existing) {
      return null;
    }
    validate({
      group: existing,
      activeMemberCount: this.activeMemberCount(id)
    });
    const updated: MinistryGroup = {
      ...existing,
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
        input.location === undefined ? existing.location : input.location.trim(),
      leaderName:
        input.leaderName === undefined
          ? existing.leaderName
          : input.leaderName.trim(),
      visibility: input.visibility ?? existing.visibility,
      status: input.status ?? existing.status,
      capacity: input.capacity === undefined ? existing.capacity : input.capacity,
      updatedAt: new Date().toISOString()
    };
    this.groups.set(id, updated);
    return { before: existing, after: updated };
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
    return this.auditedChange(input.groupId, audit, () =>
      this.applicationStore.submit(input, decide)
    );
  }

  async transitionApplication(
    input: GroupApplicationTransitionInput,
    decide: GroupApplicationTransitionDecision,
    audit: AuditLogBuilder<GroupApplicationTransitionAttempt>
  ): Promise<GroupApplicationTransitionAttempt | null> {
    const applicant = this.applicationStore.getById(
      input.groupId,
      input.applicationId
    );
    const memberExists = await this.memberExists(applicant?.userId);
    const attempt = await this.auditedChange(input.groupId, audit, () =>
      this.applicationStore.transition(input, decide, memberExists)
    );
    if (attempt?.changed && attempt.application.status === "approved") {
      await projectMemberGroup(
        this.members,
        input.groupId,
        attempt.application.userId,
        "active",
        this.membershipStore.otherActiveGroupId(input.groupId, attempt.application.userId)
      );
    }
    return attempt;
  }

  async getMembershipStatus(
    groupId: string,
    userId: string
  ): Promise<GroupMembershipStatus | null> {
    return this.memberships.get(membershipKey(groupId, userId))?.status ?? null;
  }

  async countActiveMembers(groupId: string): Promise<number> {
    return this.activeMemberCount(groupId);
  }

  async listMemberships(
    groupId: string,
    query: GroupMembershipListQuery
  ): Promise<ListPage<GroupMembership>> {
    const page = this.membershipStore.list(groupId, query);
    return {
      ...page,
      items: await Promise.all(
        page.items.map(async (membership) => {
          return named(
            membership,
            await this.members.getById(membership.userId)
          );
        })
      )
    };
  }

  async transitionMembership(
    groupId: string,
    userId: string,
    input: GroupMembershipTransitionInput,
    decide: GroupMembershipTransitionDecision,
    audit: AuditLogBuilder<GroupMembershipTransitionAttempt>
  ): Promise<GroupMembershipTransitionAttempt | null> {
    const member = await this.members.getById(userId);
    const attempt = await this.auditedChange(groupId, audit, () => {
      const change = this.membershipStore.transition(
        groupId,
        userId,
        input,
        decide,
        member !== null
      );
      return (
        change && { ...change, membership: named(change.membership, member) }
      );
    });
    if (attempt) {
      await projectMemberGroup(
        this.members,
        groupId,
        userId,
        attempt.membership.status,
        this.membershipStore.otherActiveGroupId(groupId, userId)
      );
    }
    return attempt;
  }

  // Read before the change: the change itself must not wait, or another
  // one would run between what it remembers and what it writes.
  private async memberExists(userId: string | undefined) {
    return userId !== undefined && (await this.members.getById(userId)) !== null;
  }

  // Like the Postgres transaction: the change's audit row is written only
  // once it succeeded, and a failed change or audit undoes the change.
  private auditedChange<T, R extends T | null>(
    groupId: string,
    audit: AuditLogBuilder<T>,
    change: () => R
  ): Promise<R> {
    const rollbacks = [
      rememberEntries(this.groups, (_, id) => id === groupId),
      rememberEntries(this.applications, (item) => item.groupId === groupId),
      rememberEntries(this.memberships, (item) => item.groupId === groupId),
      this.activityStore.remember(groupId)
    ];
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const attempt = change();
        if (attempt) {
          await writer.record(audit(attempt));
        }
        return attempt;
      },
      () => rollbacks.forEach((rollback) => rollback())
    );
  }

  private activeMemberCount(groupId: string): number {
    return [...this.memberships.values()].filter(
      (membership) =>
        membership.groupId === groupId &&
        activeMembershipStatuses.has(membership.status)
    ).length;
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
    groupId: string,
    input: GroupMaterialCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<ClientRequestResult<GroupMaterialAssignment>> {
    const id = randomUUID();
    return this.clientRequests.createOnce(
      `material:${groupId}`,
      input.clientRequest,
      this.activityStore.materialAssignments,
      id,
      () =>
        this.auditedChange(groupId, audit, () => {
          requireAllowed();
          return this.activityStore.createMaterialAssignment(id, groupId, input);
        })
    );
  }

  async updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<GroupMaterialAssignment | null> {
    return this.auditedChange(groupId, audit, () =>
      this.activityStore.updateMaterialAssignment(groupId, assignmentId, input)
    );
  }

  async listMeetings(
    groupId: string,
    query: GroupMeetingListQuery
  ): Promise<ListPage<GroupMeeting>> {
    return this.activityStore.listMeetings(groupId, query);
  }

  async getAttendance(groupId: string, date: string): Promise<GroupAttendance> {
    return this.activityStore.getAttendance(
      groupId,
      date,
      await this.activeMembers(groupId)
    );
  }

  async saveAttendance(
    groupId: string,
    date: string,
    presentUserIds: string[],
    audit: AuditLogBuilder<GroupAttendance>
  ): Promise<GroupAttendance | { unknownUserId: string } | null> {
    const members = await this.activeMembers(groupId);
    let unknownUserId: string | undefined;
    const attendance = await this.auditedChange(groupId, audit, () => {
      if (!this.groups.has(groupId)) return null;
      const result = this.activityStore.saveAttendance(
        groupId,
        date,
        presentUserIds,
        members
      );
      if ("unknownUserId" in result) {
        unknownUserId = result.unknownUserId;
        return null;
      }
      return result;
    });
    return unknownUserId === undefined ? attendance : { unknownUserId };
  }

  private async activeMembers(groupId: string) {
    const memberships = [...this.memberships.values()].filter(
      (membership) =>
        membership.groupId === groupId &&
        activeMembershipStatuses.has(membership.status)
    );
    const members = await Promise.all(
      memberships.map(({ userId }) => this.members.getById(userId))
    );
    return members
      .filter((member) => member !== null)
      .map(({ id, displayName }) => ({ userId: id, displayName }));
  }

  private filteredGroups(query: MinistryGroupListQuery) {
    return [...this.groups.values()]
      .filter((group) => {
        if (query.status && group.status !== query.status) {
          return false;
        }
        if (query.visibility && group.visibility !== query.visibility) {
          return false;
        }
        return matchesSearch(
          [group.name, group.description, group.location, group.leaderName],
          query.query
        );
      });
  }

  private withMemberState(group: MinistryGroup, userId: string): MinistryGroup {
    const membership = this.memberships.get(membershipKey(group.id, userId));
    const application = [...this.applications.values()]
      .filter((item) => item.groupId === group.id && item.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return {
      ...group,
      memberCount: [...this.memberships.values()].filter(
        (item) =>
          item.groupId === group.id &&
          ["active", "leader"].includes(item.status)
      ).length,
      myApplicationId: application?.id ?? null,
      myApplicationStatus: application?.status ?? null,
      myMembershipStatus: membership?.status ?? null
    };
  }

  private canMemberAccessGroup(group: MinistryGroup, userId: string) {
    if (["public", "members"].includes(group.visibility)) {
      return true;
    }
    if (group.visibility !== "group") {
      return false;
    }
    const membership = this.memberships.get(membershipKey(group.id, userId));
    return membership
      ? ["active", "leader"].includes(membership.status)
      : false;
  }
}

const activeMembershipStatuses = new Set<GroupMembershipStatus>([
  "active",
  "leader"
]);

function updatedKey(row: { id: string; updatedAt: string }) {
  return { at: row.updatedAt, id: row.id };
}

function named(
  membership: GroupMembership,
  member: { displayName: string; email: string } | null
): GroupMembership {
  return member
    ? {
        ...membership,
        memberDisplayName: member.displayName,
        memberEmail: member.email
      }
    : membership;
}
