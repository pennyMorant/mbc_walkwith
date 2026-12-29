# Admin SDK

This document covers admin Web API helper structure and admin-facing SDK rules.

## Primary Files

- Core API client: `apps/admin_web/src/core/api/client.ts`
- API helpers: `apps/admin_web/src/core/api/`
- Auth storage: `apps/admin_web/src/core/auth/auth_storage.ts`
- Admin pages: `apps/admin_web/src/features/`

## SDK Rules

- Feature pages call typed helpers under `core/api`.
- Feature pages should not call `fetch` directly.
- Access token refresh belongs in `ApiClient`.
- API helpers must use `ApiClient` schema helpers (`getData`, `postData`,
  `patchData`, `deleteData`, `uploadBinaryData`) with schemas from
  `@mbc/api-contracts`.
- Use `getDataEnvelope` only when the helper needs validated `data` plus
  response `meta`, such as cursor compatibility.
- Binary uploads use `uploadBinaryData` unless the caller intentionally needs a
  raw envelope.
- Downloads use `getBlob`.
- Delete acknowledgement responses must be validated with
  `deletedResponseSchema`.
- Admin auth refresh is parsed in `ApiClient` with
  `adminRefreshTokenResponseSchema` before updating local storage.
- Concurrent authenticated requests that receive `401` share one in-flight
  refresh operation. This is required because the Backend rotates the refresh
  token; parallel refresh calls must not replay and revoke the same token family.
  After that operation settles, a later `401` may start a new refresh attempt.
- Only a `400`, `401`, or `403` refresh response clears the stored session. A
  rate-limited (`429`) or server-failed refresh keeps the session and surfaces
  a structured `ApiRequestError` so the administrator can retry.
- A successful refresh updates one validated local session snapshot, notifies the
  canonical Pinia auth store, and keeps the query cache: the account is the same.
  Auth storage changes from another browser tab follow the same
  Core-owned synchronization path. Pages and Feature API helpers must not own
  refresh or cross-tab listeners.
- Query cache scope includes the authenticated user id, role, and normalized
  permission set, not the access token. The auth store subscription clears the
  cache on sign-out, for another account, and on a role or permission change, even
  when the backend keeps the current access token valid.
- Feature pages must never parse response envelopes or own contract fallback
  logic.
- List/filter input types should derive from `packages/api_contracts` query
  types. Admin Web may add a narrow UI-only empty-string value for "all" select
  controls, but it must not redefine backend query fields from scratch.

## Errors

