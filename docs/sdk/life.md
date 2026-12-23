# Life SDK

This document covers church life content, weekly bulletin cards, event registration, life publishing read-side behavior, prayer entry points, and giving entry points that appear inside the Life tab.

## Mobile Files

- Domain: `apps/mobile/lib/features/life/domain/life_post.dart`
- Shared visibility: `apps/mobile/lib/features/life/domain/visibility_level.dart`,
  wire in `apps/mobile/lib/features/life/data/dto/visibility_level_wire.dart`
- List request: `apps/mobile/lib/features/life/domain/life_post_list_request.dart`
- DTO: `apps/mobile/lib/features/life/data/dto/life_post_dto.dart`
- Registration summary DTO:
  `apps/mobile/lib/features/life/data/dto/event_registration_summary_dto.dart`
- Repository: `apps/mobile/lib/features/life/data/life_repository.dart`
- Remote API: `apps/mobile/lib/features/life/data/remote/api_life_remote_data_source.dart`
- Offline mock API, only when `USE_MOCK_REMOTE_DATA=true`:
  `apps/mobile/lib/features/life/data/remote/mock_life_remote_data_source.dart`
- UI: `apps/mobile/lib/features/life/presentation/life_tab.dart`
- Actions (mark read, register, update, cancel, QR check-in):
  `apps/mobile/lib/features/life/application/life_post_actions.dart`
