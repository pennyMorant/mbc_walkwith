# Prayer SDK

This document covers prayer request submission and prayer request feeds.

## Mobile Files

- Domain: `apps/mobile/lib/features/prayer/domain/prayer_request.dart`
- DTO: `apps/mobile/lib/features/prayer/data/dto/prayer_request_dto.dart`
- Repository: `apps/mobile/lib/features/prayer/data/prayer_repository.dart`
  (`fetchPublicRequests`, `fetchSharedRequests`, `fetchOwnRequests`,
  `submitRequest`)
- Read providers (public and shared feeds, the member's own requests):
  `apps/mobile/lib/features/prayer/application/prayer_request_providers.dart`;
  care requests: `apps/mobile/lib/features/care/application/care_requests_provider.dart`
- Actions: `apps/mobile/lib/features/prayer/application/prayer_actions.dart`,
  `apps/mobile/lib/features/care/application/care_actions.dart`
- Request sheet: `apps/mobile/lib/features/prayer/presentation/widgets/prayer_request_sheet.dart`
- Request card: `apps/mobile/lib/features/prayer/presentation/widgets/prayer_request_card.dart`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/prayer.ts`
- Backend module: `backend/src/modules/prayer/` (member and public routes
  `prayer.routes.ts`, `prayer.service.ts`, repositories `*prayer.repository.ts`)
- Admin Web page: `apps/admin_web/src/features/prayer/pages/PrayerPage.vue`
- Admin API helper: `apps/admin_web/src/core/api/prayer_requests.ts`
- Atomic approve contract:
  `adminPrayerRequestApproveRequestSchema` in
  `packages/api_contracts/src/prayer.ts`

## SDK Rules

- Public prayer requests can be visible without login; they come from
  `GET /prayer-requests`, 20 at a time, and do not wait on the session.
- Member requests require `MemberSession`.
- Guests may submit prayer requests through `POST /prayer-requests`; members
  pass the bearer token to the same endpoint.
- Prayer and care submissions carry the request sheet's `SubmissionId` as
  `clientRequestId`: `PrayerActions.submit` and `CareActions.submit` send the
  same id for a retry after a failure or no answer and move to the next one
  after a success, and the sheet makes a new one when it opens. The backend
  answers a resend with the first request instead of making a second. A
  refusal that asks to refresh (`ApiError.asksToRefresh`), such as an
  `idempotency_conflict` (the id sent with other details), makes the action
  invalidate the prayer feeds (public and the member's) or the member's care
  requests and rethrow; the sheet shows
  `submissionAlreadySentError` ([Errors](errors.md)).
- The backend prayer repository is the source of truth for visibility,
  moderation status, author ownership, and group scope.
- Member shared group feeds use the backend member profile group. The mobile App
  must not decide or expand group visibility by passing `groupId`.
- UI should not expose private or unapproved requests unless backend
  returned them for that member. The App may show private or pending status
  for the member's own requests, but it never decides whether a request
  becomes public, members-only, or group-only.
- Private prayer content should not be copied into unrelated local caches.
- While `features.prayerEnabled` is off the backend refuses submissions with
  `feature_disabled`: `PrayerActions.submit` refreshes the public settings,
  so the submit button goes away, and the sheet says the feature is turned
  off ([Errors](errors.md)). Reads are not switched off.
- Submission errors should be shown clearly. The prayer and care actions
  check the title, body and a guest's name against the contract maxima
  (prayer 200, 5000 and 120; care 180 and 3000) with `RequestTextLimit`
  before sending, counting as zod does (`life_screens.md`); text too long
  sends nothing and the sheet asks to shorten it. A `validation_failed`
  answer shows the sheet's own copy, not the backend's developer text.
- Prayer response envelopes and DTOs are strict. Missing identifiers, unknown
  status/visibility, invalid timestamps, or inconsistent group scope must fail
  visibly; the repository must not turn malformed sensitive data into an empty
  feed or epoch timestamps.
- `PrayerStatus` and `PrayerVisibility` are domain enums
  (`prayerStatusSchema`, `prayerVisibilitySchema`). The request sheet picks a
  `PrayerVisibility`, the repository serializes it through its wire, and the
  card maps every status and visibility with exhaustive switches.
- A guest's wall is `publicPrayerFeedProvider`; a member's is
  `sharedPrayerFeedProvider` (`GET /member/prayer-requests/shared`, which
  includes the public requests) with their own requests. Both feeds load 20 at
  a time: `loadMore` adds the next page, a failed page keeps the list and
  offers a retry, and a refresh starts over.
- `memberPrayerRequestsProvider` reads every page of
  `GET /member/prayer-requests`: the "mine" tab, its count and the "mine" label
  are the member's own requests only.
- `prayerWall` (`domain/prayer_feed.dart`) merges the two, each request once
  (the own copy wins), newest first. While the feed has further pages, own
  requests older than its last loaded one wait for those pages.
- Admin approve submits the final visibility, optional group scope, moderation
  note, and notification intent together. Notification delivery reads the
  canonical record returned by that moderation update.
- Admin Web state orchestration lives in
  `apps/admin_web/src/features/prayer/composables/use_prayer_page.ts`.
  Components own only filters, drawer, confirmation, and presentation state;
  all transport stays in `core/api/prayer_requests.ts`.
- The Admin editor does not expose a generic status select. Save updates scope
  and moderation detail, while Approve, Hide, and Archive are explicit intents.
  Permanent deletion requires a confirmation dialog.
- Empty Admin PATCH bodies are rejected. Visibility and group-scope changes are
  moderation events and update canonical moderator metadata.

## Documentation Linkage

If prayer SDK behavior changes, update:

- `docs/sdk/prayer.md`
- `docs/api.md`
- `docs/privacy_security.md` when visibility or privacy rules change
