import { createHash } from "node:crypto";

import { appError } from "../http/app-error.js";

/**
 * An admin create's `clientRequestId`, naming one form submission, with the
 * hash of what that submission asks for. A request with an id already used
 * is a retry of that submission only when it asks for the same thing. The
 * hash, not the created record, records what was asked: an admin may have
 * changed the record since.
 */
export type ClientRequest = {
  id: string;
  requestHash: string;
};

/**
 * What a create keyed by a client request did: it created the record, or it
 * found the record an earlier request with the same id created (as that
 * record is now) and wrote nothing.
 */
export type ClientRequestResult<T> =
  | { status: "created"; value: T }
  | { status: "earlier"; value: T; requestHash: string };

/** The record an earlier request with the same id created. */
export type EarlierClientRequest<T> = Extract<
  ClientRequestResult<T>,
  { status: "earlier" }
>;

/**
 * The client request for a create. requested is what the request asks for,
 * normalized the way the create stores it (trimmed, absent optional values
 * as null), so a retry hashes the same.
 */
export function clientRequest(
  clientRequestId: string,
  requested: unknown
): ClientRequest {
  return {
    id: clientRequestId.toLowerCase(),
    requestHash: createHash("sha256")
      .update(canonicalJson(requested))
      .digest("hex")
  };
}

/**
 * The record a keyed create answers with: the one it created, or the one an
 * earlier request with the same id and the same request created. The same id
 * with another request is refused with the error conflict builds from the
 * earlier record.
 */
export function settleClientRequest<T>(
  result: ClientRequestResult<T>,
  request: ClientRequest,
  conflict: (earlier: T) => Error
): T {
  if (
    result.status === "earlier" &&
    result.requestHash !== request.requestHash
  ) {
    throw conflict(result.value);
  }
  return result.value;
}

/**
 * Runs a create's check of other records (a referenced image, a sermon) and
 * holds its refusal instead of throwing it. The create's transaction throws
 * it by calling the returned function once it has found no record an earlier
 * request with the same id created: a retry gets that record even when what
 * it refers to has changed since. The check reads on its own connection, so
 * it runs before the transaction takes one.
 */
export async function heldRefusal(
  check: () => Promise<void>
): Promise<() => void> {
  try {
    await check();
    return () => undefined;
  } catch (error) {
    return () => {
      throw error;
    };
  }
}

/**
 * The refusal of a create sent with the clientRequestId of an earlier
 * request that asked for something else. That request created a record,
 * which this one does not change: the admin refreshes to see it, and a new
 * submission gets a new id.
 */
export function clientRequestConflict(
  message: string,
  evidence: Record<string, unknown>
) {
  return appError({
    code: "idempotency_conflict",
    category: "state_conflict",
    sourceLayer: "domain",
    statusCode: 409,
    message,
    recoverable: true,
    retryable: false,
    evidence,
    nextAction: "refresh"
  });
}

/** JSON with object keys sorted, so equal values serialize the same. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
            a < b ? -1 : a > b ? 1 : 0
          )
        )
      : item
  );
}
