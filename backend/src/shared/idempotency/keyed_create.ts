import { clientRequest, type ClientRequest } from "./client_request.js";

/** What a create stores, with the client request that asked for it. */
export type KeyedCreate<Details> = Details & { clientRequest: ClientRequest };

/**
 * The details of a create, normalized the way it stores them, with its
 * client request: the submission's id and the hash of those details.
 */
export function keyedCreate<Details extends object>(
  clientRequestId: string,
  details: Details
): KeyedCreate<Details> {
  return { ...details, clientRequest: clientRequest(clientRequestId, details) };
}

/** An instant as one string, however the request wrote it. */
export function canonicalTime(value: string): string;
export function canonicalTime(value: string | null | undefined): string | null;
export function canonicalTime(value: string | null | undefined) {
  return value ? new Date(value).toISOString() : null;
}
