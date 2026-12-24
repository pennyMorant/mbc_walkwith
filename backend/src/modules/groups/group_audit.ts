import type { GroupApplication, GroupMembership } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { GroupMembershipTransitionAttempt } from "./group.repository.js";

export type GroupApplicationAuditAction =
  | "group.application.submit"
  | "group.application.duplicate"
  | "group.application.withdraw"
  | "group.application.withdraw_duplicate"
  | "group.application.review"
  | "group.application.review_duplicate";

/**
 * The audit row for an application intent: the change it made, or the
 * duplicate it repeated. The repository writes it in the intent's
 * transaction, so it commits with the change.
 */
export function groupApplicationAudit(
  action: GroupApplicationAuditAction,
  actorUserId: string | null,
  application: GroupApplication
): AuditLogInput {
  return {
    actorUserId,
    action,
    resourceType: "group_application",
    resourceId: application.id,
    // Whether there is a note, never its text.
    afterJson: {
      id: application.id,
      groupId: application.groupId,
      userId: application.userId,
      status: application.status,
      hasNote: application.note.trim().length > 0
    }
  };
}

/**
 * The audit row for an admin's membership status change, or for the same
 * status again; written in the change's transaction.
 */
export function groupMembershipAudit(
  actorAdminUserId: string | null,
  attempt: GroupMembershipTransitionAttempt
): AuditLogInput {
  const { membership } = attempt;
  return {
    actorUserId: actorAdminUserId,
    action: attempt.changed
      ? "group.membership.update"
      : "group.membership.update_duplicate",
    resourceType: "group_membership",
    resourceId: `${membership.groupId}:${membership.userId}`,
    beforeJson: membershipSnapshot(membership, attempt.previousStatus),
    afterJson: membershipSnapshot(membership, membership.status)
  };
}

function membershipSnapshot(
  membership: GroupMembership,
  status: GroupMembership["status"]
) {
  return {
    groupId: membership.groupId,
    userId: membership.userId,
    status
  };
}
