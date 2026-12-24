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
- Member session: `apps/mobile/lib/core/identity/member_session_repository.dart`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/push.ts` (the FCM data payload:
  `pushRecipientAccountDataKey`, `pushDeliveryDataSchema`; the notification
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
- `FlutterLocalNotificationsPlugin` is one object per App, and its
  `initialize` replaces the notification tap handler. Only `LocalNotifications`
  (`apps/mobile/lib/core/platform/local_notifications.dart`) initializes it,
  at App start, whether or not Firebase is configured; it owns the tap
  stream and reads the notification that launched the App
  (`getNotificationAppLaunchDetails`, a cold start). The daily reading plan
  reminder (`apps/mobile/lib/features/reading_plans/data/reading_plan_reminder_service.dart`,
  see `docs/sdk/bible.md`) and pushes shown while the App is open
  (`PushLocalNotificationPresenter`, which creates its channel when the push
  service starts) only schedule or show, naming their own Android icon (see
  Android in `docs/push_notifications.md`) and iOS presentation. The
  reminder's payload is its route; a push's is a `PushBannerPayload` (JSON):
  the screen its push names, if any, and the inbox item and account it was
  kept as, if kept. A damaged one is reported and its tap opens nothing.
- Every tapped notification goes through `NotificationOpener`
  (`notifications/application/notification_opener.dart`): local
  notification taps, the one that launched the App, pushes Firebase opens
  from the system tray (and the cold-start initial message), which the push
  controller hands it, and notification center items. The reminder and a
  tray push open their route when a notification may open it, the first
  tab otherwise (`open`): the App was in the background. A tap in the App
  opens only a screen it names (`openNamed`), else leaves the screen as it
  is: a push shown while the App was open, which marks its kept item read
  (`PushNotificationInboxRepository.markRead`, as a tray push is kept
  read), and an inbox item, marked read first (the page reads the opener
  before that await). `WalkWithApp` starts the opener after the first
  frame with `openAppLocation` (`app/app_location_opening.dart`) and on
  each return to the App, which retries a failed start (reported as
  `starting local notifications`); the launch notification opens once, and
  a push opened before the start waits for it. A tab is gone to (`go`),
  never pushed a second time, which by design closes the screens pushed
  over the tabs (a half-filled form, the Bible reader); any other screen is
  pushed over the current one, so back returns to it.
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
- Device registration sends `platform`, `provider` and `permissionStatus` from
  the `PushDevicePlatform`, `PushDeviceProvider` and `PushPermissionStatus`
  enums (`push.ts`, `notifications/domain/push_device.dart`) through their
  wires. `PushPermissionStatus.allowsNotifications` (authorized or provisional)
  decides whether the App registers.
- The registration's locale is the App's content locale (the language it
  shows, `appContentLocaleProvider`: `en`, `es`, `zh-Hans`, `zh-Hant`), re-synced
  on App start, system locale changes, sign-in, sign-out, FCM token refresh,
  and resume. Sign-in, sign-out, and session
  expiry re-sync because `PushNotificationsController` listens to
  `memberSessionProvider`; auth screens do not call the sync themselves. The backend must treat it as the
  delivery-language preference for that installation, not as a member profile
  language. A registration no caller awaits (session change, locale change,
  FCM token refresh) records its failure in `lastError`. Every start and
  registration failure in `lastError` is also reported with
  `reportUnlessExpected` (see `errors.md`), which skips a backend answer and
  a failed session restore its owner already reported.
- `PushPlatformStarter` starts the platform push service when the App starts.
  A start that throws (the notification presenter, Firebase Messaging or the
  initial message lookup failing after Firebase initialized) keeps nothing
  subscribed and is not kept: the next resume, permission change, session or
  locale change starts it again before registering; a session change before
  the first start registers nothing, as that start's own registration
  follows. Its error stays in
  `lastError` until a start succeeds; a resume does not clear it. Firebase not
  configured is not retried and keeps its setup error. A registration that has
  nothing to register (notifications not allowed) clears `lastError`.
- The Mine settings and the notification center show the same
  `NotificationPermissionSwitch`: on while notifications are allowed;
  turning it on calls `allow` (the reminder card's action too), turning it
  off calls `openSettings`. It shows a permission or push registration
  failure as `notificationPermissionActionError` unless the backend sent a
  message.
- Guest push registration does not require a member session and may only be used
  for `public` audience push.
- Member-linked push registration requires a member session and is the only path
  that can create server-backed inbox items.
- User-facing notification categories are managed by native system notification settings, not by App-local category switches.
- Backend delivery preference keys must remain explicit for routing, audit, and delivery filtering.
- Firebase configuration must not be assumed in local builds.
- If push is unavailable, device registration remains false and the push error may be surfaced, but the system permission control must remain usable.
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
- Delivery list pagination uses a stable `createdAt + taskId` cursor. Admin
  clients must pass `nextCursor` through unchanged and must not parse it as a
  standalone timestamp.
- Device-token upsert is idempotent across concurrent startup/token-refresh
  calls. Partial provider success retries only failed devices, while a task
  lease prevents business triggers, the scheduler, and Admin retry from sending
  the same task concurrently.
- App notification center uses the backend member inbox API when a member
  session exists. It keeps local-device storage for foreground messages and
  messages opened from FCM (including the cold-start initial message) as the
  guest inbox and a member error fallback.
- The App owns the screen a notification opens
  (`notifications/domain/notification_route.dart`): it builds it from the
  `type` (`NotificationType`, `notificationTypeSchema`) and the ids in the
  data (`sermonId` opens `/sermons/<id>`, `lifePostId` or `targetId` opens
  `/life/posts/<id>`, a weekly bulletin without an id and a prayer update open
  `/life`). The backend's `route` counts only for a type the App has no screen
  for, and only when it matches one of the screens a notification may open
  (the tabs, a sermon, a Life post, the notification center and My reading
  plans), with no scheme, host, query or fragment (see `NotificationOpener`
  above for a tap that names none). The router sends any location it has
  no route for to the first tab (`onException` in `app_router.dart`). A member's inbox is not remote until the first backend
  inbox arrives: if that sync fails, the member's local pushes show with the
  error, and the next successful sync replaces them. That fallback is
  read-only (`NotificationInboxState.readOnly`): a member's read and cleared
  state lives on the backend, and the device copies carry no backend ids, so
  mark-read, mark-all-read and clear change neither copy (the header disables
  them) until a sync brings the backend inbox back. Tapping a notification
  still opens its screen. Guests change their device inbox at any time.
- Inbox mutations run one at a time through `NotificationInboxNotifier`'s
  `_mutate`, on the inbox of the account shown
  (`notification_inbox_account.dart` holds that account and the scope that
  drops work an earlier account started).
- The notification center's refresh restores the session again when the
  restore failed (`restoreSessionAgainIfFailed`); the inbox watches the
  session and rebuilds for the restored account.
- Guest and member upserts and the member revoke run one at a time, in the
  order they were asked for (`PushRegistrationQueue`). Each upsert resolves
  the session through `currentMemberProvider` when it runs and every session
  change queues one, so the final registration always matches the latest
  session: a slow member upsert can no longer land after a sign-out's revoke
  and guest upsert. A failed step fails only its caller; the next one still
  runs.
- Sign-out runs the revoke, then the logout
  (`PushNotificationsController.signOutDevice`, called by
  `MemberSignOutCoordinator`), then the guest upsert the session change
  queues. Between the revoke and the session change, an upsert for the
  signed-out member (an FCM token refresh, a resume or a locale change while
  the logout is out) is skipped, so the backend never holds the member's
  registration again after the revoke, even when the guest upsert then
  fails. If the logout fails, the member is still signed in and the device
  registers for them again.
- A failed session restore skips registration and records `lastError`; it
  is not registered as a guest. The backend keeps the device's last
  registration and the inbox its owner until the session is known. This
  includes a stored session secure storage cannot read, for example in a
  background launch while the device is locked (`StoredSessionUnreadable`).
  When the restore is retried (the Mine tab, a screen retry, or resume) and
  settles, as a guest or a member, the controller drops other members'
  pushes and registers again: a move out of an error or loading always
  counts as a session change, even when neither side carries a token.
- Every push names the account it was sent to: the backend's FCM provider
  adds `recipientAccount` (`guest` or `member:<userId>`, the
  `localAccountKeyFor` format) to each device's data, after the message data
  so no business key can override it.
- The local inbox is partitioned by registration owner: the account the
  backend last confirmed this device's push registration for.
  `PushNotificationsController` saves the owner after each successful guest
  or member registration, clears it as soon as the session settles on
  another account (`PushNotificationInboxRepository.switchAccount`, before
  the queued registration runs, and even when notifications are off so no
  registration follows), and clears it when it revokes the member device on
  sign-out. A foreground or opened push, including the cold-start initial
  message, is kept under its `recipientAccount` only when that equals the
  saved owner. So a cold-start message is kept before the session is
  restored, while a member's push left in the system tray and opened after
  sign-out or an account switch is not kept (it still routes). A push that
  names no account, or arrives while no owner is confirmed, is not kept
  either; there is no fallback for payloads without a recipient. A failed
  local write is reported; the push still shows or routes, not kept.
- Guests see only guest pushes. A device keeps no other member's
  local pushes (members read the backend inbox):
  `PushNotificationInboxRepository.dropOtherMembersPushes` keeps guest pushes
  and the current account's. `PushNotificationsController` calls it, through
  `switchAccount`, when the session settles on another account (sign-in,
  sign-out, expiry, a retried restore), whether or not a screen shows the
  inbox or the device is registered for pushes; the inbox notifier calls it when it resolves an
  account and when a push arrives for another member while it shows an
  account.
- The inbox notifier watches `currentMemberProvider`, so profile edits and
  the startup profile check do not resync it. It watches rather than listens:
  Riverpod pauses the inbox while no screen shows it (the Mine tab badge is
  hidden on other tabs), and a watch rebuilds it before it is read, so it
  never shows the previous account's inbox. While the account is loading it
  shows no account's inbox. Its handler for inbox changes reads `state`
  first, which rebuilds an inbox a session change marked for rebuild, so it
  never acts for the previous account; while the account is loading it
  does nothing. While no screen shows the inbox, a session change can also
  stop the handler until the inbox is read again. So a member's push that
  arrives after their session ended, while the device is still registered
  to them (a member upsert already under way lands after the session
  changed and the guest upsert has not followed yet), can stay on the
  device until the inbox next resolves its account, which drops it, or the
  session settles on another account. It is kept under that member's
  account, so it is never shown to a guest or another member.
  Items live under `push_notification_inbox_items_v2`; the retired
  device-wide `push_notification_inbox_items_v1` key is deleted without
  migration.
- One `PushNotificationInboxRepository`: the Firebase platform service saves
  pushes; `NotificationOpener`, the inbox notifier and the push controller
  mark, clear or drop them. Each write is on its `changes` stream: a saved
  push (`PushInboxReceived`) reloads the guest list or resyncs the member
  backend inbox (queued once during a sync); one marked read or removed
  (`PushInboxUpdated`) only refreshes the device copies shown.
- Member inbox API envelopes, item fields, string metadata, ISO timestamps,
  unread counts, and mutation counts are parsed strictly. A malformed success
  response remains a contract failure; only local device cache decoding may
  skip an individually corrupted entry.
- Signed-in clear-all uses the backend atomic archive-all endpoint rather than
  looping over the currently loaded page. A failed remote mutation preserves
  the current remote inbox projection and surfaces an error; it must not switch
  an already-synced member inbox to unrelated local fallback items
  (`NotificationInboxState.failedWith`). A failed sync or mutation is also
  reported with `reportUnlessExpected`, which skips a backend answer.
- Every member-session change invalidates in-flight inbox reads and mutations.
  The App clears the previous remote projection before synchronizing the new
  member, and stale responses from a signed-out or replaced account must never
  update the current notification state.
- Backend notification inbox source of truth is split between
  `notification_messages` and `member_notification_items`. Mobile sync should
  consume the member inbox API and keep local FCM-opened messages only as a
  device fallback.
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

## Documentation Linkage

If notification SDK behavior changes, update:

- `docs/sdk/notifications.md`
- `docs/push_notifications.md`
- `docs/api.md`
- `docs/privacy_security.md` when device or member data handling changes
