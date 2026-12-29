# Prayer SDK

This document covers prayer request submission and prayer request feeds.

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
- Guests may submit prayer requests through `POST /prayer-requests`; members
  pass the bearer token to the same endpoint.
- The backend prayer repository is the source of truth for visibility,
  moderation status, author ownership, and group scope.
- Member shared group feeds use the backend member profile group. A client
  must not decide or expand group visibility by passing `groupId`.
- UI should not expose private or unapproved requests unless backend
  returned them for that member. The App may show private or pending status
  for the member's own requests, but it never decides whether a request
  becomes public, members-only, or group-only.
- Private prayer content should not be copied into unrelated local caches.
- While `features.prayerEnabled` is off the backend refuses submissions with
  `feature_disabled` ([Error codes](error_codes.md)). Reads are not switched off.
- Prayer response envelopes are strict. Missing identifiers, unknown
  status/visibility, invalid timestamps, or inconsistent group scope must fail
  visibly; a client must not turn malformed sensitive data into an empty
  feed or epoch timestamps.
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
