# Life SDK

This document covers church life content, weekly bulletin cards, life
publishing read-side behavior, and the entry points that appear inside the
Life tab. Event registration and check-in are in the
[Life Registration SDK](life_registration.md), prayer requests in the
[Prayer SDK](prayer.md), and group materials in the
[Ministry SDK](ministry.md).

## Mobile Files

- Domain: `apps/mobile/lib/features/life/domain/life_post.dart`
- Shared visibility: `apps/mobile/lib/shared/domain/visibility_level.dart`,
  wire in `apps/mobile/lib/shared/data/dto/visibility_level_wire.dart`
- List request: `apps/mobile/lib/features/life/domain/life_post_list_request.dart`
- DTO: `apps/mobile/lib/features/life/data/dto/life_post_dto.dart`
- Registration summary DTO:
  `apps/mobile/lib/features/life/data/dto/event_registration_summary_dto.dart`
- Repository: `apps/mobile/lib/features/life/data/life_repository.dart`
  (repository and data source providers) and `cached_life_repository.dart`,
  the only implementation; when the backend does not answer, lists and
  details fall back through one helper each, and every registration answer
  goes through one apply helper.
- Read providers (post lists, the latest bulletin, a post by id):
  `apps/mobile/lib/features/life/application/life_post_providers.dart`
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
  (posts), `admin_life_post_workflow.routes.ts` (review, publish, archive) and
  `admin_life_post_registrations.routes.ts` (event registrations)
- Service: `backend/src/modules/life/life-post.service.ts`
- Repositories: `backend/src/modules/life/*life-post.repository.ts`

## Repository and Reads

Mobile repository methods (reads expose published content only):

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
- Member-scoped lists, detail pages and the hero load as `MemberScoped` values tagged with
  the account (`core/identity/member_scoped_value.dart`); screens read
  `memberStateFor`, never `.value`. Only a value tagged with the settled
  account shows: a failed refresh keeps the member's (or guest's) own, and a
  previous member's never shows after an account switch.
- App domain types post type, status and visibility, registration status and
  check-in method (`contract_enums.md`); unknown values, bad dates, negative counts, or
  inconsistent summaries fail the request. Section classification lives in
  `life/domain/life_post_classification.dart`. Visibility is the shared
  `VisibilityLevel` (`visibilityLevels` in `@mbc/shared-types`), also used by
  courses and groups.
- Member read state comes from backend `isRead` and `readAt`; the App must not
  derive unread badges from local cache, and cached fallback content creates
  none. The backend compares `readAt` with `updatedAt`: if an admin edits a
  life post after the member read it, member routes return `isRead: false`
  again.
- Opening a member-visible detail may call `markLifePostRead`, which writes
  `readAt` on the backend and returns the fresh life post.
- Detail fetches and every App surface treat a backend 404, `event_not_found`
  or `life_post_not_found` as authoritative: the repository deletes the
  cached detail and returns null rather than exposing stale hidden or
  archived content.
- Network-only detail failures may fall back to cached content after local
  visibility checks; with no copy to stand in, the failure is thrown (the
  screen offers a retry). Only the authoritative miss is null: the post page
  and sheet say it is no longer available and offer Back, not Retry.
- Persistent SQLite life cache stores content and each post's registration
  settings (`registrationEnabled`, capacity, deadline, allow cancellation, max
  party size), which are the same for everyone, so offline sections and event
  classification do not depend on what is in memory. It never stores the
  `registrationSummary` (`life_registration.md`).
- My registrations does not read Life post lists: it reads the member's own
  list from the backend, which has no offline copy
  (`life_registration.md`).
- DTO/envelope contract failures never use offline fallback. A malformed 200
  response must remain visible as a data-contract failure.

## Life Publishing SDK

Rules:

- `type` is a closed contract enum owned by `@mbc/shared-types`; DTO parsing
  rejects unknown values and presentation maps tabs from `type` only. Titles,
  translations, and icon names must never be used to infer business category.
- `getLifePosts` accepts `LifePostListRequest` for `limit`, `offset`, `query`,
  `from`, and `to`; tabs filter by `type` locally, so the request has no type
  filter. App UI should pass structured
  requests instead of building route query strings in widgets. Month feeds and
  member registration history set `loadAll`, causing the remote data source to
  request stable offset pages until the backend returns a partial page. The
  backend orders every page by one total order (ending with the post id), and
  the member list merges public and members-only posts in that order, so
  offset pages neither repeat nor skip a post.
- A completed `loadAll` response without a search replaces the offline Life
  cache for its own period: a cached post of that period it lacks was deleted,
  unpublished or moved, so it goes. Other periods stay, so week and month
  feeds remain available offline, and a guest's answer never removes cached
  members-only posts. Bounded and searched pages only upsert.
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
- Public life content may be cached; member-only or group-only content must
  respect visibility rules before use. The cache stores status and visibility as contract wire names and reads them
  strictly: a damaged row throws instead of becoming a public post. Offline
  reads show `public` posts to everyone and `members` posts to a signed-in
  member; `group` and `private` posts are never shown from the cache, since the
  App cannot check group membership offline.
- `sort` is backend-owned display ordering metadata. App repositories
  may cache and preserve it for ordered fallback lists, but App UI must not
  render it as a pinned/priority chip.
- Action buttons may deep-link to events, groups, courses, serving, giving,
  or prayer, but the target feature owns the action result.

## Prayer SDK

Prayer request feeds and submission are in [Prayer SDK](prayer.md).

## Life Registration

Event registration, check-in and the member's post cache are in
[Life Registration SDK](life_registration.md).

## Life Screens

Session retries, restore states, error copy and action messages on Life
screens are in [Life Screens SDK](life_screens.md).

## Admin Life SDK

The Admin Web life post helper, registration management, and publish revision
contract are in [Admin Life SDK](life_admin.md).

## Documentation Linkage

If life SDK behavior changes, update:

- `docs/sdk/life.md`
- `docs/sdk/life_registration.md` when event registration or check-in changes
- `docs/sdk/life_admin.md` when Admin Web life behavior changes
- `docs/sdk/life_screens.md` when Life screen states or messages change
- `docs/api.md`
- `packages/api_contracts/src/life.ts`
- `docs/product_vision_zh.md` if product behavior changes
