import { genericApiErrorCodes } from "@mbc/api-contracts";

import type { ApiErrorMessageKey } from "../i18n/api_error_messages";

export type StructuredApiErrorBody = {
  code?: string;
  category?: string;
  sourceLayer?: string;
  message?: string;
  recoverable?: boolean;
  retryable?: boolean;
  evidence?: Record<string, unknown>;
  nextAction?: string;
  details?: Record<string, unknown>;
};

/**
 * Where a failure came from:
 * - `backend`: the backend's error envelope (`{ error: { code, ... } }`).
 * - `unexpected_response`: an answer without it, such as a proxy's HTML
 *   502/504 page, an empty 500, or a success that is not a JSON envelope.
 * - `network`: no answer at all (`fetch` rejected: offline, DNS, CORS,
 *   aborted or timed out); `statusCode` is 0.
 */
export type ApiRequestErrorKind = "backend" | "unexpected_response" | "network";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly requestId?: string,
    readonly apiError: StructuredApiErrorBody = {},
    readonly kind: ApiRequestErrorKind = "backend"
  ) {
    super(message);
    this.name = "ApiRequestError";
  }

  /** A request that got no answer. */
  static network(cause: unknown) {
    const error = new ApiRequestError(
      "Network request failed.",
      0,
      undefined,
      {},
      "network"
    );
    error.cause = cause;
    return error;
  }

  /** An answer without the backend's error envelope. */
  static unexpectedResponse(statusCode: number) {
    return new ApiRequestError(
      `HTTP ${statusCode} answer without the API error envelope.`,
      statusCode,
      undefined,
      {},
      "unexpected_response"
    );
  }

  get code() {
    return this.apiError.code;
  }

  get category() {
    return this.apiError.category;
  }

  get nextAction() {
    return this.apiError.nextAction;
  }

  get isNetworkFailure() {
    return this.kind === "network";
  }

  /**
   * The backend's own message, when it wrote one for this failure: not for
   * a 5xx (always the masked `Internal server error.`) or the shared HTTP
   * layer's generic codes (`genericApiErrorCodes`), whose text is for
   * developers, a code with its own localized copy (`localizedCodes`), or a
   * submission conflict, whose text does not know that the form can be
   * submitted again.
   */
  get backendMessage(): string | null {
    if (this.kind !== "backend" || this.statusCode >= 500) {
      return null;
    }
    if (
      this.isSubmissionConflict ||
      (this.code && localizedCodes.has(this.code)) ||
      (this.code && genericCodes.has(this.code))
    ) {
      return null;
    }
    const message = this.apiError.message?.trim();
    return message ? message : null;
  }

  get isNotFound() {
    return this.category === "not_found" || this.statusCode === 404;
  }

  get isAuthenticationRequired() {
    return (
      this.category === "authentication_required" || this.statusCode === 401
    );
  }

  get isPermissionDenied() {
    return this.category === "permission_denied" || this.statusCode === 403;
  }

  get isValidationFailure() {
    return this.category === "validation_error" || this.statusCode === 400;
  }

  get isStateConflict() {
    return this.category === "state_conflict" || this.statusCode === 409;
  }

  /**
   * The form's `clientRequestId` already created a record with other details
   * (`renewRefusedSubmission` in `submission_id.ts`).
   */
  get isSubmissionConflict() {
    return this.code === "idempotency_conflict";
  }

  get isRateLimited() {
    return this.category === "rate_limited" || this.statusCode === 429;
  }

  get isConfigurationMissing() {
    return this.category === "configuration_missing";
  }

  get isCapabilityFailure() {
    return (
      this.apiError.sourceLayer === "capability" ||
      this.category === "external_dependency_failed"
    );
  }

  hasCode(codes: string | readonly string[] | ReadonlySet<string>) {
    if (!this.code) {
      return false;
    }
    if (typeof codes === "string") {
      return this.code === codes;
    }
    return Array.from(codes).includes(this.code);
  }
}

const genericCodes: ReadonlySet<string> = new Set(
  Object.values(genericApiErrorCodes)
);

