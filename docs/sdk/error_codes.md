# Stable Error Codes SDK

The error codes a client may branch on. The
error body and the general handling rules are in
[Errors and Transport](errors.md).

## Admin auth

- `admin_auth_required`: admin bearer token is missing or malformed.
- `admin_permission_denied`: signed-in admin does not have the required permission.
- `admin_refresh_token_required`: refresh endpoint was called without a refresh token.
- `admin_credentials_invalid`: admin email/password login failed, also while
  the account waits for approval.
- `admin_current_password_invalid`: change-password current password check failed.
- `admin_refresh_token_invalid`: refresh token is missing from the server store,
  revoked, reused, or expired. Inspect `evidence.reason`. Reusing a replaced
  token more than 10 seconds after its refresh revokes the whole session.
- `admin_refresh_token_superseded` (`409`, retryable): another request, such
  as a second tab, refreshed this session within the last 10 seconds. The
  session goes on: use the access token that refresh stored, or refresh again
  with the current cookie.
- `admin_session_invalid`: admin access token is invalid, expired, revoked, or
  from before the account's password changed or the account was disabled, also
  once it is enabled again (`evidence.reason`: `session_ended`).
- `admin_user_inactive`: admin user is disabled or no longer active.
- `admin_user_email_conflict`: admin user email already exists.
- `admin_registration_closed`, `admin_registration_full` (`409`): co-workers
  cannot register now: the setting is off, or 50 accounts already wait.
- `admin_user_not_pending` (`409`): only an account that waits for approval can
  be rejected.
- `admin_last_active_owner` (`409`): the update would disable or demote the
  last active owner; only owners manage admin accounts.
- `admin_auth_rate_limit_exceeded`: admin login, refresh or register exceeded its IP or
  account window (`429`, category `rate_limited`, `nextAction: retry_later`).
  `evidence` carries `action`, `dimension`, and `retryAfterSeconds`; the
  response also sets `Retry-After`. Admin Web keeps the stored session when a
  refresh is rate limited.

## Member auth

- `member_auth_required`: member bearer token is missing or malformed.
- `member_login_code_invalid`: registration email verification code is invalid, consumed, expired, or mismatched.
- `member_session_invalid`: member access token is invalid, expired, or revoked.
  Only the token itself decides this (`evidence.reason`: `jwt_verify_failed`,
  `invalid_payload`, `revoked`). When the session store or member lookup
  fails, the answer is a retryable `500 internal_error` and the App keeps the
  session; the same holds for `admin_session_invalid`.
- `member_account_inactive`: member account is disabled or no longer active.
- `member_pending_approval` (`403`): the password is right, but the church has
  not approved the account yet.
- `member_not_pending` (`409`): another co-worker already approved or declined
  this sign-up.
- `member_email_conflict`: member email already exists.

Routes that also accept guests return `member_session_invalid` or
`member_account_inactive` (`401`) for a write that carries a rejected member
token; they never run it as the guest. A `GET` with a rejected token returns
the guest response, and a write without a token still runs as a guest. See
[account](../../packages/app_sdk/reference/account.md).

## Anonymous writes

- `anonymous_write_rate_limit_exceeded`: a write without a member session
  exceeded its per-installation or shared per-IP window (`429`, category
  `rate_limited`, `nextAction: retry_later`). `evidence` carries `scope` and
  `dimension`. Background writes such as sermon progress may drop the report
  and keep local state.

## Feature switches

- `feature_disabled`: an admin turned off the feature a write belongs to
  (`409`, `state_conflict`, `nextAction: refresh`; `evidence.feature`,
  `evidence.settingKey`; [API](../api.md) 3.10). The
  client reads the public settings again, so the entry points of the feature
  go away. A switch is on only when its value is `true`.

## Bible knowledge (admin)

- `bible_knowledge_already_exists`: an entity with this id, locale and
  translation exists (`409`, `state_conflict`, not retryable, `nextAction:
  review_request`). The create changed nothing; `evidence` names the key. Edit
  that entity, or use another id.
- `bible_knowledge_not_found`: the entity to edit or delete no longer exists.

## Form submission ids

- A create a client may send again after a lost answer names the submission
  with `clientRequestId` ([API standards](../api_standards.md) section 12).
  The form keeps one id while it is open, sends the same one when the user
  retries after a failure or no answer, and takes a new one after a success.
- `idempotency_conflict`: the id was already sent with other details (`409`,
  `state_conflict`, `nextAction: refresh`, no evidence naming the earlier
  record). The
  client reads the list again and says it was already sent.

Clients should use `category` and `nextAction` for generic recovery behavior,
and use these stable codes only when a feature needs more specific copy or
branching.
