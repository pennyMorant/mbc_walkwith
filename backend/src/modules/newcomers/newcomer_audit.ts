import type { NewcomerProfile } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type {
  NewcomerFollowUpAttempt,
  NewcomerUpdateAttempt
} from "./newcomer.repository.js";

/**
 * A guest's newcomer form, audited in the transaction that creates the
 * profile: a failed audit leaves no profile, and the retry audits once.
 */
export function newcomerSubmitAudit(newcomer: NewcomerProfile): AuditLogInput {
  return {
    actorUserId: null,
    action: "newcomer.submit",
    resourceType: "newcomer",
    resourceId: newcomer.id,
    afterJson: newcomerAuditSnapshot(newcomer)
  };
}

/**
 * An admin's profile update: the profile as the update's transaction found
 * it and as it left it.
 */
export function newcomerUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: NewcomerUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "newcomer.update",
    resourceType: "newcomer",
    resourceId: after.id,
    beforeJson: newcomerAuditSnapshot(before),
    afterJson: newcomerAuditSnapshot(after)
  };
}

/**
 * An admin's follow-up (whether it has a note, never the note), and the
 * newcomer's status change when the follow-up moved it. Both are written in
 * the follow-up's transaction, all or none.
 */
export function newcomerFollowUpAudits(
  actorAdminUserId: string | null,
  { followUp, before, after }: NewcomerFollowUpAttempt
): AuditLogInput[] {
  const rows: AuditLogInput[] = [
    {
      actorUserId: actorAdminUserId,
      action: "newcomer.follow_up.create",
      resourceType: "newcomer_follow_up",
      resourceId: followUp.id,
      afterJson: {
        id: followUp.id,
        newcomerId: followUp.newcomerId,
        status: followUp.status,
        hasNote: followUp.note.trim().length > 0
      }
    }
  ];
  if (before.status !== after.status) {
    rows.push(newcomerUpdateAudit(actorAdminUserId, { before, after }));
  }
  return rows;
}

/** A newcomer profile for an audit row: no names, contact details or text. */
function newcomerAuditSnapshot(newcomer: NewcomerProfile) {
  return {
    id: newcomer.id,
    status: newcomer.status,
    source: newcomer.source,
    assigneeAdminUserId: newcomer.assigneeAdminUserId,
    conversionStatus: newcomer.conversionStatus,
    hasExternalUserId: Boolean(newcomer.externalUserId),
    hasLinkedMemberUserId: Boolean(newcomer.linkedMemberUserId),
    hasEmail: Boolean(newcomer.email),
    hasPhone: Boolean(newcomer.phone),
    hasInterest: newcomer.interest.trim().length > 0
  };
}
