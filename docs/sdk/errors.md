# Errors and Transport SDK

This document defines shared client transport behavior for mobile and admin Web.
How the App types closed contract values, and what it does with an unknown
one, is in the [Mobile Contract Enums SDK](contract_enums.md).

## Mobile Transport

Primary files:

- `apps/mobile/lib/core/api/api_client.dart`
- `apps/mobile/lib/core/api/api_error.dart`
- `apps/mobile/lib/core/config/app_config.dart`

Rules:

- `ApiClient` owns Dio configuration.
- Every request sends `x-request-id`.
- Every request sends `Accept-Language` with the content locale (`en`, `es`,
  `zh-Hans`, `zh-Hant`) of the language the App shows (read when sent from
  `appContentLocaleProvider`, `core/localization/app_content_locale.dart`,
  as push registration and the member's saved `appLocale` are), not the
  device's first tag; Chinese without a script takes one from its region
  (`zh_TW` is Traditional), on screens too. The backend reads any BCP 47 tag.
- Content the backend localizes (sermon lists, details and recommendations,
  Life post lists, details and bulletins, discussion guides) follows the
  App's language while the App runs (Android keeps it running):
  `WalkWithApp.didChangeLocales` updates `appContentLocaleProvider`, and those
  providers refresh (`ref.refreshOnContentLocaleChange()`, no loading view).
  Screens keep their content and state until the new language arrives; sermon
  screens and Life lists keep it when that fails (error only without it). The
  sermon and Life caches never keep a reply to a previous-locale request.
- JSON object responses are expected for normal API calls. A success that is
  not a JSON object breaks the contract and throws `FormatException`, which is
  reported and not retried.
- Network and server errors are converted to `ApiError`. A request with no
  answer has code `network_request_failed` (retryable, category `network`);
  an answer without the backend's error body (a proxy, firewall, gateway or
  captive portal page, HTML or JSON without an `error` object that has a
  `code`; `backendErrorBody` in `api_client_support.dart`) has code
  `unexpected_response`, retryable only for 408, 429 and 5xx (category
  `network`, otherwise `request_failed`). The backend never sends `network`.
  Its status is not the backend's decision: `isNotFound`,
  `isAuthenticationRequired`, `isPermissionDenied`, `isValidationFailure` and
  `isStateConflict` do not match it, so it never ends the session, drops a
  queued write or deletes cached content.
  A path the backend has no route for still gets its error body, with code
  `route_not_found`. That is an App newer than the backend it reached (for
  example during a deploy), not a missing resource: it is not `isNotFound`.
- Authenticated member calls use bearer token helpers.
- A `401` with the backend's error body on a request that carried a bearer
  token is reported on `ApiClient.rejectedAccessTokens`; the member session owner signs out when it
  is the current token. Feature code does not handle session expiry itself.
