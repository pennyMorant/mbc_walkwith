import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function memberNotFound(memberId: string) {
  return appError({
    code: "member_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Member not found.",
    recoverable: true,
    retryable: false,
    evidence: { memberId },
    nextAction: "refresh"
  });
}

/**
 * An admin's member create sent with the clientRequestId of an earlier
 * create that asked for another member. That create added memberId, which
 * this one does not change.
 */
export function memberCreateRequestConflict(memberId: string) {
  return clientRequestConflict(
    "This member form was already submitted with other details, and that member was added. Refresh the members to see it before adding another.",
    { memberId }
  );
}
