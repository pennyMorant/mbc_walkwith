import type {
  ServingAssignment,
  ServingAvailabilityRecord,
  ServingCheckInRecord,
  ServingRole,
  ServingTeam
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// Notes stay out of every row: it says whether there is one, never its text.

export function servingTeamAudit(
  action: "serving.team.create" | "serving.team.update",
  actorAdminUserId: string | null,
  team: ServingTeam
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "serving_team",
    resourceId: team.id,
    afterJson: { id: team.id, status: team.status }
  };
}

export function servingRoleAudit(
  action: "serving.role.create" | "serving.role.update",
  actorAdminUserId: string | null,
  role: ServingRole
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "serving_role",
    resourceId: role.id,
    afterJson: { id: role.id, teamId: role.teamId, status: role.status }
  };
}

/** An admin's change to the schedule. */
export function servingAssignmentAudit(
  action: "serving.assignment.create" | "serving.assignment.update",
  actorAdminUserId: string | null,
  assignment: ServingAssignment
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "serving_assignment",
    resourceId: assignment.id,
    afterJson: {
      id: assignment.id,
      teamId: assignment.teamId,
      roleId: assignment.roleId,
      userId: assignment.userId,
      status: assignment.status,
      startsAt: assignment.startsAt
    }
  };
}

/** A member's answer to their own assignment. */
export function servingAssignmentResponseAudit(
  action: "serving.assignment.confirm" | "serving.assignment.leave_request",
  memberId: string,
  assignment: ServingAssignment
): AuditLogInput {
  return {
    actorUserId: memberId,
    action,
    resourceType: "serving_assignment",
    resourceId: assignment.id,
    afterJson: {
      id: assignment.id,
      userId: assignment.userId,
      status: assignment.status,
      startsAt: assignment.startsAt,
      hasResponseNote: assignment.responseNote.trim().length > 0
    }
  };
}

/** Availability the member or an admin recorded. */
export function servingAvailabilityAudit(
  actorUserId: string | null,
  record: ServingAvailabilityRecord
): AuditLogInput {
  return {
    actorUserId,
    action: "serving.availability.create",
    resourceType: "serving_availability",
    resourceId: record.id,
    afterJson: {
      id: record.id,
      userId: record.userId,
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      status: record.status,
      hasNote: record.note.trim().length > 0
    }
  };
}

/** A check-in the member or an admin recorded or corrected. */
export function servingCheckInAudit(
  actorUserId: string | null,
  checkIn: ServingCheckInRecord
): AuditLogInput {
  return {
    actorUserId,
    action: "serving.assignment.check_in",
    resourceType: "serving_check_in",
    resourceId: checkIn.id,
    afterJson: {
      id: checkIn.id,
      assignmentId: checkIn.assignmentId,
      userId: checkIn.userId,
      status: checkIn.status,
      hasNote: checkIn.note.trim().length > 0
    }
  };
}
