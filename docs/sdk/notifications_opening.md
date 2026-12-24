# Notification Opening SDK

How local notifications start and how a tapped notification opens a
screen in the mobile App. Permission, delivery and Admin rules stay in the
[Notifications SDK](notifications.md).

## Mobile Files

- Local notifications (one plugin object, the tap stream, the launch
  payload): `apps/mobile/lib/core/platform/local_notifications.dart`
- Tap handler: `apps/mobile/lib/features/notifications/application/notification_opener.dart`
- Banner payload of a push shown while the App is open:
  `apps/mobile/lib/features/notifications/data/push_banner_payload.dart`
- Banner presenter: `apps/mobile/lib/features/notifications/data/push_local_notification_presenter.dart`
- Screens a notification may open:
  `apps/mobile/lib/features/notifications/domain/notification_route.dart`
- Screen of a push from its FCM data:
  `apps/mobile/lib/features/notifications/data/push_notification_route.dart`
- Opening a location over the current screen:
  `apps/mobile/lib/app/app_location_opening.dart`

## Rules

- `FlutterLocalNotificationsPlugin` is one object per App, and its
  `initialize` replaces the notification tap handler. Only `LocalNotifications`
  (`apps/mobile/lib/core/platform/local_notifications.dart`) initializes it,
  at App start, whether or not Firebase is configured; it owns the tap
  stream and reads the notification that launched the App
  (`getNotificationAppLaunchDetails`, a cold start). The daily reading plan
  reminder (`apps/mobile/lib/features/reading_plans/data/reading_plan_reminder_service.dart`,
  see `docs/sdk/reading_plans.md`) and pushes shown while the App is open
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
- The App owns the screen a notification opens
  (`notifications/domain/notification_route.dart`): it builds it from the
  `type` (`NotificationType`, `notificationTypeSchema`) and the ids in the
  data (`sermonId` opens `/sermons/<id>`, `lifePostId` or `targetId` opens
  `/life/posts/<id>`, a weekly bulletin without an id and a prayer update open
  `/life`). The backend's `route` counts only for a type the App has no screen
  for, and only when it matches one of the screens a notification may open
  (the tabs, a sermon, a Life post, the notification center and My reading
  plans), with no scheme, host, query or fragment and with percent escapes
  that decode as UTF-8 (`/sermons/%E0%A4` names none; see `NotificationOpener`
  above for a tap that names none). The router sends any location it has
  no route for to the first tab (`onException` in `app_router.dart`).

## Documentation Linkage

If notification opening changes, update:

- `docs/sdk/notifications_opening.md`
- `docs/sdk/notifications.md` when the split between these docs changes
- `docs/push_notifications.md`
