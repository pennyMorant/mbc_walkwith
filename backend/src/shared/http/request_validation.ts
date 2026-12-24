import { genericApiErrorCodes } from "@mbc/api-contracts";
import type { ZodError, ZodTypeAny, z } from "zod";

import { appError } from "./app-error.js";

// Routes parse every request body, query, path param and header through
// `parseRequest`. A failure there is the client's: 400 `validation_failed`
// with the field errors. Schemas also check data the server loaded or built;
// those keep calling `schema.parse`, and the error handler answers their
// ZodError as a logged 500, because the stored data broke its contract.
export function parseRequest<T extends ZodTypeAny>(
  schema: T,
  value: unknown
): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw requestValidationFailed(result.error);
  }
  return result.data;
}

function requestValidationFailed(error: ZodError) {
  return appError({
    code: genericApiErrorCodes.validationFailed,
    category: "validation_error",
    sourceLayer: "surface",
    statusCode: 400,
    message: "Request validation failed.",
    recoverable: true,
    retryable: false,
    nextAction: "review_request",
    details: error.flatten()
  });
}
