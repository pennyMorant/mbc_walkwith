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

export function newcomerTransitionInvalid(newcomerId: string) {
  return appError({
    code: "newcomer_transition_invalid",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Newcomer status transition is invalid.",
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

export function newcomerFollowUpInvalid(
  newcomerId: string,
  reason: string
) {
  return appError({
    code: "newcomer_followup_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 400,
    message: "Newcomer follow-up lifecycle is invalid.",
    recoverable: true,
    retryable: false,
    evidence: { newcomerId, reason },
    nextAction: "retry"
  });
}

/**
 * A newcomer form sent with the clientRequestId of an earlier submission
 * that asked for other details (or came from another installation). That
 * submission made a profile, which this one does not change; a new
 * submission gets a new id. Nothing names the earlier profile: it may not
 * be this guest's.
 */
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
