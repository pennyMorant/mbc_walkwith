import type {
  ReadingPlan,
  ReadingPlanAssignment,
  ReadingPlanDay
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// Reading plan audit rows, each written in the transaction of the change it
// describes: ids, states and counts, no text and no assignee's id.

export function readingPlanAudit(
  actorAdminUserId: string | null,
  action: "reading_plan.create" | "reading_plan.update",
  plan: ReadingPlan
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "reading_plan",
    resourceId: plan.id,
    afterJson: {
      id: plan.id,
      status: plan.status,
      visibility: plan.visibility,
      durationDays: plan.durationDays
    }
  };
}

export function readingPlanDayAudit(
  actorAdminUserId: string | null,
  day: ReadingPlanDay
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "reading_plan.day.upsert",
    resourceType: "reading_plan_day",
    resourceId: day.id,
    afterJson: {
      id: day.id,
      planId: day.planId,
      dayNumber: day.dayNumber,
      referenceCount: day.references.length
    }
  };
}

export function readingPlanAssignmentAudit(
  actorAdminUserId: string | null,
  assignment: ReadingPlanAssignment
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "reading_plan.assignment.create",
    resourceType: "reading_plan_assignment",
    resourceId: assignment.id,
    afterJson: {
      id: assignment.id,
      planId: assignment.planId,
      userType: assignment.userType,
      status: assignment.status,
      sourceType: assignment.sourceType
    }
  };
}
