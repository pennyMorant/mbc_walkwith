import type {
  GroupApplication,
  GroupApplicationListQuery,
  MinistryGroup
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  GroupApplicationAttempt,
  GroupApplicationCreateInput,
  GroupApplicationSubmissionDecision,
  GroupApplicationTransitionAttempt,
  GroupApplicationTransitionDecision,
  GroupApplicationTransitionInput
} from "./group.repository.js";
import type { InMemoryGroupMembership } from "./in_memory_group_seed.js";
import { isInGroup } from "./group_member_projection.js";
import { membershipKey } from "./in_memory_group_keys.js";

/**
 * Group applications for InMemoryGroupRepository, which runs submit and
 * transition with their audit row.
 */
export class InMemoryGroupApplicationStore {
  constructor(
    private readonly groups: Map<string, MinistryGroup>,
    private readonly applications: Map<string, GroupApplication>,
    private readonly memberships: Map<string, InMemoryGroupMembership>
  ) {}

  list(
    groupId: string,
    query: GroupApplicationListQuery
  ): ListPage<GroupApplication> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const applications = [...this.applications.values()].filter((application) => {
      if (application.groupId !== groupId) {
        return false;
      }
      if (query.status && application.status !== query.status) {
        return false;
      }
      if (normalizedQuery) {
        return [
          application.memberDisplayName,
          application.memberEmail,
          application.note
        ]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      }
      return true;
    });
    return pageAfterListCursor(
      applications,
      (application) => ({ at: application.updatedAt, id: application.id }),
      query
    );
  }

  getById(groupId: string, applicationId: string): GroupApplication | null {
    const application = this.applications.get(applicationId);
    return application?.groupId === groupId ? application : null;
  }

  submit(
    input: GroupApplicationCreateInput,
    decide: GroupApplicationSubmissionDecision
  ): GroupApplicationAttempt | null {
    const group = this.groups.get(input.groupId);
    if (!group) {
      return null;
    }
    const existing = [...this.applications.values()]
      .filter(
        (application) =>
          application.groupId === input.groupId &&
          application.userId === input.userId &&
          application.status === "submitted"
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (existing) {
      return { application: existing, created: false };
    }
    decide({
      groupStatus: group.status,
      visibility: group.visibility,
      capacity: group.capacity,
      activeMemberCount: this.activeMemberCount(input.groupId),
      membershipStatus:
        this.memberships.get(membershipKey(input.groupId, input.userId))
          ?.status ?? null
    });
    const now = new Date().toISOString();
    const application: GroupApplication = {
      id: randomUUID(),
      groupId: input.groupId,
      userId: input.userId,
      memberDisplayName: input.memberDisplayName,
      memberEmail: input.memberEmail,
      status: "submitted",
      note: input.note ?? "",
      createdAt: now,
      updatedAt: now
    };
    this.applications.set(application.id, application);
    return { application, created: true };
  }

  transition(
    input: GroupApplicationTransitionInput,
    decide: GroupApplicationTransitionDecision,
    memberExists: boolean
  ): GroupApplicationTransitionAttempt | null {
    const group = this.groups.get(input.groupId);
    const application = this.applications.get(input.applicationId);
    if (
      !group ||
      !application ||
      application.groupId !== input.groupId ||
      (input.expectedUserId && application.userId !== input.expectedUserId)
    ) {
      return null;
    }
    const key = membershipKey(input.groupId, application.userId);
    const existingMembership = this.memberships.get(key);
    const membershipStatus = existingMembership?.status ?? null;
    decide({
      groupStatus: group.status,
      capacity: group.capacity,
      activeMemberCount: this.activeMemberCount(input.groupId),
      currentStatus: application.status,
      nextStatus: input.status,
      userId: application.userId,
      memberExists,
      membershipStatus
    });
    if (application.status === input.status) {
      return { application, changed: false };
    }
    const updated: GroupApplication = {
      ...application,
      status: input.status,
      updatedAt: new Date().toISOString()
    };
    this.applications.set(input.applicationId, updated);
    // Someone staff already put in the group stays as they are, a leader too.
    if (input.status === "approved" && !isInGroup(membershipStatus)) {
      const now = new Date().toISOString();
      const membership: InMemoryGroupMembership = {
        groupId: input.groupId,
        userId: application.userId,
        status: "active",
        createdAt: existingMembership?.createdAt ?? now,
        updatedAt: now
      };
      this.memberships.set(key, membership);
      this.groups.set(input.groupId, {
        ...group,
        memberCount: this.activeMemberCount(input.groupId),
        updatedAt: new Date().toISOString()
      });
    }
    return { application: updated, changed: true };
  }

  private activeMemberCount(groupId: string) {
    return [...this.memberships.values()].filter(
      (membership) =>
        membership.groupId === groupId &&
        activeMembershipStatuses.has(membership.status)
    ).length;
  }
}

const activeMembershipStatuses = new Set(["active", "leader"]);
