# Push Notifications

This document describes the first push notification implementation for
MBC WalkWith.

## Scope

The current implementation includes:

- Member device push token registration.
- Guest device push token registration for public notifications.
- Mobile system notification permission request and settings handoff.
- Mobile FCM initialization and foreground notification display.
- Mobile notification center with backend inbox sync for signed-in members and
  local foreground/opened FCM fallback.
- Backend notification inbox data model for canonical messages and per-member
  items.
- Server-side inbox item creation and push fanout for newly published sermons.
- Server-side inbox item creation and push fanout for Life posts when an admin
  explicitly enables App notification during publish.
- Server-side fanout for weekly bulletin posts and generic prayer updates.
- Admin delivery operations for due retry, single-task retry, and cancellation.

The first release uses a single delivery path:

- Mobile clients register an `fcm` token.
- The backend sends through FCM HTTP v1.
- iOS delivery continues through FCM to APNs.

System notification permission is independent from this remote delivery path.
Android/iOS permission can be queried and requested without Firebase, an FCM
token, or a signed-in member. Firebase setup failure disables only remote push
registration; it does not disable local or media notifications. One App
owner, `NotificationPermissionController`, asks for it and reads it; push
registration and the reading plan reminder follow it (see
`docs/sdk/notifications.md`).

Each device registration also includes the content locale of the language the
App shows (`en`, `es`, `zh-Hans` or `zh-Hant`: `appContentLocaleProvider` in
`apps/mobile/lib/core/localization/app_content_locale.dart`), not the raw
device locale. The App sends it again at start, after system-language changes,
sign-in, sign-out, FCM token refresh, and resume. The backend groups each
push's devices by this locale and sends each group the push in its language
(`groupTargetsByLocale` and `localizedPayload` in
`backend/src/modules/notifications/notification.service.ts`). A member's inbox
item is written in the locale of the member's most recently seen device, or in
the member's `appLocale` when none of their devices is registered. The device
locale is not a member-profile preference.

## Backend Setup

Provide a Firebase service account JSON through an environment variable:

```sh
FCM_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'
```

Optional:

```sh
FCM_HTTP_TIMEOUT_MS=10000
NOTIFICATION_RETRY_SCHEDULER_ENABLED=true
NOTIFICATION_RETRY_SCHEDULER_INTERVAL_MS=60000
NOTIFICATION_RETRY_SCHEDULER_BATCH_SIZE=20
```

When `FCM_SERVICE_ACCOUNT_JSON` is missing, the backend keeps the push routes
and token storage active. Delivery with no targets completes normally; delivery
with active targets records `notification_provider_unavailable` and remains
visible for retry.

The retry scheduler is an in-process timer, not a separate worker. It is on by
default because it sends the publish notifications whose send after the commit
failed or never ran (see Publish Notification Outbox); turn it off only for
local mock runs. Claims are leased, so several backend processes may run it.

## Publish Notification Outbox

Sermon publication, prayer approval with the App push, and Life post or weekly
bulletin publication with `notifyApp` write their notification in the same
database transaction as the change and its audit row:

1. The feature service builds the notification intent from the change's
   result; the repository queues it in the change's transaction
   (`notification_outbox.ts`, `postgres_notification_outbox.ts`).
2. For each locale it writes the canonical message, the eligible members'
   inbox items and a `queued` delivery task whose next attempt is one minute
   later. Nothing is sent inside the transaction. If the change or its audit
   row fails, the transaction rolls all of it back and nothing is queued.
3. After the commit the route calls `NotificationService.deliverQueued`, which
   claims the queued tasks by dedupe key and sends them. A failure there is
   only logged.
4. A queued task that was not sent, because that send failed or the process
   stopped first, is claimed by the next retry scheduler run (or Admin
   `retry-due`) once its one-minute grace period passed, and sent once.

Messages and tasks are keyed by `{event}:{id}:{locale}`
(`sermon_published`, `prayer_update_published`, `life_post_published`,
`weekly_bulletin_published`), so publishing again, or the route and the
scheduler both trying, adds no second task and sends nothing twice. The
member's push still carries `inboxItemId` for the item written with it. The
publish audit row records only whether the notification was requested; the
delivery result lives in the delivery task and logs.

## Delivery Errors

Push delivery is a notification capability, not the owner of the business event
that triggered it. Sermon publication, prayer approval, Life publication, event
registration, and future annual statement readiness must not be rolled back
only because push delivery failed.

Stable backend errors:

- `notification_payload_invalid`: the backend attempted to send a malformed
  notification payload.
- `notification_provider_unavailable`: FCM token signing or provider access
  failed.
- `notification_delivery_failed`: reserved for future delivery failures that
  must escape the provider boundary.

