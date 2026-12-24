import type { CareFollowUp, CareRequestSummary } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type {
  CareFollowUpAttempt,
  CareRequestRecord,
  CareRequestUpdateAttempt
} from "./care.repository.js";

// Care audit rows record metadata only: whether a body, internal note or
// follow-up note exists, never its text, and no member contact data.

/** The audit row for a member's care request; written in its transaction. */
export function careRequestSubmitAudit(
  request: CareRequestSummary
): AuditLogInput {
  return {
    actorUserId: request.userId,
    action: "care.request.submit",
    resourceType: "care_request",
    resourceId: request.id,
    afterJson: {
      id: request.id,
      userId: request.userId,
      status: request.status,
      privacyLevel: request.privacyLevel,
      hasBody: request.body.trim().length > 0
    }
  };
}

/**
 * The audit row for an admin's care request update: the request as the
 * update's transaction found it and as it left it.
 */
export function careRequestUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: CareRequestUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "care.request.update",
    resourceType: "care_request",
    resourceId: after.id,
    beforeJson: careRequestSnapshot(before),
    afterJson: careRequestSnapshot(after)
  };
}

/**
 * The audit rows for an admin's follow-up: the follow-up, and the request's
 * status change when the follow-up advanced it. Both are written in the
 * follow-up's transaction, all or none.
 */
export function careFollowUpAudits(
  actorAdminUserId: string | null,
  { followUp, before, after }: CareFollowUpAttempt
): AuditLogInput[] {
  const rows: AuditLogInput[] = [
    {
      actorUserId: actorAdminUserId,
      action: "care.follow_up.create",
      resourceType: "care_follow_up",
      resourceId: followUp.id,
      afterJson: followUpSnapshot(followUp)
    }
  ];
  if (before.status !== after.status) {
    rows.push({
      actorUserId: actorAdminUserId,
      action: "care.request.follow_up_advance",
      resourceType: "care_request",
      resourceId: after.id,
      beforeJson: careRequestSnapshot(before),
      afterJson: careRequestSnapshot(after)
    });
  }
  return rows;
}

function careRequestSnapshot(request: CareRequestRecord) {
  return {
    id: request.id,
    userId: request.userId,
    status: request.status,
    privacyLevel: request.privacyLevel,
    assigneeAdminUserId: request.assigneeAdminUserId,
    hasAssigneeName: request.assigneeName.trim().length > 0,
    nextFollowUpAt: request.nextFollowUpAt,
    version: request.version,
    hasInternalNote: request.internalNote.trim().length > 0,
    internalNoteLength: request.internalNote.length
  };
}

function followUpSnapshot(followUp: CareFollowUp) {
  return {
    id: followUp.id,
    careRequestId: followUp.careRequestId,
    status: followUp.status,
    authorAdminUserId: followUp.authorAdminUserId,
    hasNote: followUp.note.trim().length > 0
  };
}
