import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function prayerRequestNotFound(requestId: string) {
  return appError({
    code: "prayer_request_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Prayer request not found.",
    recoverable: true,
    retryable: false,
    evidence: { requestId },
    nextAction: "refresh"
  });
}

/**
 * A prayer request sent with the clientRequestId of an earlier submission
 * from the same submitter that asked for other details. That submission
 * made a request, which this one does not change; a new submission gets a
 * new id. Nothing names the earlier request: for a guest it may not be
 * theirs.
 */
export function prayerRequestSubmissionConflict() {
  return clientRequestConflict(
    "This prayer request form was already sent with other details, and that request was received. Open the form again to send another.",
    {}
  );
}
