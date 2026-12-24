import type {
  ClientRequest,
  ClientRequestResult
} from "./client_request.js";

type EarlierClientRequest<T> = Extract<
  ClientRequestResult<T>,
  { status: "earlier" }
>;

/** The record a client request created, and the hash of that request. */
export type StoredClientRequest = {
  recordId: string;
  requestHash: string;
};

/**
 * An in-memory repository's stand-in for a table's unique index on
 * (scope, client request id): scope is what the id is unique within, such
 * as the care request a follow-up belongs to, or "" when it is unique in
 * the whole table.
 */
export class InMemoryClientRequests {
  private entries = new Map<string, StoredClientRequest>();

  /**
   * The record a request with the id created, found in records (where the
   * repository keeps that kind of record), with that request's hash; null
   * when no request with the id did, or the record is gone.
   */
  earlier<T>(
    scope: string,
    clientRequestId: string,
    records: ReadonlyMap<string, T>
  ): EarlierClientRequest<T> | null {
    const entry = this.entries.get(entryKey(scope, clientRequestId));
    const value = entry ? records.get(entry.recordId) : undefined;
    return entry && value !== undefined
      ? { status: "earlier", value, requestHash: entry.requestHash }
      : null;
  }

  remember(scope: string, request: ClientRequest, recordId: string) {
    this.entries.set(entryKey(scope, request.id), {
      recordId,
      requestHash: request.requestHash
    });
  }

  /** Returns what puts every entry back as it is now. */
  snapshot(): () => void {
    const entries = new Map(this.entries);
    return () => {
      this.entries = entries;
    };
  }
}

function entryKey(scope: string, clientRequestId: string) {
  return JSON.stringify([scope, clientRequestId]);
}
