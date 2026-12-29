import type { ApiEnvelope } from "@mbc/api-contracts";

import { ApiRequestError, type StructuredApiErrorBody } from "./api_errors";

/**
 * Turns every way a request can fail into an `ApiRequestError`, so pages
 * never see a raw `TypeError` (no answer) or `SyntaxError` (an HTML or empty
 * body) and can choose their copy from the status and category.
 */

/** `fetch`, with a request that got no answer as a `network` failure. */
export async function fetchApi(url: string, init: RequestInit) {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw ApiRequestError.network(error);
  }
}

/**
 * The response's success envelope. A failure status throws the backend's
 * error, or an `unexpected_response` error without it; so does a success
 * whose body is not a JSON envelope.
 */
export async function readEnvelope<T>(
  response: Response
): Promise<ApiEnvelope<T>> {
  const body = await readJsonBody(response);
  if (!response.ok) {
    throw errorFromBody(response.status, body);
  }
  if (!isEnvelope(body)) {
    throw ApiRequestError.unexpectedResponse(response.status);
  }
  return body as ApiEnvelope<T>;
}

/** The error for a failed (`!response.ok`) response. */
export async function errorFromResponse(response: Response) {
  return errorFromBody(response.status, await readJsonBody(response));
}

/**
 * The backend's error envelope: an `error` object with a string `code`
 * (`apiErrorSchema` in `packages/api_contracts`). A proxy's JSON or any
 * other body is not it.
 */
export function backendErrorBody(
  body: unknown
): { error: StructuredApiErrorBody; requestId?: string } | null {
  if (!isRecord(body) || !isRecord(body.error)) {
    return null;
  }
  if (typeof body.error.code !== "string") {
    return null;
  }
  return {
    error: body.error as StructuredApiErrorBody,
    ...(typeof body.requestId === "string" ? { requestId: body.requestId } : {})
  };
}

function errorFromBody(statusCode: number, body: unknown) {
  const backend = backendErrorBody(body);
  if (!backend) {
    return ApiRequestError.unexpectedResponse(statusCode);
  }
  return new ApiRequestError(
    backend.error.message ?? "",
    statusCode,
    backend.requestId,
    backend.error
  );
}

// The parsed JSON body, or undefined when it is empty or not JSON. A body
// cut off while reading is a network failure.
async function readJsonBody(response: Response): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    throw ApiRequestError.network(error);
  }
  if (text.trim().length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function isEnvelope(body: unknown) {
  return isRecord(body) && "data" in body;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
