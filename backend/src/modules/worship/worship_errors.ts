import { appError } from "../../shared/http/app-error.js";

export function worshipStateChanged(record: string) {
  return appError({
    code: "worship_state_changed",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "The weekly service changed after this editor loaded it.",
    recoverable: true,
    retryable: false,
    evidence: { record },
    nextAction: "refresh"
  });
}

export function worshipServiceNotScheduled(date: string) {
  return appError({
    code: "worship_service_not_scheduled",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "No service that can be edited is on this day.",
    recoverable: true,
    retryable: false,
    evidence: { date },
    nextAction: "refresh"
  });
}

export function worshipVideoAlreadyUsed(date: string) {
  return appError({
    code: "worship_video_already_used",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: `This video is already the one of the service on ${date}.`,
    recoverable: true,
    retryable: false,
    evidence: { date },
    nextAction: "review_request"
  });
}
