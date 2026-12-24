# Prayer SDK

This document covers prayer request submission and prayer request feeds.

## Mobile Files

- Domain: `apps/mobile/lib/features/prayer/domain/prayer_request.dart`
- DTO: `apps/mobile/lib/features/prayer/data/dto/prayer_request_dto.dart`
- Repository: `apps/mobile/lib/features/prayer/data/prayer_repository.dart`
- Actions: `apps/mobile/lib/features/prayer/application/prayer_actions.dart`,
  `apps/mobile/lib/features/care/application/care_actions.dart`
- Request sheet: `apps/mobile/lib/features/prayer/presentation/widgets/prayer_request_sheet.dart`
- Request card: `apps/mobile/lib/features/prayer/presentation/widgets/prayer_request_card.dart`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/prayer.ts`
- Backend module: `backend/src/modules/prayer/`
- Admin Web page: `apps/admin_web/src/features/prayer/pages/PrayerPage.vue`
- Admin API helper: `apps/admin_web/src/core/api/prayer_requests.ts`
- Atomic approve contract:
  `adminPrayerRequestApproveRequestSchema` in
  `packages/api_contracts/src/prayer.ts`

## SDK Rules

- Public prayer requests can be visible without login.
- Member requests require `MemberSession`.
- Visibility and moderation status are backend-owned.
- Member shared group feeds use the backend member profile group. The mobile App
  must not decide or expand group visibility by passing `groupId`.
- UI should not expose private or unapproved requests unless backend returned them for that member.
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
- Member own/shared responses are two views of one backend source of truth. If
  moderation changes between the two requests, dedupe by id keeps the record
  with the latest `updatedAt`, then sorts the merged feed by `createdAt` newest
  first.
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

## Documentation Linkage

If prayer SDK behavior changes, update:

- `docs/sdk/prayer.md`
- `docs/api.md`
- `docs/privacy_security.md` when visibility or privacy rules change