Per-device FCM send failures are counted in the delivery result. Invalid or
revoked tokens may be revoked through the push repository. Provider setup or
access-token failures surface as structured errors with `sourceLayer:
capability`.

Delivery tasks snapshot target device IDs, atomically claim a time-limited
lease before calling FCM, and retain only failed device IDs for retry. This
prevents concurrent business events, scheduler runs, or Admin actions from
sending the same task twice and avoids resending to devices that already
succeeded. An expired lease is recoverable by the retry scheduler.

## Mobile Setup

The Flutter app now depends on:

- `firebase_core`
- `firebase_messaging`
- `flutter_local_notifications`
- `flutter_timezone` and `timezone`, for the device time zone of the local
  daily reading plan reminder

The canonical setup path for this repository is:

```sh
cd apps/mobile
flutterfire configure
```

This generates `lib/firebase_options.dart`. Commit that generated file to the
repository. The app initializes Firebase from Dart options for remote push and
reports a setup error until `firebase_options.dart` is replaced with generated
values. The native notification permission control remains available without
it.

### Android

Required manual steps:

1. Add the Firebase Android app in your Firebase project.
2. Run `flutterfire configure` from `apps/mobile`.
3. Make sure the Android application ID and Firebase app match.

The repo already includes the Android 13 notification permission in
`AndroidManifest.xml`. It also declares what `flutter_local_notifications`
needs for scheduled local notifications (the daily reading plan reminder):
`RECEIVE_BOOT_COMPLETED`, `ScheduledNotificationReceiver`, and
`ScheduledNotificationBootReceiver` for boot and App updates. The reminder
uses inexact alarms, so the App asks for no exact-alarm permission.

Every Android notification uses the launcher's monochrome layer,
`@drawable/ic_launcher_monochrome`, as its status-bar icon, never the
adaptive `@mipmap/ic_launcher` (a blob, and Android 8.0 fails to post it):
the plugin default (`LocalNotifications.androidIcon`), the reading plan
reminder, foreground pushes (`PushLocalNotificationPresenter.androidIcon`),
background pushes (the
`com.google.firebase.messaging.default_notification_icon` manifest
meta-data) and the media notification (`AudioServiceConfig` in
`main.dart`). `res/raw/keep.xml` keeps it in release builds.

### iOS

Required manual steps:

1. Add the Firebase iOS app in your Firebase project.
2. Run `flutterfire configure` from `apps/mobile`.
3. Enable `Push Notifications` capability in Xcode.
4. Enable `Background Modes -> Remote notifications`.
5. Upload an APNs auth key or certificate in Firebase Cloud Messaging.

The repo already includes `remote-notification` in `UIBackgroundModes`.

### FlutterFire CLI

Typical setup:

```sh
dart pub global activate flutterfire_cli
flutterfire configure
```

If your app uses multiple Firebase projects or flavors later, keep one
generated options file per environment strategy and make environment selection
explicit.

## API Surface

Member-authenticated routes:

- `PATCH /v1/member/preferences/notifications`
- `PUT /v1/member/devices/push-token`
- `POST /v1/member/devices/push-token/revoke`
- `GET /v1/member/notifications?limit=50`
- `PATCH /v1/member/notifications/:notificationId/read`
- `PATCH /v1/member/notifications/read-all`
- `PATCH /v1/member/notifications/archive-all`
- `PATCH /v1/member/notifications/:notificationId/archive`

Public App routes:

- `PUT /v1/app/devices/push-token`
- `POST /v1/app/devices/push-token/revoke`

Public App routes do not require authentication. They register a device token
for `public` audience push only and do not create a server-backed inbox.

The mobile App does not expose user-facing category switches. The member
preference endpoint remains a backend delivery filter for explicit preference
keys; user-facing notification permission and categories are managed by the
native Android/iOS notification settings.

Admin-authenticated routes:

- `GET /v1/admin/notifications/deliveries`
- `POST /v1/admin/notifications/deliveries/retry-due`
- `POST /v1/admin/notifications/deliveries/:taskId/retry`
- `POST /v1/admin/notifications/deliveries/:taskId/cancel`

The delivery list cursor is a stable composite cursor naming the page's last
task by creation time (stored in whole milliseconds) and id. Admin clients
pass the returned `nextCursor` back unchanged rather than treating it as a
date.

## Delivery Trigger

Implemented business triggers:

- `POST /v1/admin/sermons/:sermonId/publish`
- `PATCH /v1/admin/sermons/:sermonId` when status transitions to `published`
- `POST /v1/admin/life-posts/:postId/publish` with `notifyApp: true`
- `POST /v1/admin/prayer-requests/:requestId/approve` with `notifyApp: true`

The backend resolves an explicit notification audience before it sends:

- `public` sends to active guest devices and opted-in active member devices.
- `members` sends only to opted-in active member devices.
- `member_specific` is reserved for targeted member notifications and requires
  explicit recipient user IDs.

