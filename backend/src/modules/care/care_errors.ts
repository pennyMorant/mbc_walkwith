import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";
import type { CareRequestAdmin } from "@mbc/api-contracts";

export function careRequestNotFound(careRequestId: string) {
  return appError({
    code: "care_request_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Care request not found.",
    recoverable: true,
    retryable: false,
    evidence: { careRequestId },
    nextAction: "refresh"
  });
}

export function carePrivacyDenied(careRequestId: string) {
  return appError({
    code: "care_privacy_denied",
    category: "permission_denied",
    sourceLayer: "domain",
    statusCode: 403,
    message: "You cannot view this care request.",
    recoverable: true,
    retryable: false,
    evidence: { careRequestId },
    nextAction: "request_permission"
  });
}

export function careAssigneeInvalid(assigneeAdminUserId: string) {
  return appError({
    code: "care_assignee_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 400,
    message: "Care assignee must be an active administrator with care access.",
    recoverable: true,
    retryable: false,
    evidence: { assigneeAdminUserId },
    nextAction: "select_valid_assignee"
  });
}

export function careRequestStateConflict(request: CareRequestAdmin) {
  return appError({
    code: "care_request_state_conflict",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Care request changed while it was being updated.",
    recoverable: true,
    retryable: false,
    evidence: {
      careRequestId: request.id,
      status: request.status,
      privacyLevel: request.privacyLevel,
      version: request.version,
      updatedAt: request.updatedAt
    },
    nextAction: "refresh"
  });
}

/**
 * An admin's follow-up sent with the clientRequestId of an earlier one on
 * the same care request that asked for another follow-up. That request
 * added followUpId, which this one does not change.
 */
export function careFollowUpRequestConflict(
  careRequestId: string,
  followUpId: string
) {
  return clientRequestConflict(
    "This follow-up form was already submitted with other details, and that follow-up was added. Refresh the follow-ups to see it before adding another.",
    { careRequestId, followUpId }
  );
}

/**
 * A care request sent with the clientRequestId of the member's earlier
 * submission that asked for other details. That submission made
 * careRequestId, the member's own request, which this one does not change;
 * a new submission gets a new id.
 */
export function careRequestSubmissionConflict(careRequestId: string) {
  return clientRequestConflict(
    "This care request form was already sent with other details, and that request was received. Open the form again to send another.",
    { careRequestId }
  );
}
