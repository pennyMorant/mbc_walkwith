import { appError } from "../../shared/http/app-error.js";

export function eventRecapNotAnEvent(lifePostId: string) {
  return appError({
    code: "event_recap_not_an_event",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Only an event has a recap.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "refresh"
  });
}

export function eventRecapStateChanged(lifePostId: string) {
  return appError({
    code: "event_recap_state_changed",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "The event recap changed after this editor loaded it.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "refresh"
  });
}

export function eventRecapPublishPermissionDenied(lifePostId: string) {
  return appError({
    code: "event_recap_publish_permission_denied",
    category: "permission_denied",
    sourceLayer: "feature",
    statusCode: 403,
    message: "Publishing permission is required to change a published event recap.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "request_permission"
  });
}

export function eventRecapTextMissing(lifePostId: string) {
  return appError({
    code: "event_recap_text_missing",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "A published event recap needs its text.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "review_request"
  });
}

export function eventRecapPhotoConsentRequired(lifePostId: string) {
  return appError({
    code: "event_recap_photo_consent_required",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Confirm that the people in the photos agreed to be shown.",
    recoverable: true,
    retryable: false,
    evidence: { lifePostId },
    nextAction: "review_request"
  });
}