Current trigger mapping:

- `sermon_published` uses `notificationSettings.sermonPublished` and `public`
  audience.
- `life_post_published` uses `notificationSettings.lifePostPublished` and an
  audience derived from the Life post visibility.
- `weekly_bulletin_published` uses `notificationSettings.weeklyBulletin` for
  Life post types `weekly_bulletin` and `sunday`; audience follows visibility.
- `prayer_update_published` uses `notificationSettings.prayerUpdates` and
  `members` audience.

Every push names its `type` from `notificationTypeSchema`
(`packages/api_contracts/src/push.ts`): `sermon_published`,
`life_post_published`, `weekly_bulletin_published` or
`prayer_update_published`; the backend cannot send another. Sermon publish
notifications include `route: /sermons/{sermonId}` and data key `sermonId`.
Life publish and weekly bulletin notifications include
`route: /life/posts/{postId}` and data keys `lifePostId`, `targetType`, and
`targetId`. The App builds the screen it opens from the type and these ids;
`route` is a hint it accepts only for one of its own screens.

Every push also carries `recipientAccount` in its data: `guest` for a guest
registration, `member:<userId>` for a member's. The FCM provider writes it per
device, after the message data, so no business key can override it
(`pushRecipientAccountDataKey` and `pushDeliveryDataSchema` in
`packages/api_contracts/src/push.ts`). The App keeps a push in its local inbox
only for that account.

A member's push also carries `inboxItemId`: the id of that member's backend
inbox item for the event (`pushInboxItemIdDataKey`). A guest's push never
carries one (`pushDeliveryDataSchema` refuses it), and the provider drops the
key from message data, so only the delivery names an item. The backend writes
every locale's inbox message and member items before it sends any push, and
looks the item up at each delivery, a retry included, across every locale's
message of the event: a member's one item lives in the message of their inbox
locale, which can differ from a device's push locale. Members get pushes only
when their inbox item is created (same active and preference filter), so every
member push names one.

A tap on a member's push, from the system tray (a cold start or while the App
runs) or on the banner shown while the App was open, marks that item read
(`PATCH /v1/member/notifications/:notificationId/read`) once the session is
restored, and only when the push was sent to the member signed in now: another
account's push marks nothing. The tap opens its screen whatever happens. A
failure is reported once; a mark that got no answer (no response, a timeout, a
server failure) is kept on the device under that member's account, also across
App restarts (`PushTapReadQueue`), and sent again with that member's session
before their next inbox sync, up to the first that again gets no answer. A mark the backend refuses is dropped, and so is
one still unsent 30 days after the tap. The inbox shows the item read as soon
as the backend confirms, without a sync, also over an inbox read that started
before the mark (`PushTapReads`).

Prayer push payloads must remain generic. They may route members to `/life`, but
must not include private prayer text or pastoral moderation details.

The same business event also creates a canonical `notification_messages` row and
per-member `member_notification_items` rows for active members whose matching
preference is enabled. Push delivery tasks keep the same `messageId`, so App
inbox sync, delivery status, and future Admin operations can reference one
notification source of truth.

## Known Limits

- Guest devices receive only public push and do not have a backend inbox.
- The mobile inbox is partitioned by the active member session. Signing out or
  switching accounts clears the previous remote projection immediately and
  ignores any response that completes for the previous session.
- `member_specific` audience is present in the contract but is not used by the
  current sermon, Life, weekly bulletin, or prayer triggers.
- The App notification center keeps local foreground/opened FCM messages as
  the guest inbox and, until a member's first backend sync succeeds, a
  read-only fallback for backend sync failures (nothing in it can be marked
  read or cleared until the backend inbox is back). Each one is kept under its
  `recipientAccount`, and only while the device is registered to that
  account: a member's push opened from the system tray after sign-out or an
  account switch routes to its screen but is not kept. Guests see only guest
  pushes, and a member's local pushes are deleted when the member signs
  out.
- A tapped member push whose backend mark got no answer is sent again only
  before that member's next inbox sync on this device (when the Mine tab or
  the notification center shows their inbox). Until then the item stays
  unread on the backend and on the member's other devices, and for good if
  that member does not sync on this device within 30 days of the tap.
- APNs credentials are still a manual setup step.
- `ios/Runner/AppDelegate.swift` does not set
  `UNUserNotificationCenter.current().delegate`, which the
  `flutter_local_notifications` README's iOS setup asks for. Scheduled local
  notifications such as the daily reading plan reminder are delivered while
  the App is in the background; whether they show while the App is open, and
  whether a tap on one reaches the App, has not been checked on a device.
- The repository includes a placeholder `lib/firebase_options.dart`; it must be
  replaced by generated FlutterFire configuration before production push works.
