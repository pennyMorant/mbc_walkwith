import {
  genericApiErrorCodes,
  type ApiErrorCategory,
  type ApiErrorEnvelope,
  type GenericApiErrorCode
} from "@mbc/api-contracts";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

import { loggableError } from "../db/database_error_log.js";
import { isRequestInputRefused } from "../db/invalid_input.js";
import { appError, isAppError, nextActionForStatus } from "./app-error.js";
import { pathWithoutQuery } from "./request_logging.js";

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleRouteNotFound);
}

// A path no route matches gets the same error envelope as every other
// failure, instead of Fastify's `{ message, error, statusCode }` body.
function handleRouteNotFound(request: FastifyRequest, reply: FastifyReply) {
  const requestId = request.id;
  return reply.status(404).send({
    error: {
      code: genericApiErrorCodes.routeNotFound,
      category: "not_found",
      sourceLayer: "surface",
      message: "Endpoint not found.",
      recoverable: false,
      retryable: false,
      evidence: {
        requestId,
        method: request.method,
        path: pathWithoutQuery(request.url)
      },
      nextAction: "review_request",
      details: {}
    },
    requestId
  } satisfies ApiErrorEnvelope);
}

/**
 * Answers a request Fastify refuses before it looks for a route, such as a
 * path with a broken `%` escape: Fastify's `frameworkErrors`.
 */
export function handleFrameworkError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
) {
  void handleError(error, request, reply);
}

function handleError(
  thrown: FastifyError | ZodError,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const error = isRequestInputRefused(thrown, request)
    ? invalidInput()
    : thrown;
  if (error !== thrown) {
    request.log.warn(
      { err: loggableError(thrown) },
      "request holds a value the database cannot store"
    );
  }
  const requestId = request.id;
  // Request input is parsed with `parseRequest`, which throws a 400 AppError.
  // A ZodError that gets here came from data the server loaded or built, so
  // it is a server fault: logged, and answered as a masked 500 without the
  // schema's field errors.
  const statusCode =
    error instanceof ZodError ? 500 : (error.statusCode ?? 500);
  const code = isAppError(error) ? error.code : errorCodeForStatus(statusCode);
  const category = isAppError(error)
    ? error.category
    : errorCategoryForStatus(statusCode);
  const sourceLayer = isAppError(error) ? error.sourceLayer : "unknown";
  const details = isAppError(error) ? error.details : {};

  // A 5xx answer keeps `code`, `category` and `evidence` (request id and
  // structured ids), but its message and details, which may hold provider or
  // driver text, only go to the error log.
  if (statusCode >= 500) {
    request.log.error({ err: loggableError(error), details }, "request failed");
  }

  return reply.status(statusCode).send({
    error: {
      code,
      category,
      sourceLayer,
      message:
        statusCode >= 500 ? "Internal server error." : error.message,
      recoverable: isAppError(error) ? error.recoverable : statusCode < 500,
      retryable: isAppError(error) ? error.retryable : statusCode >= 500,
      evidence: isAppError(error)
        ? { requestId, ...error.evidence }
        : { requestId },
      nextAction: isAppError(error)
        ? error.nextAction
        : nextActionForStatus(statusCode),
      details: statusCode >= 500 ? {} : details
    },
    requestId
  } satisfies ApiErrorEnvelope);
}

/**
 * The schemas check a value's shape, not every limit of the column it ends
 * up in; a value the database cannot hold is the request's fault as well.
 */
function invalidInput() {
  return appError({
    code: genericApiErrorCodes.validationFailed,
    category: "validation_error",
    sourceLayer: "surface",
    statusCode: 400,
    message: "Request validation failed.",
    recoverable: true,
    retryable: false,
    nextAction: "review_request"
  });
}

// Only the contract's generic codes: the App hides their developer text.
function errorCodeForStatus(statusCode: number): GenericApiErrorCode {
  if (statusCode === 400) {
    return genericApiErrorCodes.badRequest;
  }
  if (statusCode === 401) {
    return genericApiErrorCodes.authRequired;
  }
  if (statusCode === 403) {
    return genericApiErrorCodes.forbidden;
  }
  if (statusCode === 404) {
    return genericApiErrorCodes.notFound;
  }
  return statusCode >= 500
    ? genericApiErrorCodes.internalError
    : genericApiErrorCodes.requestFailed;
}

function errorCategoryForStatus(statusCode: number): ApiErrorCategory {
  if (statusCode === 400) {
    return "validation_error";
  }
  if (statusCode === 401) {
    return "authentication_required";
  }
  if (statusCode === 403) {
    return "permission_denied";
  }
  if (statusCode === 404) {
    return "not_found";
  }
  if (statusCode === 409) {
    return "state_conflict";
  }
  return statusCode >= 500 ? "internal_error" : "request_failed";
}