- `ApiClient` and the session refresh turn every failure into an
  `ApiRequestError` (`core/api/api_response.ts`) with its status and `kind`:
  `backend` (the backend's error envelope, an `error` object with a `code`),
  `unexpected_response` (a gateway's HTML 502/504, an empty 5xx, JSON without
  an `error` object, or a success that is not a `{ data }` envelope) or
  `network` (`fetch` rejected: offline, DNS, CORS, aborted or timed out;
  status `0`). Pages never see a raw `TypeError` or `SyntaxError`.
- Pages show `formatApiErrorMessage(error, t, fallback?)`. Admin users are
  staff, so it keeps the backend's own message (`backendMessage`), but not a
  5xx's (always the masked `Internal server error.`) or the HTTP layer's
  `genericApiErrorCodes` (`validation_failed`, `route_not_found`, ...), whose
  text is for developers. Otherwise `apiErrorMessageKey` picks localized
  copy (`core/i18n/api_error_messages.ts`, all four locales) by kind, then
  category or status: offline, 401 session expired, 403, 429, 413, 404, 409,
  400, `configuration_missing`, 5xx or `external_dependency_failed`, and a
  2xx that is not an envelope. Any other status uses `fallback`
  (`common.error`). A contract schema failure (`ZodError`) shows the
  unexpected-response copy; errors the pages throw themselves keep their
  localized text.
- `idempotency_conflict` (a create form's `clientRequestId` already created a
  record with other details) shows the localized `apiError.alreadySubmitted`
  instead of the backend's text. The form calls `renewRefusedSubmission`
  (`core/api/submission_id.ts`) in `onError`: it keeps what was typed, takes
  a new id, and the page reloads its list, so the admin can check the earlier
  record and submit again. Every other failure keeps the id, because the
  request may still have created the record.
- A command sent from an open dialog shows its error inside that dialog:
  `AdminDialogActions` takes `error-message` and shows it above the buttons,
  and `useDialogCommandError` (`core/ui`) records which dialog sent the
  failing command, drops its error when the dialog closes, and leaves the
  page the errors of commands it sent itself.

## Feature Areas

- Sermons: `apps/admin_web/src/core/api/sermons.ts`
- Life posts and event registration: `apps/admin_web/src/core/api/life_posts.ts`
- Giving: `apps/admin_web/src/core/api/giving.ts`
- Prayer: `apps/admin_web/src/core/api/prayer_requests.ts`
- Groups: `apps/admin_web/src/core/api/groups.ts`
- Courses: `apps/admin_web/src/core/api/courses.ts`
- Serving: `apps/admin_web/src/core/api/serving.ts`
- People and care: `apps/admin_web/src/core/api/members.ts`,
  `apps/admin_web/src/core/api/care.ts`
- Bible knowledge and verse notes: `apps/admin_web/src/core/api/bible_knowledge.ts`,
  `apps/admin_web/src/core/api/bible_verse_notes.ts`. Only moderation restores a
  hidden note.
- Reading plans and newcomers: `reading_plans.ts` and `newcomers.ts` there ([Growth SDK](growth.md))
- Analytics: `apps/admin_web/src/core/api/dashboard.ts`
- Notifications: `apps/admin_web/src/core/api/notifications.ts`
- Members: `apps/admin_web/src/core/api/members.ts`
  - Person pickers (`core/query/use_admin_name_options.ts`) search
    `listMembers({ query, limit: 20 })` and `listNewcomers` once typing pauses,
    name a saved id with `getMember` / `getNewcomer`, and share one cache key
    per person (`["admin-name-options", source, "by-id", id]`). They run only
    with `users:read` or `newcomers:read`. Sermon pickers search
    `listAdminSermons({ query, limit: 20 })` by title the same way, with
    `sermons:read`; lists that hold only a sermon id name it with
    `useSermonNames`.
  - Saving a member, group, sermon or admin account calls
    `refreshAdminNameOptions`, so pickers on the next page name it at once.
    The group picker reads every page of the group list.
- Users and roles: `apps/admin_web/src/core/api/admin_users.ts`
  - `useAdminAccountNameOptions` reads `listAdminUsers()` under `users:read`
    to name assignees and audit actors.
- Audit logs: `apps/admin_web/src/core/api/audit_logs.ts`
  - The helper returns the typed audit page (`items` plus `nextCursor`) and
    accepts the backend-issued composite cursor. Callers query with the applied
    filter snapshot (pickers apply when chosen, the record id once typing
    pauses), not the live form, and must not synthesize older records. The
    action filter sends `.<verb>`, which the backend matches as part of the
    action code; entries carry only `actorUserId`, which the page names from
    the admin accounts list when it can.
- Every list cursor is opaque (`docs/api_standards.md` §11): helpers forward
  `nextCursor` as the next request's `cursor` and never parse or build one.
  A list page uses `usePagedListQuery` (`core/query/use_paged_list_query.ts`),
  which gives the loaded rows and the `pages` that `AdminLoadMore`
  (`core/ui/AdminLoadMore.vue`) shows; a picker that needs every
  row uses `loadAllAdminListPages` (`core/api/list_pages.ts`). A total comes
  from the backend, never from the rows loaded so far.
- Settings: `apps/admin_web/src/core/api/settings.ts`
  - `public_landing` category owns public website identity, hero and footer
    actions, next-step links, service times, recurring schedules, public people
    profiles, social media, App download actions, and events section copy.
    Event records remain owned by the Life feature. The church address, map
    link, phone and email are `church` settings the App and the public site
    share; landing action editors offer only page-section and web links.
  - `getSettingsCompleteness()` reads `GET /v1/admin/settings/completeness`
    (`docs/api.md` 3.10). Its query key, `["settings", "completeness"]`, sits
    under the settings list key, so saving any setting refreshes it.
  - Setting names and descriptions come from the admin locale
    (`settings.keys.<key>.*`, `settings.landingSection.<id>.label`); the
    backend `label` is only a fallback for a key without admin copy.
  - Recurring schedules, public people profiles, and events section copy use
    typed structured editors. Other settings retain the advanced JSON editor;
    both paths save through the same Settings API and backend contract.
- AI management: `apps/admin_web/src/core/api/ai.ts`
  - Provider updates omit a blank API key so the backend preserves the existing
    encrypted credential; management responses expose only configuration state
    and the final four characters.
  - Provider, policy, and Token-limit forms submit immutable command snapshots;
    overview refreshes must not replace unsaved editor state.
- Content localization: `apps/admin_web/src/core/api/content_localizations.ts`
  - Hand-written translations and auto-translation use the same typed client boundary.
  - Clients must send the source `revision` and must refresh after a conflict.

## Documentation Linkage

If admin SDK behavior changes, update:

- `docs/sdk/admin.md`
- The feature-specific SDK doc
- `docs/api.md`
- `docs/operations.md` if operator workflow changes
