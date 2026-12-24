import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function eventNotFound(lifePostId: string) {
  return appError({
    code: "event_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Event not found.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "refresh"
  });
}

export function eventNotOpen(message: string, lifePostId: string) {
  return appError({
    code: "event_not_open",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message,
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "refresh"
  });
}

/**
 * A party size over the event's maximum, which an admin typed: the request is
 * reviewed. A member's party is refused with
 * {@link eventPartySizeInvalidForMember} instead.
 */
export function eventPartySizeInvalid(
  lifePostId: string,
  maxPartySize: number
) {
  return partySizeInvalid(lifePostId, maxPartySize, "review_request");
}

/**
 * A member's party over the event's maximum. The App offers only the sizes
 * the post it shows allows, so the post is out of date (an admin lowered the
 * maximum since it loaded): the member reloads it and sees the new maximum.
 */
export function eventPartySizeInvalidForMember(
  lifePostId: string,
  maxPartySize: number
) {
  return partySizeInvalid(lifePostId, maxPartySize, "refresh");
}

function partySizeInvalid(
  lifePostId: string,
  maxPartySize: number,
  nextAction: "refresh" | "review_request"
) {
  return appError({
    code: "event_party_size_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 400,
    message: "Party size exceeds the event limit.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, maxPartySize },
    nextAction
  });
}

export function eventCapacityFull(
  lifePostId: string,
  evidence: {
    capacity: number;
    registeredCount: number;
    requestedPartySize: number;
  }
) {
  return appError({
    code: "event_capacity_full",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Event registration is full.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, ...evidence },
    nextAction: "refresh"
  });
}

export function registrationNotFound(
  lifePostId: string,
  registrationId?: string
) {
  return appError({
    code: "registration_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Event registration not found.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, registrationId },
    nextAction: "refresh"
  });
}

/**
 * A member registering again with a different party size or note: the
 * existing registration is not changed by a register intent, only by the
 * member update action.
 */
export function registrationAlreadyExists(
  lifePostId: string,
  registrationId: string
) {
  return appError({
    code: "registration_already_exists",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message:
      "You are already registered for this event. Change the registration to update the party size or note.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, registrationId },
    nextAction: "refresh"
  });
}

/**
 * An admin making a cancelled or absent registration active again when its
 * member has registered again since: a member has one active registration per
 * event. [registrationId] is that active one.
 */
export function memberRegistrationAlreadyActive(
  lifePostId: string,
  registrationId: string
) {
  return appError({
    code: "registration_already_exists",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "This member already has another active registration for this event.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, registrationId },
    nextAction: "refresh"
  });
}

/**
 * An admin's offline registration sent with the clientRequestId of an earlier
 * request that asked for other details. That request created a registration,
 * which this one does not change: the admin reloads the list to see it, and a
 * new submission gets a new id.
 */
export function adminRegistrationRequestConflict(
  lifePostId: string,
  registrationId: string
) {
  return clientRequestConflict(
    "This registration form was already submitted with other details, and that registration was added. Refresh the registrations to see it before adding another.",
    { lifePostId, registrationId }
  );
}

export function checkInNotAllowed(
  lifePostId: string,
  registrationId: string
) {
  return appError({
    code: "check_in_not_allowed",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Checked-in registrations cannot be edited by members.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, registrationId },
    nextAction: "refresh"
  });
}

export function checkInOutsideWindow(
  lifePostId: string,
  registrationId: string,
  reason: "before_window" | "after_window"
) {
  return appError({
    code: "check_in_not_allowed",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Event check-in is not open at this time.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId, registrationId, reason },
    nextAction: "refresh"
  });
}

export function eventCheckInCodeInvalid() {
  return appError({
    code: "event_check_in_code_invalid",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: "Event check-in QR code is invalid.",
    recoverable: true,
    retryable: false,
    nextAction: "scan_again"
  });
}

export function eventCheckInCodeExpired(lifePostId: string) {
  return appError({
    code: "event_check_in_code_expired",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Event check-in QR code has expired.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "ask_leader"
  });
}

export function eventCheckInCodeDisabled(lifePostId: string) {
  return appError({
    code: "event_check_in_code_disabled",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Event check-in QR code has been disabled.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "ask_leader"
  });
}