- Detail UI: `apps/mobile/lib/features/life/presentation/life_post_detail_page.dart`
- QR check-in UI: `apps/mobile/lib/features/life/presentation/event_check_in_scan_page.dart`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/life.ts`
- Member routes: `backend/src/modules/life/life.routes.ts`
- Admin routes: `backend/src/modules/admin/life-posts/admin-life-posts.routes.ts`
- Service: `backend/src/modules/life/life-post.service.ts`
- Repositories: `backend/src/modules/life/*life-post.repository.ts`

## Event Registration SDK

Member group learning materials:

- `GET /v1/member/groups/:groupId/materials?limit=100`
- Only active members or leaders may read the assignment list.
- Repository adapters must implement this read explicitly; a missing adapter is
  an implementation error, not an empty assignment list.
- The assignment references a reading plan, sermon discussion guide, course,
  or manual by canonical type and ID; the App does not copy source content into
  the group model.

Mobile repository methods:

- `getLifePosts`
- `getLifePostById`
- `markLifePostRead`
- `registerForEvent`
- `updateEventRegistration`
- `cancelEventRegistration`
- `checkInEventRegistration`
- `checkInEventRegistrationWithCode`

Rules:

- Public users can see public life content.
- Member-visible reads take the member from `currentMemberProvider`; Life,
  group, course and serving actions resolve it when they run (see `auth.md`).
- Registration state comes from `registrationSummary`.
- UI should treat `myRegistrationStatus` as the source of truth.
- App domain types post type, status and visibility, registration status and
  check-in method (`errors.md`); unknown values, bad dates, negative counts, or
  inconsistent summaries fail the request. Section classification lives in
  `life/domain/life_post_classification.dart`. Visibility is the shared
  `VisibilityLevel` (`visibilityLevels` in `@mbc/shared-types`), also used by
  courses and groups.
- Member read state comes from backend `isRead` and `readAt`; the App must not
  derive unread badges from local cache.
- Opening a member-visible detail may call `markLifePostRead`, which writes
  `readAt` on the backend and returns the fresh life post.
- Onsite check-in is an App scan intent; backend validates the QR payload or
  short code, writes `myCheckedInAt`, and sets `myCheckInMethod` to `onsite_qr`.
- Direct self check-in routes are not the primary App UI flow for onsite events.
- Checked-in registrations cannot be edited by members.
- Capacity and deadline enforcement belongs on the backend. A registration
  change or check-in it refuses with `nextAction: refresh` reloads the post's
  projections (`LifePostActions`), so remaining spots stay current.
- Detail fetches must treat backend 404, `event_not_found`, or `life_post_not_found` as authoritative: delete local cached detail and return empty rather than exposing stale hidden or archived content.
- Network-only detail failures may fall back to cached content after local visibility checks.
- Persistent SQLite life cache stores content only and never stores
  member-specific registration state. Canonical member responses are retained
  in a process-memory cache partitioned by member ID, so a refresh failure after
  register/update/cancel/check-in can reuse the latest response without exposing
  it to another signed-in member. A registration response always replaces the
  cached post; a read or read receipt replaces it only when its request was
  sent after the last registration response for that post arrived, so a slow
  read never brings back the state the member just changed.
- DTO/envelope contract failures never use offline fallback. A malformed 200
  response must remain visible as a data-contract failure.
- Member care response parsing follows the same strict boundary: malformed
  envelopes or item shapes, unsupported status/privacy values, invalid ISO
  timestamps, and timestamps that move backward fail visibly. The App never
  invents fallback care timestamps or silently drops malformed requests.

## Life Publishing SDK

Admin Web notification translation method:

- `translateLifePostNotification`

Rules:

- The request is available only while the Life post is still a pre-publication
  draft or review item.
- The Life feature owns the post status check and notification copy; the shared
  AI capability owns provider selection, Token limits, and audit usage records.
- Generated notification copy is an editor draft. The admin must still review
  it before including it in a publish request.

Mobile repository methods should expose published content only:

- `getLifePosts`
- `getLifePostById`
- `getLatestBulletin`
- `markLifePostRead`

Rules:

- App surfaces must treat backend 404 and `life_post_not_found` as authoritative.
- `type` is a closed contract enum owned by `@mbc/shared-types`; DTO parsing
  rejects unknown values and presentation maps tabs from `type` only. Titles,
  translations, and icon names must never be used to infer business category.
- `getLifePosts` accepts `LifePostListRequest` for `limit`, `offset`, `query`,
  `from`, and `to`; tabs filter by `type` locally, so the request has no type
  filter. App UI should pass structured
  requests instead of building route query strings in widgets. Month feeds and
  member registration history set `loadAll`, causing the remote data source to
  request stable offset pages until the backend returns a partial page.
- Only a completed unfiltered `loadAll` response may replace the offline Life
  cache. Bounded and filtered pages are upserted and must not delete older
  cached content, allowing week and month feeds to remain available offline.
  Local fallback applies the same `offset` and `loadAll` semantics as remote
  reads.
- Life weekly tab requests the current natural week. Other Life tabs request
  the selected month. The App requests the Sunday/weekly hero through
  `GET /life/bulletin/latest?from=<iso>&to=<iso>` or its authenticated member
  equivalent. The backend selects the highest-priority current-week bulletin;
  the App must not infer it from a truncated general feed or show an older week.
- Public life content may be cached; member-only or group-only content must respect visibility rules before use.
  The cache stores status and visibility as contract wire names and reads them
  strictly: a damaged row throws instead of becoming a public post. Offline
  reads show `public` posts to everyone and `members` posts to a signed-in
  member; `group` and `private` posts are never shown from the cache, since the
  App cannot check group membership offline.
- `sort` is backend-owned display ordering metadata. App repositories
  may cache and preserve it for ordered fallback lists, but App UI must not
  render it as a pinned/priority chip.
- Local content cache is not the source of unread state. Cached fallback content
  should not create unread badges.
- Backend compares `readAt` with `updatedAt`; if an admin edits a life post after
  the member read it, member routes return `isRead: false` again.
- Action buttons may deep-link to events, groups, courses, serving, giving, or prayer, but the target feature owns the action result.

## Prayer SDK

Mobile repository:

- `apps/mobile/lib/features/life/data/prayer_repository.dart`

Backend and contract owners:

- Contracts: `packages/api_contracts/src/prayer.ts`
- Member/public routes: `backend/src/modules/prayer/prayer.routes.ts`
- Service: `backend/src/modules/prayer/prayer.service.ts`
- Repositories: `backend/src/modules/prayer/*prayer.repository.ts`

Mobile repository methods:

- `fetchPublicRequests`
- `fetchMemberRequests`
- `submitRequest`

Rules:

- Backend prayer repository is the source of truth for visibility, moderation
  status, author ownership, and group scope.
- Guest App users may submit prayer requests through `POST /prayer-requests`;
  member App users should pass the bearer token to the same endpoint.
- Public requests come from `GET /prayer-requests?limit=20`.
- Member-visible requests combine `GET /member/prayer-requests?limit=20` and
  `GET /member/prayer-requests/shared?limit=20`, then dedupe by request id.
- Prayer DTO parsing rejects malformed envelopes, unsupported state, invalid
  time values, and inconsistent group scope. When own/shared reads race with a
  moderation update, the repository keeps the newest `updatedAt` record and
  sorts the merged feed newest first.
- The App may show private/pending status for the member's own requests, but it
  must not decide whether a request becomes public, members-only, or group-only.
- Private prayer content should not be copied into unrelated local caches.

## Life Screens

- Every Life retry whose data waits on `currentMemberProvider` calls
  `retryAfterSessionError` (`auth.md`), so a failed session restore recovers:
  the Life tab week and events feeds and Sunday hero, post detail page and
  sheet, my registrations, group and course detail, subpage post feeds and
  group and course lists, the serving, care and member prayer sections, and the
  Mine reading plan card. Public prayer requests do not wait on the session
  and only reload. My serving, serving detail, my groups and my courses show
  the restore error themselves and retry by invalidating
  `memberSessionProvider`. Serving detail reads its assignment from the
  schedule list (there is no detail endpoint), so its retry reloads
  `servingAssignmentsProvider`, also when the list lacks the assignment.
  Pull to refresh on the Life tab and the groups, courses, serving and
  prayer pages calls `restoreSessionForRefresh` first:
  after a failed restore it restores the session again instead of refreshing
  data that would await the same failed restore.
- A restoring session is neither guest nor member. QR check-in shows loading
  while it restores, the sign-in prompt only for a settled guest, and on a
  failed restore an error whose retry restores the session again. The Life
  hub locks serving and offers the newcomer card only for a settled guest.
  The prayer form shows progress instead of guest or member copy, hides the
  guest name field and keeps submit disabled; the care form keeps its care
  copy and stays disabled.
- Registration and QR check-in copy (`event_registration_error_message.dart`,
  `event_check_in_error_message.dart`) maps the stable codes in
  `backend/src/modules/life/event_registration_errors.ts`. A
  `MemberSignInRequired` or a failure with category `authentication_required`
  (`member_auth_required`, `member_session_invalid`, `member_account_inactive`)
  asks to sign in; QR check-in uses `eventCheckInScanSignInRequired`, never the
  registration sign-in copy. A scan refused with `check_in_not_allowed` reads
  `evidence.reason`: `before_window` and `after_window` say check-in has not
  opened or has closed. No answer (`network_request_failed`), an answer
  without the backend's error body (`unexpected_response`) or a `retryable`
  failure asks to try again; any other backend failure shows
  `ApiError.userMessage`, and a failure in the App shows generic copy.
- Life actions (event registration and check-in, group applications, course
  enrollment, serving responses and availability, care, prayer and newcomer
  forms) keep their user-facing message for any failure and report unexpected
  ones with `reportUnlessExpected`, reading the reporter before the first
  `await` (`errors.md`). Screens read every provider an action needs before
  the first `await`, so a scan or form already sent is delivered when the
  screen closes meanwhile. A sheet shows its result inside itself: the post
  detail sheet has its own `ScaffoldMessenger`, and form sheets show a
  failure inline; a SnackBar on the page would sit under the sheet.

## Admin Life SDK

The Admin Web life post helper, registration management, and publish revision
contract are in [Admin Life SDK](life_admin.md).

## Documentation Linkage

If life SDK behavior changes, update:

- `docs/sdk/life.md`
- `docs/sdk/life_admin.md` when Admin Web life behavior changes
- `docs/api.md`
- `packages/api_contracts/src/life.ts`
- `docs/product_vision_zh.md` if product behavior changes
