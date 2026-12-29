import type { DirectoryImportResult } from "@mbc/api-contracts";

import { appError } from "../../shared/http/app-error.js";
import type { RateLimitDecision } from "../../shared/http/rate-limiter.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function directoryStateChanged(householdId: string) {
  return appError({
    code: "directory_state_changed",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "The household changed after this editor loaded it.",
    recoverable: true,
    retryable: false,
    evidence: { householdId },
    nextAction: "refresh"
  });
}

export function directoryEntryNotFound() {
  return appError({
    code: "directory_entry_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "The directory has no such entry.",
    recoverable: true,
    retryable: false,
    nextAction: "refresh"
  });
}

export function directoryAccountTaken() {
  return appError({
    code: "directory_account_taken",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "This account is already linked to another person.",
    recoverable: true,
    retryable: false,
    nextAction: "review_request"
  });
}

export function directoryPhotoInvalid() {
  return appError({
    code: "directory_photo_invalid",
    category: "validation_error",
    sourceLayer: "surface",
    statusCode: 400,
    message: "The photo must be a JPEG, PNG or WebP image.",
    recoverable: true,
    retryable: false,
    nextAction: "review_request"
  });
}

export function directoryImportInvalid(problemCount: number) {
  return appError({
    code: "directory_import_invalid",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: "The list still has lines to correct.",
    recoverable: true,
    retryable: false,
    evidence: { problemCount },
    nextAction: "review_request"
  });
}

/** The same submission with another choice of households: the first counts. */
export function directoryImportRepeated(earlier: DirectoryImportResult) {
  return clientRequestConflict(
    "This list was already added with other households chosen.",
    earlier
  );
}

export function directoryViewLimitExceeded(decision: RateLimitDecision) {
  return appError({
    code: "directory_view_limit_exceeded",
    category: "rate_limited",
    sourceLayer: "feature",
    statusCode: 429,
    message: "Too many households were opened. Please try again later.",
    recoverable: true,
    retryable: true,
    evidence: { ...decision },
    nextAction: "retry_later"
  });
}
