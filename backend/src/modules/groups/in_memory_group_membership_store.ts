import type {
  GroupApplication,
  GroupMembership,
  GroupMembershipListQuery,
  MinistryGroup
} from "@mbc/api-contracts";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type {
  GroupMembershipTransitionAttempt,
  GroupMembershipTransitionDecision,
  GroupMembershipTransitionInput
} from "./group.repository.js";
import type { InMemoryGroupMembership } from "./in_memory_group_seed.js";
import { isInGroup } from "./group_member_projection.js";
import { membershipKey } from "./in_memory_group_keys.js";

export class InMemoryGroupMembershipStore {
  constructor(
    private readonly groups: Map<string, MinistryGroup>,
    private readonly applications: Map<string, GroupApplication>,
    private readonly memberships: Map<string, InMemoryGroupMembership>
  ) {}

  list(
    groupId: string,
    query: GroupMembershipListQuery
  ): ListPage<GroupMembership> {
    const memberships = [...this.memberships.values()]
      .filter((membership) => membership.groupId === groupId)
      .map((membership) => this.projection(membership))
      .filter((membership) => {
        if (query.status && membership.status !== query.status) {
          return false;
        }
        return matchesSearch(
          [
            membership.userId,
            membership.memberDisplayName,
            membership.memberEmail
          ],
          query.query
        );
      });
    return pageAfterListCursor(
      memberships,
      (membership) => ({ at: membership.updatedAt, id: membership.userId }),
      query
    );
  }

  transition(
    groupId: string,
    userId: string,
    input: GroupMembershipTransitionInput,
    decide: GroupMembershipTransitionDecision,
    memberExists: boolean
  ): GroupMembershipTransitionAttempt | null {
    const group = this.groups.get(groupId);
    const key = membershipKey(groupId, userId);
    const membership = this.memberships.get(key);
    if (!group || (!membership && !input.add)) {
      return null;
    }
    const currentStatus = membership?.status ?? null;
    const nextStatus =
      input.add && isInGroup(currentStatus) ? currentStatus! : input.status;
    decide({
      groupStatus: group.status,
      capacity: group.capacity,
      activeMemberCount: this.activeMemberCount(groupId),
      currentStatus,
      nextStatus,
      memberExists
    });
    if (membership && currentStatus === nextStatus) {
      return {
        membership: this.projection(membership),
        previousStatus: currentStatus,
        changed: false
      };
    }
    const now = new Date().toISOString();
    const updated: InMemoryGroupMembership = {
      groupId,
      userId,
      createdAt: membership?.createdAt ?? now,
      status: nextStatus,
      updatedAt: now
    };
    this.memberships.set(key, updated);
    this.groups.set(groupId, {
      ...group,
      memberCount: this.activeMemberCount(groupId),
      updatedAt: updated.updatedAt
    });
    return {
      membership: this.projection(updated),
      previousStatus: currentStatus,
      changed: true
    };
  }

  private projection(membership: InMemoryGroupMembership): GroupMembership {
    const application = [...this.applications.values()]
      .filter(
        (item) =>
          item.groupId === membership.groupId &&
          item.userId === membership.userId
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    return {
      ...membership,
      memberDisplayName: application?.memberDisplayName ?? membership.userId,
      memberEmail: application?.memberEmail ?? null
    };
  }

  private activeMemberCount(groupId: string) {
    return [...this.memberships.values()].filter(
      (membership) =>
        membership.groupId === groupId &&
        activeMembershipStatuses.has(membership.status)
    ).length;
  }

  /** As postgres_group_membership_queries.ts reads it. */
  otherActiveGroupId(groupId: string, userId: string) {
    return async () =>
      [...this.memberships.values()]
        .filter(
          (membership) =>
            membership.userId === userId &&
            membership.groupId !== groupId &&
            isInGroup(membership.status)
        )
        .sort((a, b) =>
          `${b.updatedAt}${b.groupId}`.localeCompare(`${a.updatedAt}${a.groupId}`)
        )[0]?.groupId ?? null;
  }
}

const activeMembershipStatuses = new Set(["active", "leader"]);
