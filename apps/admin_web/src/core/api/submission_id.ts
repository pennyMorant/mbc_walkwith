import { isApiRequestError } from "./api_errors";

/**
 * Gives a create form a new `clientRequestId` when the backend refused the
 * one it sent because that id already created a record with other details:
 * sent again it would only be refused again. Everything typed stays, so the
 * next press submits it as a new record. Every other failure keeps the id,
 * because the request may still have created the record. `sentId` is the id
 * the failed request carried; a form reset since then has its own.
 *
 * Returns whether the failure was that refusal.
 */
export function renewRefusedSubmission(
  form: { clientRequestId: string },
  sentId: string,
  error: unknown
): boolean {
  if (!isApiRequestError(error) || !error.isSubmissionConflict) {
    return false;
  }
  renewUsedSubmission(form, sentId);
  return true;
}

/**
 * Gives a create form that stays open after its create a new
 * `clientRequestId`: `sentId` made its record, so what the form holds now is
 * the next one. A form reset since then has its own.
 */
export function renewUsedSubmission(
  form: { clientRequestId: string },
  sentId: string
) {
  if (form.clientRequestId === sentId) {
    form.clientRequestId = crypto.randomUUID();
  }
}
