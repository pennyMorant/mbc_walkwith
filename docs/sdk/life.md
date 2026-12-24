# Life SDK

This document covers church life content, weekly bulletin cards, event registration, life publishing read-side behavior, prayer entry points, and giving entry points that appear inside the Life tab.

## Mobile Files

- Domain: `apps/mobile/lib/features/life/domain/life_post.dart`
- Shared visibility: `apps/mobile/lib/shared/domain/visibility_level.dart`,
  wire in `apps/mobile/lib/shared/data/dto/visibility_level_wire.dart`
- List request: `apps/mobile/lib/features/life/domain/life_post_list_request.dart`
- DTO: `apps/mobile/lib/features/life/data/dto/life_post_dto.dart`
- Registration summary DTO:
  `apps/mobile/lib/features/life/data/dto/event_registration_summary_dto.dart`
- Repository: `apps/mobile/lib/features/life/data/life_repository.dart`
  (providers) and `cached_life_repository.dart`, the only implementation; when
  the backend does not answer, lists and details fall back through one helper
  each, and every registration answer goes through one apply helper.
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
- `getLatestBulletin` (every repository asks the backend's bulletin read;
  `selectLatestLifeBulletin` picks one only in the mock remote and, offline,
  in `CachedLifeRepository` from the cached posts it falls back to)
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
- The member's own participation (`memberParticipationProvider` in
  `life/application/`, `MemberParticipation` in `life/domain/`) is built from
  `/me/groups`, `/me/courses` and `/me/serving-assignments`. The Life hub and
  Mine take every participation count from it: active or leader groups,
  courses whose enrollment is not cancelled, serving assignments that are not
  cancelled. Neither counts from a catalog page, and neither shows the
  profile's `fellowshipGroupId`. Screens ask for the member they show
  (`memberParticipationProvider(memberId)`); each list is known on its own,
  and a list with no value of that member's yet (loading, failed) is
  unknown ("—"), never another member's data or "none"/zero.
- Member-scoped lists and the hero load as `MemberScoped` values tagged with
  the account (`core/identity/member_scoped_value.dart`); screens read
  `memberStateFor`, never `.value`. Only a value tagged with the settled
  account shows: a failed refresh keeps the member's (or guest's) own, and a
  previous member's never shows after an account switch.
- Registration state comes from `registrationSummary`.
- UI should treat `myRegistrationStatus` as the source of truth.
- Which registration controls show comes from the `LifePost` and
  `EventRegistrationSummary` getters (`registrationClosedAt`,
  `registrationPartySizeLimit`, `canRegisterAt`, `canUpdateRegistrationAt`,
  `canCancelRegistration`, `canCheckInRegistration`), which mirror
  `LifeEventRegistrationService`; widgets only render them. The form starts
  from `registrationFormPartySize`: null when the member's party is more than
  the backend now accepts, so the member must choose a party size before
  saving and the App never sends one they did not choose. When the post
  reloads (also with another saved registration, as after a refusal),
  `EventRegistrationPartyChoice.keptFor` keeps a party the member
  picked while it fits and otherwise drops it (Register and Save wait for a
  new pick), and an untouched form follows that starting party, so a party
  that fits again can be sent; a note the member edited stays, an unedited
  one follows the saved note. Only the member's own successful action or
  another post resets the form. A reload that leaves the member's
  registration and party limit as they were (a read receipt, or the old copy
  kept on screen while the post reloads after that action) leaves the form
  and its cursor alone. The over-limit message shows only while
  `registrationPartyOverLimit`. A post without a `registrationSummary` (an
  offline cache copy) shows that spots and the member's registration are
  unavailable offline and offers no action.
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
- Self check-in (`checkInEventRegistration`, `POST .../registration/check-in`,
  method `member_self`, same window rule) stays in the repository because the
  feature allows a self check-in intent (`event_registration.md`), but no
  screen or action calls it yet: onsite events use the QR scan.