- UI shows `ApiError.userMessage`, the backend's message, and its own
  localized copy when that is null: any failure without the backend's error
  body (HTTP client or web server text), every `5xx` (masked as `Internal
  server error.`) and `ApiError.developerTextCodes`, exactly the contract's
  `genericApiErrorCodes` (`envelope.ts`: `validation_failed`, `route_not_found`
  and the error handler's codes by status; `check:mobile-error-codes`).
  A screen with nothing more to say uses `backendMessageOr`
  (`lib/shared/utils/backend_message.dart`); `actionErrorMessage` adds the
  sign-in, request-schema and feature-switch copy actions need.
- `AppConfig.resolve` owns the API base URL: debug builds fall back to
  `http://localhost:3020/v1`; release and profile builds require an https
  `API_BASE_URL` and throw `AppConfigException` at startup without one. They
  also throw it when built with `USE_MOCK_REMOTE_DATA=true`: mock data is for
  debug builds only.

## App Form Text Limits

Every App input sent to a `z.string().trim().max(n)` request field has a
`RequestTextLimit(n)` (`lib/shared/domain/request_text_limit.dart`), which
counts the trimmed text in UTF-16 code units as zod does. Its action or
repository checks the text before sending and throws `RequestTextTooLong`
with nothing sent; the field shows `maxLength: limit.max` as a counter, and
the screen shows `textTooLongError(max)` without reporting it. A text field
counts characters, so emoji text fits the counter and only the check stops
it; without one the backend answers `validation_failed`, which forms report
as an App and contract mismatch (`reportFormSubmitFailure`).

| Input | Limit | Checked in |
| --- | --- | --- |
| Life forms and member profile | see [Life screens](life_screens.md) | their actions |
| Sermon discussion response | `sermonDiscussionResponseLimit` 5000 | `SermonDiscussionActions.submitResponse` |
| Church verse note, new and edited | `bibleVerseNoteContentLimit` 2000 | `BibleNoteActions.save` |
| Guest name on a new church note | `bibleVerseNoteDisplayNameLimit` 80 | `BibleNoteActions.save` (an update sends no name) |
| AI study and sermon questions | `aiQuestionLimit` 1000 | `validatedAiQuestion` (`core/ai`), in both AI repositories |
| Email verification and password reset codes | `memberAuthCodeLimit` 12 | `MemberSessionRepository.verifyCode` and `confirmPasswordReset` |

`bun run check:mobile-contract-limits` fails on a `RequestTextLimit` it does
not list, and on one whose schema field is not a string trimmed before its
max or has another max. A schema path may go through nested objects and
every option of a union (`memberAiStudyRequestSchema.input.question`).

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
- Do not swallow errors silently in repositories. An error the App catches but
  cannot handle where it happens goes to `AppErrorReporter`
  (`apps/mobile/lib/core/diagnostics/`); reports carry no member personal data.
- Every App `catch` is one of three kinds:
  - Expected and handled: catch the narrowest type (`on FormatException`,
    `on PlatformException`, `on DioException`) and say in a comment why the
    fallback is right. A catch-all stays only where any failure must be
    ignored, such as cleanup in `finally` or local sign-out, with that reason
    in a comment.
  - Unexpected but recoverable: keep the fallback and report the error.
    Repositories and services get the reporter through their constructor
    from the provider; application code reads `appErrorReporterProvider`
    before its first `await`.
  - A bug: let it reach the feature's error UI instead of a silent default.
- A contract `FormatException` (for example an unknown wire enum value) keeps
  failing visibly; a catch never turns it into a fallback.
- A screen that shows a failure message for any error still reports the
  unexpected ones with `reportUnlessExpected` (`unexpected_error_reporting.dart`).
  It skips `ApiError` (the backend's answer, or a request that never reached it)
  and `MemberSignInRequired`, judged by the failure a `ProviderException`
  wraps, and reports an error object once per reporter (a failed session
  restore is not reported again by each waiter; a repeating failure such as a
  camera frame error keeps its own guard). A form's submit uses
  `reportFormSubmitFailure`, which also reports `validation_failed` (App and
  contract disagree) as a `RequestSchemaRejection`: code, request id and
  field names, never the details' messages or values.
- Work nothing awaits (`unawaited`) still has its failure reported: a
  failure there escapes as an uncaught async error, which the App reports as
  fatal. Catch it inside the work, or hand the future to
  `AppErrorReporter.reportFailureOf`, which reports it with
  `reportUnlessExpected`.
- A failed pull to refresh goes through `reportUnlessExpected` as well
  (`AppRefreshIndicator`): a provider failure the observer below already
  reported is the same error object and is not reported again. A screen
  without content shows its error view; a screen that keeps its content
  (`shown`, `memberStateFor`) also tells the member in a SnackBar that it
  shows what was loaded before, once per pull. Refreshes the App starts
  itself (a new App language, another account, provider retries) show no
  SnackBar.
- A provider that fails to load is reported by `ProviderFailureReporter`
  (`provider_failure_reporting.dart`, installed on the App's `ProviderScope`)
  under the same rules; screens show its error with a retry and do not report
  it. The report names the provider's type, never a family argument. When an
  application action reports its own failures, as `StudyAnnotationActions`
  does, the screen only shows the message.
- A report `context` names the operation, such as `'loading life posts'`. It
  never carries emails, names, tokens, note text or other personal data.
- UI may show a snackbar, inline state, or fallback view depending on context.
- Retried operations must be idempotent or explicitly safe.
- Payment, giving, statement, and registration errors must not be masked as generic success states.

## Structured Error Contract

Backend error envelopes follow `packages/api_contracts/src/envelope.ts`.

Mobile maps backend failures to `ApiError`:

- `message` is the backend's text, or the HTTP client's or web server's when
  the backend's error body is missing. It is not always written for members:
  screens show `userMessage` (see Mobile Transport) and their own localized
  copy when that is null, never `message` directly.
- `code` is the stable backend error code.
- `category` is the high-level recovery category. The backend sends only
  `apiErrorCategories` from `packages/api_contracts/src/envelope.ts`; the
  envelope schema rejects any other value. The values and their HTTP
  statuses are listed in [Error Model](../core/error_model.md#2-categories).
  `ApiError.category` is `ApiErrorCategory`: the contract's values, the
  App's own `network`, and `unknown` for a category the App does not know (a
  newer backend), for which the helpers decide on the status code.
  `ApiError.sourceLayer` is `ApiErrorSourceLayer`; a layer the App does not
  know reads as `unknown`. `bun run check:mobile-error-codes` compares both
  with `apiErrorSchema` ([Mobile Contract Enums SDK](contract_enums.md)).
  A server fault, including stored data that fails its schema, is
  `internal_error` (500) with the message `Internal server error.` and empty
  `details`; `validation_failed` (400) is always the request's own input.
- `sourceLayer` identifies surface, feature, domain, capability, repository, external, or unknown.
- `recoverable` and `retryable` guide UI actions.
- `evidence` carries diagnostic metadata such as request id.
- `nextAction` suggests refresh, retry, sign in, permission review, or request correction.
  A refusal whose `nextAction` is `refresh` (`ApiError.asksToRefresh`)
  means what the App shows is out of date: the serving, Life registration
  and reading plan actions reload it instead of offering a retry, and the
  prayer and care submit actions read the member's requests again.
- Shared helpers such as `isNotFound`, `isAuthenticationRequired`,
  `isPermissionDenied`, `isValidationFailure`, `isStateConflict`,
  `isConfigurationMissing`, `isCapabilityFailure`, `asksToRefresh` and
  `hasCode(...)` centralize repository and feature branching; no feature
  compares a `nextAction` string itself.

Admin Web maps backend failures to `ApiRequestError` with the same structured fields.
Shared helpers such as `isNotFound`, `isAuthenticationRequired`,
`isPermissionDenied`, `isValidationFailure`, `isStateConflict`,
`isConfigurationMissing`, `isCapabilityFailure`, `hasCode(...)`, and
`formatApiErrorMessage(...)` live in `apps/admin_web/src/core/api/api_errors.ts`.

Feature pages may adapt copy, but they must not discard the structured error.

## Stable Auth Error Codes

Admin auth:

- `admin_auth_required`: admin bearer token is missing or malformed.
- `admin_permission_denied`: signed-in admin does not have the required permission.
- `admin_refresh_token_required`: refresh endpoint was called without a refresh token.
- `admin_credentials_invalid`: admin email/password login failed.
- `admin_current_password_invalid`: change-password current password check failed.
- `admin_refresh_token_invalid`: refresh token is missing from the server store,
  revoked, reused, or expired. Inspect `evidence.reason`.
- `admin_session_invalid`: admin access token is invalid, expired, or revoked.
- `admin_user_inactive`: admin user is disabled or no longer active.
- `admin_user_email_conflict`: admin user email already exists.
- `admin_auth_rate_limit_exceeded`: admin login or refresh exceeded its IP or
  account window (`429`, category `rate_limited`, `nextAction: retry_later`).
  `evidence` carries `action`, `dimension`, and `retryAfterSeconds`; the
  response also sets `Retry-After`. Admin Web keeps the stored session when a
  refresh is rate limited.

Member auth:

- `member_auth_required`: member bearer token is missing or malformed.
- `member_login_code_invalid`: registration email verification code is invalid, consumed, expired, or mismatched.
- `member_session_invalid`: member access token is invalid, expired, or revoked.
  Only the token itself decides this (`evidence.reason`: `jwt_verify_failed`,
  `invalid_payload`, `revoked`). When the session store or member lookup
  fails, the answer is a retryable `500 internal_error` and the App keeps the
  session; the same holds for `admin_session_invalid`.
- `member_account_inactive`: member account is disabled or no longer active.
- `member_email_conflict`: member email already exists.

Routes that also accept guests return `member_session_invalid` or
`member_account_inactive` (`401`) for a write that carries a rejected member
token; they never run it as the guest. A `GET` with a rejected token returns
the guest response, and a write without a token still runs as a guest. See
[Auth SDK](auth.md).

Anonymous writes:

- `anonymous_write_rate_limit_exceeded`: a write without a member session
  exceeded its per-installation or shared per-IP window (`429`, category
  `rate_limited`, `nextAction: retry_later`). `evidence` carries `scope` and
  `dimension`. Background writes such as sermon progress may drop the report
  and keep local state.

Feature switches:

- `feature_disabled`: an admin turned off the feature a write belongs to
  (`409`, `state_conflict`, `nextAction: refresh`; `evidence.feature`,
  `evidence.settingKey`; [API](../api.md) 3.10). `ApiError.isFeatureDisabled`
  names it. The prayer and giving actions send their write through
  `Ref.sendFeatureSwitchedWrite` (`core/settings/feature_switched_write.dart`),
  which reads the public settings again, so the feature's entry points go
  away, and rethrows. The screen shows its own `featureTurnedOffError` copy,
  not the backend's English text, and does not report it. `AppSettings` reads
  a switch as the backend does: on only when its value is `true`.

Form submission ids:

- A create a client may send again after a lost answer names the submission
  with `clientRequestId` ([API standards](../api_standards.md) section 12).
  In the App the form owns one `SubmissionId`
  (`core/api/submission_id.dart`, a UUID v4) for as long as it is open: its
  action sends `submission.value`, sends the same value when the member
  retries after a failure or no answer, and calls `submission.next()` after
  a success. A form opened again makes a new one. Prayer, care and newcomer
  submissions work this way; admin Web does the same for offline
  registrations.
- `idempotency_conflict`: the id was already sent with other details (`409`,
  `state_conflict`, `nextAction: refresh`, no evidence naming the earlier
  record). `ApiError.isSubmissionConflict` names it. The action reads again
  what `nextAction` asks (`asksToRefresh`: the prayer action the public and
  member prayer feeds, the care action the member's care requests; newcomer
  has no list in the App) and rethrows; the form shows
  `submissionAlreadySentError`, passed as `submissionConflict` to
  `actionErrorMessage`, and does not report it.

Clients should use `category` and `nextAction` for generic recovery behavior,
and use these stable codes only when a feature needs more specific copy or
branching.
