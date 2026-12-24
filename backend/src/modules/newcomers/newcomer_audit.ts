import type { NewcomerProfile } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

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

/** A newcomer profile for an audit row: no names, contact details or text. */
export function newcomerAuditSnapshot(newcomer: NewcomerProfile) {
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