- A check-in succeeds only as the response shows it: the returned post's
  `registrationSummary.myRegistrationStatus` is `checked_in` and, for the QR
  scan, the returned `registration` is that post's and `checked_in`. Any other
  200 answer is a `FormatException` (a contract defect, reported), never a
  success screen; like any write answer the App cannot read, it may have been
  committed, so open post details reload and the scan says the check-in could
  not be confirmed and to open the event (`eventCheckInUnconfirmed`).
- Checked-in registrations cannot be edited by members.
- Capacity and deadline enforcement belongs on the backend. A registration
  change or check-in it refuses with `nextAction: refresh` reloads the post's
  projections (`LifePostActions`), so remaining spots stay current; the App
  follows `nextAction` (a member's `event_party_size_invalid` says `refresh`:
  the post's maximum may have been lowered since it loaded). A `retryable`
  failure (no answer, a gateway or server failure) may have taken effect, so
  only that post's detail reloads (offline: the member's last copy) and the
  member sees whether it did before sending again; lists wait for the next
  answer, as my registrations has no offline copy and would turn into an
  error. A registration or change sent again with the same party size and
  (trimmed) note returns the member's registration unchanged, even after the
  deadline, a lowered maximum or a full event, so a retry after a lost
  answer succeeds. A repeat registration with another party size or note is
  refused with `registration_already_exists` (`nextAction: refresh`); only
  `updateEventRegistration` changes a registration. The action throws it as
  `EventRegistrationAlreadyExists` with the reloaded post, whose copy points
  to Save changes only while it can still be changed
  (`canUpdateRegistrationAt`), not once checked in or past the deadline.
- Detail fetches must treat backend 404, `event_not_found`, or `life_post_not_found` as authoritative: delete local cached detail and return empty rather than exposing stale hidden or archived content.
- Network-only detail failures may fall back to cached content after local
  visibility checks; with no copy to stand in, the failure is thrown (the
  screen offers a retry). Only the authoritative miss is null: the post page
  and sheet say it is no longer available and offer Back, not Retry.
- Persistent SQLite life cache stores content and each post's registration
  settings (`registrationEnabled`, capacity, deadline, allow cancellation, max
  party size), which are the same for everyone, so offline sections and event
  classification do not depend on what is in memory. It never stores the
  `registrationSummary` (spots taken or member-specific registration state);
  an offline copy has none. Canonical member responses are retained
  in a process-memory cache partitioned by member ID, so a refresh failure after
  register/update/cancel/check-in can reuse the latest response without exposing
  it to another signed-in member. A registration response always replaces the
  cached post; a read or read receipt replaces it only when its request was
  sent after the last registration response for that post arrived, so a slow
  read never brings back the state the member just changed.
- A list that shows the member's own state sets
  `LifePostListRequest.memberStateRequired` (my registrations). The
  content-only cache cannot stand in for it, so when the backend cannot be
  reached the request fails and the screen offers a retry instead of showing
  an empty list.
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
  When the backend cannot be reached the cached bulletin for that week stands
  in; with none cached the hero shows an error and a retry (not "nothing
  published") unless it already shows a bulletin, which it then keeps.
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

- `apps/mobile/lib/features/prayer/data/prayer_repository.dart`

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

Session retries, restore states, error copy and action messages on Life
screens are in [Life Screens SDK](life_screens.md).

## Admin Life SDK

The Admin Web life post helper, registration management, and publish revision
contract are in [Admin Life SDK](life_admin.md).

## Documentation Linkage

If life SDK behavior changes, update:

- `docs/sdk/life.md`
- `docs/sdk/life_admin.md` when Admin Web life behavior changes
- `docs/sdk/life_screens.md` when Life screen states or messages change
- `docs/api.md`
- `packages/api_contracts/src/life.ts`
- `docs/product_vision_zh.md` if product behavior changes
