import type {
  GroupApplication,
  GroupAttendance,
  GroupMaterialAssignment,
  GroupMembership,
  MinistryGroup
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type {
  GroupMembershipTransitionAttempt,
  GroupUpdateAttempt
} from "./group.repository.js";

export function groupCreateAudit(
  actorAdminUserId: string | null,
  group: MinistryGroup
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "group.create",
    resourceType: "group",
    resourceId: group.id,
    afterJson: groupSnapshot(group)
  };
}

export function groupUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: GroupUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "group.update",
    resourceType: "group",
    resourceId: after.id,
    beforeJson: groupSnapshot(before),
    afterJson: groupSnapshot(after)
  };
}

export function groupMaterialAudit(
  action: "group.material.assign" | "group.material.update",
  actorAdminUserId: string | null,
  assignment: GroupMaterialAssignment
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "group_material_assignment",
    resourceId: assignment.id,
    afterJson: {
      id: assignment.id,
      groupId: assignment.groupId,
      materialType: assignment.materialType,
      materialId: assignment.materialId,
      status: assignment.status,
      dueAt: assignment.dueAt
    }
  };
}

export function groupAttendanceAudit(
  actorAdminUserId: string | null,
  groupId: string,
  attendance: GroupAttendance
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "group.attendance.save",
    resourceType: "group",
    resourceId: groupId,
    afterJson: {
      id: groupId,
      meetingDate: attendance.date,
      presentUserIds: attendance.members
        .filter((member) => member.present)
        .map((member) => member.userId),
      memberCount: attendance.members.length
    }
  };
}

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
      ? attempt.previousStatus === null
        ? "group.membership.create"
        : "group.membership.update"
      : "group.membership.update_duplicate",
    resourceType: "group_membership",
    resourceId: `${membership.groupId}:${membership.userId}`,
    beforeJson:
      attempt.previousStatus === null
        ? undefined
        : membershipSnapshot(membership, attempt.previousStatus),
    afterJson: membershipSnapshot(membership, membership.status)
  };
}

function groupSnapshot(group: MinistryGroup) {
  return {
    id: group.id,
    status: group.status,
    visibility: group.visibility,
    capacity: group.capacity,
    memberCount: group.memberCount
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
