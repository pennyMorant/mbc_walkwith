import type {
  ClientRequest,
  ClientRequestResult,
  EarlierClientRequest
} from "./client_request.js";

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

  /**
   * The record a request with the id created before, or the one create makes
   * now under recordId. The id is taken before create first waits, so two
   * copies of a request sent at once make one record, and given back when
   * create fails.
   */
  async createOnce<T>(
    scope: string,
    request: ClientRequest,
    records: ReadonlyMap<string, T>,
    recordId: string,
    create: () => Promise<T>
  ): Promise<ClientRequestResult<T>> {
    const earlier = this.earlier(scope, request.id, records);
    if (earlier) {
      return earlier;
    }
    this.remember(scope, request, recordId);
    try {
      return { status: "created", value: await create() };
    } catch (error) {
      this.entries.delete(entryKey(scope, request.id));
      throw error;
    }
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
