import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function newcomerNotFound(newcomerId: string) {
  return appError({
    code: "newcomer_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Newcomer profile not found.",
    recoverable: true,
    retryable: false,
    evidence: { newcomerId },
    nextAction: "refresh"
  });
}

export function newcomerExternalIdentityConflict() {
  return appError({
    code: "newcomer_external_identity_conflict",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: "Newcomer external identity does not match this installation.",
    recoverable: true,
    retryable: false,
    nextAction: "retry"
  });
}

export function newcomerSubmissionConflict() {
  return clientRequestConflict(
    "This welcome form was already sent with other details, and that form was received. Open the form again to send another.",
    {}
  );
}

/**
 * A new follow-up sent with the clientRequestId of an earlier one on the same
 * newcomer that asked for other details. That request added followUpId, which
 * this one does not change.
 */
export function newcomerFollowUpRequestConflict(
  newcomerId: string,
  followUpId: string
) {
  return clientRequestConflict(
    "This follow-up form was already submitted with other details, and that follow-up was added. Refresh the newcomer to see it before adding another.",
    { newcomerId, followUpId }
  );
}

export function newcomerAssigneeInvalid(assigneeAdminUserId: string) {
  return appError({
    code: "newcomer_assignee_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 400,
    message: "Newcomer assignee must be an existing administrator.",
    recoverable: true,
    retryable: false,
    evidence: { assigneeAdminUserId },
    nextAction: "select_valid_assignee"
  });
}
