import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function statementNoConfirmedGiftsError(
  year: number,
  evidence: {
    userId: string | null;
    donorEmail: string | null;
    donorName: string;
  }
) {
  return appError({
    code: "statement_no_confirmed_gifts",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "No confirmed giving transactions exist for this statement.",
    recoverable: true,
    retryable: false,
    evidence: {
      year,
      ...evidence
    },
    nextAction: "select_year_with_confirmed_gifts"
  });
}

/**
 * An admin's statement generate sent with the clientRequestId of an earlier
 * one that asked for another year or donor. That request generated
 * statementId, which this one does not change.
 */
export function statementGenerateRequestConflict(statementId: string) {
  return clientRequestConflict(
    "This statement form was already submitted for another year or donor, and that statement was generated. Refresh the statements to see it before generating another.",
    { statementId }
  );
}
