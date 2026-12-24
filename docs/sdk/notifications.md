# Notifications SDK

This document covers system notification permission, device token registration, notification delivery keys, scheduled reminders, delivery jobs, inbox sync, and retry state.

## Mobile Files

- Notification permission owner: `apps/mobile/lib/features/notifications/application/notification_permission_controller.dart` (state in `notification_permission_state.dart`)
- Notification permission switch (Mine settings and notification center): `apps/mobile/lib/features/notifications/presentation/widgets/notification_permission_switch.dart`
- Push registration controller: `apps/mobile/lib/features/notifications/application/push_notifications_controller.dart`
- Platform push service start and retry: `apps/mobile/lib/features/notifications/application/push_platform_starter.dart`
- Device registration (backend registration and inbox owner, moved together): `apps/mobile/lib/features/notifications/application/push_device_registrar.dart`
- Native system permission adapter: `apps/mobile/lib/features/notifications/data/system_notification_permission_service.dart`
- Firebase push adapter: `apps/mobile/lib/features/notifications/data/push_notification_platform_service.dart`
- Notification center page: `apps/mobile/lib/features/notifications/presentation/notification_center_page.dart`
- Local inbox repository: `apps/mobile/lib/features/notifications/data/push_notification_inbox_repository.dart`
- Inbox provider: `apps/mobile/lib/features/notifications/application/notification_inbox_provider.dart` (state in `notification_inbox_state.dart`, the account shown in `notification_inbox_account.dart`)
- Backend item a member push names, and marking it read on a tap: `apps/mobile/lib/features/notifications/data/push_backend_inbox_item.dart`, `apps/mobile/lib/features/notifications/application/push_tap_reads.dart` (marks that got no answer, kept per account until sent: `apps/mobile/lib/features/notifications/data/push_tap_read_queue.dart`)
- Member session: `apps/mobile/lib/core/identity/member_session_repository.dart`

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

- System notification permission is owned by Android/iOS settings. App UI must not persist a separate permission boolean.
- System permission queries and requests must not initialize Firebase or require an FCM token. Firebase availability affects only remote push registration and delivery.
- Local notifications and sermon/TTS media notifications are separate capabilities from remote push and must remain usable when Firebase is unavailable.
- `NotificationPermissionController` (`notificationPermissionProvider`) is
  the one owner of the notification permission: status, reads, the ask, the
  hand-off to the system settings and the asked-once flag
  (`push_notification_permission_requested_once`). Push registration and the
  reading plan reminder listen to it, so notifications allowed on any screen
  (the Mine switch, the notification center, the reminder card) or in the
  system settings register push and schedule a reminder that is on, without
  waiting for a resume. Nothing else stores a permission or a "blocked" flag.
- The system only reports allowed or not. The controller reports not allowed
  as `notDetermined` until the App asked once and as `denied` after. Turning
  notifications on (`allow`) shows the system prompt while it is
  `notDetermined` and opens the App's notification settings once it is
  `denied`; a refused prompt stands, so the App does not jump to the settings
  right after it. Turning them off (`openSettings`) opens the settings, the
  only place that can.
- The App asks by itself once per install, on the first start that finds
  notifications not allowed (`askOnFirstStart` from `WalkWithApp`). The ask
  counts once the system answered, so a failed ask is tried on the next
  start. Push starts the platform and registers, and the reminder schedules,
  once that answer is in.
- The permission changes only outside the App, so `WalkWithApp` reads it
  once on each return to the foreground (`refresh`), then calls
  `PushNotificationsController.syncOnResume` and reschedules the reminder;
  everyone else uses that reading (`current`). A permission that changed
  while the App was away also reaches the listeners, so that return can
  register and schedule twice; both are idempotent.
- Permission failures are reported with `reportUnlessExpected` and kept in
  `NotificationPermissionState.lastError` until the next read or action
  succeeds; `allow` and `openSettings` do not throw.
- The Mine settings and the notification center show the same
  `NotificationPermissionSwitch`: on while notifications are allowed;
  turning it on calls `allow` (the reminder card's action too), turning it
  off calls `openSettings`. It shows a permission or push registration
  failure as `notificationPermissionActionError` unless the backend sent a
  message.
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
- Mobile SDKs manage system permission feedback and device tokens only; they do not create delivery jobs directly.
- Admin Web may list delivery tasks, request retry of due tasks, retry one
  retryable task, and cancel queued/retrying tasks. It must not mutate
  notification source-of-truth rows or bypass backend retry rules.
- Admin delivery query and retry-due request shapes are shared contracts:
  `adminNotificationDeliveryListQuerySchema` and
  `adminNotificationRetryDueRequestSchema`. Do not keep separate route-local
  schemas for these admin notification operations.
- The retry scheduler is process-local and env-controlled. Do not reintroduce a
  worker for notification retries unless the deployment model changes.

## Opening, Registration and Inbox

- Local notifications, notification taps and the screens they open:
  [Notification Opening SDK](notifications_opening.md).
- Device registration, its order and the account each push names:
  [Notification Registration SDK](notifications_registration.md).
- The notification center, its backend inbox and the pushes kept on the
  device: [Notification Inbox SDK](notifications_inbox.md).

## Documentation Linkage

If notification SDK behavior changes, update:

- `docs/sdk/notifications.md`
- `docs/sdk/notifications_opening.md` when notification taps or the
  screens they open change
- `docs/sdk/notifications_registration.md` when push registration changes
- `docs/sdk/notifications_inbox.md` when the notification inbox changes
- `docs/push_notifications.md`
- `docs/api.md`
- `docs/privacy_security.md` when device or member data handling changes
