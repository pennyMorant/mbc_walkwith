import type { ClientRequest } from "./client_request.js";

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

  find(scope: string, clientRequestId: string): StoredClientRequest | null {
    return this.entries.get(entryKey(scope, clientRequestId)) ?? null;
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
