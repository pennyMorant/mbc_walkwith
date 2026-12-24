import type { EventRegistration } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

export type MemberRegistrationAuditAction =
  | "life_post.registration.member_register"
  | "life_post.registration.member_update"
  | "life_post.registration.member_cancel"
  | "life_post.registration.member_check_in"
  | "life_post.registration.qr_check_in";

/**
 * The audit row for a member intent that changed their registration. The
 * services write it inside the registration lock, so it commits with the
 * change; a repeated intent that changes nothing writes none.
 */
export function memberRegistrationAudit(
  action: MemberRegistrationAuditAction,
  memberId: string,
  registration: EventRegistration
): AuditLogInput {
  return {
    actorUserId: memberId,
    action,
    resourceType: "event_registration",
    resourceId: registration.id,
    afterJson: registrationAuditSnapshot(registration)
  };
}

// Only the facts the audit needs: whether there is an email or a note, never
// their text.
function registrationAuditSnapshot(registration: EventRegistration) {
  return {
    id: registration.id,
    lifePostId: registration.lifePostId,
    userId: registration.userId,
    status: registration.status,
    partySize: registration.partySize,
    checkedInAt: registration.checkedInAt,
    checkInMethod: registration.checkInMethod,
    hasAttendeeEmail: Boolean(registration.attendeeEmail),
    hasNote: registration.note.trim().length > 0
  };
}
