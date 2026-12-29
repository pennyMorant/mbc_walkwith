# Errors and Transport SDK

This document defines the shared client transport behavior. How a client
handles an error of a request the App sends is also in the
[App SDK](../../packages/app_sdk/reference/errors.md).
The codes clients may branch on are in [Stable Error Codes](error_codes.md).

## Admin Transport

Primary file:

- `apps/admin_web/src/core/api/client.ts`

Rules:

- Admin requests use `ApiClient`.
- Access tokens are loaded from admin auth storage.
- A `401` triggers refresh through `/admin/auth/refresh`.
- If refresh fails, stored admin auth state is cleared.
- Feature pages should not duplicate token refresh logic.
- Every failure is an `ApiRequestError` (`api_response.ts`), never a raw
  `TypeError` or `SyntaxError`. Its `kind` is `backend` (the error envelope),
  `unexpected_response` (no envelope: a gateway's HTML, an empty body, or a
  success that is not an envelope) or `network` (no answer, status `0`).
- Pages show `formatApiErrorMessage(error, t)`: the backend's message, except
  a 5xx's masked text and the generic codes' developer text, else localized
  copy by kind, category and status ([Admin SDK](admin.md#errors)).

## Error Handling Rules

- Preserve backend error messages when they are safe and intentional.
- Preserve structured backend error fields: `code`, `category`, `sourceLayer`, `recoverable`, `retryable`, `evidence`, and `nextAction`.
- Do not swallow errors silently. A report names the operation, never
  personal data.
- Retried operations must be idempotent or explicitly safe.
- Payment, giving, statement, and registration errors must not be masked as generic success states.

## Structured Error Contract

Backend error envelopes follow `packages/api_contracts/src/envelope.ts`.

- `message` is developer text for 5xx and the generic codes; clients show
  their own copy for those.
- `code` is the stable backend error code.
- `category` is one of `apiErrorCategories`; the values and their HTTP statuses
  are in the [Error Model](../core/error_model.md#2-categories). A server
  fault, including stored data that fails its schema, is `internal_error`
  (500) with the message `Internal server error.` and empty `details`;
  `validation_failed` (400) is always the request's own input.
- `sourceLayer` identifies surface, feature, domain, capability, repository,
  external, or unknown.
- `recoverable` and `retryable` guide UI actions.
- `evidence` carries diagnostic metadata such as request id.
- `nextAction` suggests refresh, retry, sign in, permission review, or request
  correction. `refresh` means what the client shows is out of date: reload it
  instead of offering a retry.

Admin Web maps backend failures to `ApiRequestError` with the same structured fields.
Shared helpers such as `isNotFound`, `isAuthenticationRequired`,
`isPermissionDenied`, `isValidationFailure`, `isStateConflict`,
`isConfigurationMissing`, `isCapabilityFailure`, `hasCode(...)`, and
`formatApiErrorMessage(...)` live in `apps/admin_web/src/core/api/api_errors.ts`.

Feature pages may adapt copy, but they must not discard the structured error.
