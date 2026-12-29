# Notifications SDK

This document covers system notification permission, device token registration, notification delivery keys, scheduled reminders, delivery jobs, inbox sync, and retry state.

## Backend and Contracts

- Contracts: `packages/api_contracts/src/push.ts` (the FCM data payload:
  `pushRecipientAccountDataKey`, `pushInboxItemIdDataKey`,
  `pushDeliveryDataSchema`; the notification
  types the backend sends: `notificationTypeSchema`)
- Member notification settings: `packages/api_contracts/src/members.ts`
- Backend module: `backend/src/modules/notifications/`
- Push provider: `backend/src/modules/notifications/fcm-push.provider.ts`
- Backend inbox service: `backend/src/modules/notifications/notification-inbox.service.ts`
- Backend retry scheduler: `backend/src/modules/notifications/notification_retry_scheduler.ts`
- Public App device API: `PUT /v1/app/devices/push-token`, `POST /v1/app/devices/push-token/revoke`
- Member device API: `PUT /v1/member/devices/push-token`, `POST /v1/member/devices/push-token/revoke`
- Member inbox API: `GET /v1/member/notifications`, `PATCH /v1/member/notifications/:notificationId/read`, `PATCH /v1/member/notifications/read-all`, `PATCH /v1/member/notifications/archive-all`, `PATCH /v1/member/notifications/:notificationId/archive`
- Admin delivery API: `GET /v1/admin/notifications/deliveries`, `POST /v1/admin/notifications/deliveries/retry-due`, `POST /v1/admin/notifications/deliveries/:taskId/retry`, `POST /v1/admin/notifications/deliveries/:taskId/cancel`
- Admin Web page: `apps/admin_web/src/features/notifications/pages/NotificationsPage.vue`

## SDK Rules

- User-facing notification categories are managed by native system notification settings, not by App-local category switches.
- Backend delivery preference keys must remain explicit for routing, audit, and delivery filtering.
- Backend push provider errors use the core structured error envelope. SDK/API
  clients should preserve `notification_payload_invalid`,
  `notification_provider_unavailable`, and future `notification_delivery_failed`
  codes instead of reducing them to generic request errors.
- Supported member preference keys are `weeklyBulletin`, `sermonPublished`,
  `lifePostPublished`, and `prayerUpdates`.
- Business triggers currently implemented by the backend are
  `sermon_published`, `life_post_published`, `weekly_bulletin_published`, and
  `prayer_update_published`. They create canonical backend messages,
  per-member inbox items when the audience includes members, and push delivery
  tasks linked by `messageId`.
- Notification delivery tasks carry `audience`, `preferenceKey`, and optional
  `recipientUserIds`. SDK and Admin clients should preserve these fields instead
  of deriving audience from route or title text.
- Delivery target snapshots, pending device ids, and lease ids are backend-only.
  Clients receive task summaries and must not attempt to claim or reconstruct a
  retry target set.
- Delivery list pagination uses a stable `createdAt + taskId` cursor naming the
  page's last task; `created_at` is stored in whole milliseconds, the
  precision the cursor carries. Admin clients must pass `nextCursor` through
  unchanged and must not parse it as a standalone timestamp.
- Device-token upsert is idempotent across concurrent startup/token-refresh
  calls. Partial provider success retries only failed devices, while a task
  lease prevents business triggers, the scheduler, and Admin retry from sending
  the same task concurrently.
- Scheduled notification jobs must expose cancellation, stale, and retry states to admin surfaces.
- Admin Web may list delivery tasks, request retry of due tasks, retry one
  retryable task, and cancel queued/retrying tasks. It must not mutate
  notification source-of-truth rows or bypass backend retry rules.
- Admin delivery query and retry-due request shapes are shared contracts:
  `adminNotificationDeliveryListQuerySchema` and
  `adminNotificationRetryDueRequestSchema`. Do not keep separate route-local
  schemas for these admin notification operations.
- The retry scheduler is process-local and env-controlled. Do not reintroduce a
  worker for notification retries unless the deployment model changes.

## Documentation Linkage

If notification SDK behavior changes, update:

- `docs/sdk/notifications.md`
- `docs/push_notifications.md`
- `docs/api.md`
- `docs/privacy_security.md` when device or member data handling changes
