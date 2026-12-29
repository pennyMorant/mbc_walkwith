import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function sermonDiscussionGuideNotFound(guideId: string) {
  return appError({
    code: "sermon_discussion_guide_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Sermon discussion guide not found.",
    recoverable: true,
    retryable: false,
    evidence: { guideId },
    nextAction: "refresh"
  });
}

/**
 * A create sent with the clientRequestId of an earlier one that asked for
 * another guide. That one created a guide, which this one does not change.
 */
/**
 * A response sent with the clientRequestId of the same person's earlier
 * submission of another response. That one was saved, and this one does not
 * change it. Nothing names it: a guest's sender may not be who made it.
 */
export function sermonDiscussionResponseSubmissionConflict() {
  return clientRequestConflict(
    "This response was already sent with other details, and that response was saved. Open the form again to send another.",
    {}
  );
}

export function sermonDiscussionGuideStateChanged(guideId: string) {
  return appError({
    code: "sermon_discussion_guide_state_changed",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Discussion guide changed before this update could be saved.",
    recoverable: true,
    retryable: false,
    evidence: { guideId },
    nextAction: "refresh"
  });
}

export function sermonDiscussionSermonNotFound(sermonId: string) {
  return appError({
    code: "sermon_discussion_sermon_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Sermon for discussion guide not found.",
    recoverable: true,
    retryable: false,
    evidence: { sermonId },
    nextAction: "refresh"
  });
}

export function sermonDiscussionResponseInvalid(
  guideId: string,
  questionId: string
) {
  return appError({
    code: "sermon_discussion_response_invalid",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Sermon discussion response does not match the guide.",
    recoverable: true,
    retryable: false,
    evidence: { guideId, questionId },
    nextAction: "review_request"
  });
}

export function sermonDiscussionVisibilityDenied(
  guideId: string,
  status: string
) {
  return appError({
    code: "sermon_discussion_visibility_denied",
    category: "permission_denied",
    sourceLayer: "feature",
    statusCode: 403,
    message: "Sermon discussion response visibility is not allowed.",
    recoverable: true,
    retryable: false,
    evidence: { guideId, status },
    nextAction: "choose_private_visibility"
  });
}

export function sermonDiscussionUserRequired() {
  return appError({
    code: "sermon_discussion_user_required",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: "A member session or external user id is required.",
    recoverable: true,
    retryable: false,
    evidence: {},
    nextAction: "provide_external_user_id"
  });
}
