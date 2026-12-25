# Notification Registration SDK

How the mobile App registers this device for push: what it sends, when it
registers again, the order of registrations and the account each push
names. Permission, delivery and Admin rules stay in the
[Notifications SDK](notifications.md).

## Rules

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
- Guest push registration does not require a member session and may only be used
  for `public` audience push.
- Member-linked push registration requires a member session and is the only path
  that can create server-backed inbox items.
- Firebase configuration must not be assumed in local builds.
- If push is unavailable, device registration remains false and the push error may be surfaced, but the system permission control must remain usable.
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
  so no business key can override it. A member device's data also names that
  member's backend inbox item for the event (`inboxItemId`), which a tap
  marks read (see the [Notification Opening SDK](notifications_opening.md));
  a guest's never does, and message data cannot supply one.

- A password reset, and a Google/Apple link that clears an unproved account,
  turn the member's devices into guest devices in the backend
  (`unlinkMemberDevices`). The App learns of it when its token is rejected and
  registers as a guest, or as the member after the next sign-in. A member
  upsert whose session ended while it ran is revoked again and answers `401`.

## Documentation Linkage

If push registration changes, update:

- `docs/sdk/notifications_registration.md`
- `docs/sdk/notifications.md` when the split between these docs changes
- `docs/push_notifications.md`
- `docs/api.md`
- `docs/privacy_security.md` when device or member data handling changes
