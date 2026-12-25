import type { EventCheckInCode, EventRegistration } from "@mbc/api-contracts";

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

/**
 * The audit row for an offline registration an admin created. The service
 * writes it inside the registration lock, so it commits with the
 * registration. It names the attendee by the registration's id only.
 */
export function adminRegistrationCreateAudit(
  adminUserId: string | null,
  registration: EventRegistration
): AuditLogInput {
  return {
    actorUserId: adminUserId,
    action: "life_post.registration.create",
    resourceType: "event_registration",
    resourceId: registration.id,
    afterJson: {
      lifePostId: registration.lifePostId,
      partySize: registration.partySize
    }
  };
}

/**
 * The audit row for an admin's change to a registration (status, party size,
 * note, manual check-in), written inside the registration lock with it.
 */
export function adminRegistrationUpdateAudit(
  adminUserId: string | null,
  registration: EventRegistration
): AuditLogInput {
  return {
    actorUserId: adminUserId,
    action: "life_post.registration.update",
    resourceType: "event_registration",
    resourceId: registration.id,
    afterJson: {
      lifePostId: registration.lifePostId,
      status: registration.status,
      partySize: registration.partySize,
      checkedInAt: registration.checkedInAt,
      checkInMethod: registration.checkInMethod
    }
  };
}

/**
 * The audit row for an admin asking for the event's check-in code: the
 * active one, a new one when there is none, or a rotated one. Written inside
 * the registration lock, so a rotation commits with its audit.
 */
export function checkInCodeAudit(
  adminUserId: string | null,
  code: EventCheckInCode,
  rotated: boolean
): AuditLogInput {
  return {
    actorUserId: adminUserId,
    action: "life_post.check_in_code.create_or_rotate",
    resourceType: "life_post",
    resourceId: code.lifePostId,
    afterJson: {
      codeId: code.id,
      expiresAt: code.expiresAt,
      rotated
    }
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
