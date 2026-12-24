import { z } from "zod";

export const paginationMetaSchema = z.object({
  limit: z.number().int().positive(),
  nextCursor: z.string().nullable()
});

export const responseMetaSchema = z
  .object({
    pagination: paginationMetaSchema.optional()
  })
  .catchall(z.unknown());

// The recovery categories the backend sends; docs/core/error_model.md
// describes each. Features add stable codes, not categories. The AI
// capability keeps its own provider and budget categories. The App's
// ApiErrorCategory and ApiErrorSourceLayer name the same values as this
// list and sourceLayer below (`bun run check:mobile-error-codes`).
export const apiErrorCategories = [
  "validation_error",
  "authentication_required",
  "permission_denied",
  "not_found",
  "state_conflict",
  "rate_limited",
  "external_dependency_failed",
  "configuration_missing",
  "internal_error",
  "request_failed",
  "provider_disabled",
  "provider_misconfigured",
  "provider_request_failed",
  "provider_timeout",
  "provider_network_failed",
  "provider_response_invalid",
  "ai_budget"
] as const;

export const apiErrorCategorySchema = z.enum(apiErrorCategories);

// The codes the backend's shared HTTP layer gives instead of a feature:
// `parseRequest` refusing a request, a path with no route, and the error
// handler's code, by status, for a failure that is not an AppError. Their
// message is developer text, so clients show their own copy. The App lists
// the same codes in `ApiError.developerTextCodes`
// (`bun run check:mobile-error-codes`).
export const genericApiErrorCodes = {
  validationFailed: "validation_failed",
  routeNotFound: "route_not_found",
  badRequest: "bad_request",
  authRequired: "auth_required",
  forbidden: "forbidden",
  notFound: "not_found",
  requestFailed: "request_failed",
  internalError: "internal_error"
} as const;

export type GenericApiErrorCode =
  (typeof genericApiErrorCodes)[keyof typeof genericApiErrorCodes];

export type ApiErrorCategory = z.infer<typeof apiErrorCategorySchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    category: apiErrorCategorySchema.optional(),
    sourceLayer: z
      .enum([
        "surface",
        "feature",
        "domain",
        "capability",
        "repository",
        "external",
        "unknown"
      ])
      .optional(),
    message: z.string(),
    recoverable: z.boolean().optional(),
    retryable: z.boolean().optional(),
    evidence: z.record(z.unknown()).optional(),
    nextAction: z.string().optional(),
    details: z.record(z.unknown()).optional()
  }),
  requestId: z.string().optional()
});

export const deletedResponseSchema = z.object({
  deleted: z.boolean()
});

export function apiEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    meta: responseMetaSchema.default({})
  });
}

export type ApiEnvelope<T> = {
  data: T;
  meta: z.infer<typeof responseMetaSchema>;
};

export type ApiErrorEnvelope = z.infer<typeof apiErrorSchema>;