/** Backend refusals the admin Web explains in the reader's language. */
const localizedCodes: ReadonlyMap<string, ApiErrorMessageKey> = new Map([
  ["admin_user_email_conflict", "apiError.adminEmailTaken"],
  ["admin_credentials_invalid", "apiError.adminCredentialsInvalid"],
  ["admin_registration_closed", "apiError.adminRegistrationClosed"],
  ["admin_registration_full", "apiError.adminRegistrationFull"],
  ["admin_user_not_pending", "apiError.adminUserNotPending"],
  ["android_app_name_invalid", "apiError.androidAppNameInvalid"],
  ["android_app_not_newer", "apiError.androidAppNotNewer"],
  ["android_app_file_invalid", "apiError.androidAppFileInvalid"],
  ["android_app_not_stored", "apiError.androidAppNotStored"],
  ["android_app_storage_missing", "apiError.androidAppStorageMissing"],
  ["admin_last_active_owner", "apiError.lastActiveOwner"],
  ["admin_refresh_token_superseded", "apiError.sessionRefreshing"],
  ["bible_knowledge_already_exists", "apiError.bibleKnowledgeExists"],
  ["content_localization_source_changed", "apiError.conflict"],
  [
    "content_localization_translation_changed",
    "apiError.translationSavedMeanwhile"
  ],
  ["directory_state_changed", "apiError.conflict"],
  ["directory_account_taken", "apiError.directoryAccountTaken"],
  ["directory_photo_invalid", "apiError.directoryPhotoInvalid"],
  ["directory_import_invalid", "apiError.directoryImportInvalid"],
  ["event_recap_publish_permission_denied", "apiError.permissionDenied"],
  ["event_recap_state_changed", "apiError.conflict"],
  ["giving_review_outdated", "apiError.givingReviewOutdated"],
  ["member_not_pending", "apiError.memberNotPending"],
  ["media_asset_state_changed", "apiError.imageChanged"],
  ["sermon_audio_cleanup_not_ready", "apiError.audioCleanupNotReady"],
  ["worship_service_not_scheduled", "apiError.conflict"],
  ["worship_state_changed", "apiError.conflict"],
  ["worship_video_already_used", "apiError.worshipVideoUsed"]
]);

export function isApiRequestError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

export type ApiErrorTranslate = (key: string) => string;

/**
 * The i18n key (`src/core/i18n/api_error_messages.ts`) for a failure the
 * backend did not explain, chosen from its kind, category and status, or
 * null when only the caller's fallback fits.
 */
export function apiErrorMessageKey(
  error: ApiRequestError
): ApiErrorMessageKey | null {
  if (error.isNetworkFailure) {
    return "apiError.network";
  }
  if (error.isSubmissionConflict) {
    return "apiError.alreadySubmitted";
  }
  const localizedKey = error.code ? localizedCodes.get(error.code) : undefined;
  if (localizedKey) {
    return localizedKey;
  }
  const { category, statusCode } = error;
  if (category === "authentication_required" || statusCode === 401) {
    return "apiError.sessionExpired";
  }
  if (category === "permission_denied" || statusCode === 403) {
    return "apiError.permissionDenied";
  }
  if (category === "rate_limited" || statusCode === 429) {
    return "apiError.rateLimited";
  }
  if (statusCode === 413) {
    return "apiError.tooLarge";
  }
  if (category === "not_found" || statusCode === 404) {
    return "apiError.notFound";
  }
  if (category === "state_conflict" || statusCode === 409) {
    return "apiError.conflict";
  }
  if (category === "validation_error" || statusCode === 400) {
    return "apiError.invalidRequest";
  }
  if (category === "configuration_missing") {
    return "apiError.configurationMissing";
  }
  if (statusCode >= 500 || category === "external_dependency_failed") {
    return "apiError.serverUnavailable";
  }
  if (statusCode >= 200 && statusCode < 300) {
    return "apiError.unexpectedResponse";
  }
  return null;
}

/**
 * The text a page shows for a failed request: the backend's message when it
 * wrote one ([ApiRequestError.backendMessage]), otherwise localized copy
 * chosen from the failure ([apiErrorMessageKey]), otherwise `fallback`.
 * A response that fails its contract schema (a `ZodError` from the API
 * helpers) is an unexpected response, not text to show. Errors the admin
 * Web throws itself keep their (already localized) text.
 */
export function formatApiErrorMessage(
  error: unknown,
  t: ApiErrorTranslate,
  fallback = t("common.error")
) {
  if (error == null) {
    return "";
  }
  if (isApiRequestError(error)) {
    const key = apiErrorMessageKey(error);
    return error.backendMessage ?? (key ? t(key) : fallback);
  }
  if (error instanceof Error && error.name === "ZodError") {
    return t("apiError.unexpectedResponse");
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
