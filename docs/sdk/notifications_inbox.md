# Notification Inbox SDK

How the mobile notification center shows a member's backend inbox or the
pushes kept on this device, and which account those pushes belong to.
Permission, delivery and Admin rules stay in the
[Notifications SDK](notifications.md).

## Rules

- App notification center uses the backend member inbox API when a member
  session exists. It keeps local-device storage for foreground messages and
  messages opened from FCM (including the cold-start initial message) as the
  guest inbox and a member error fallback.
- A member's inbox is not remote until the first backend
  inbox arrives: if that sync fails, the member's local pushes show with the
  error, and the next successful sync replaces them. That fallback is
  read-only (`NotificationInboxState.readOnly`): a member's read and cleared
  state lives on the backend, and the device copies are the pushes, not the
  backend items (a copy's data may name its item, `inboxItemId`, but the
  fallback does not mark through it), so mark-read, mark-all-read and clear
  change neither copy (the header disables them) until a sync brings the
  backend inbox back. Tapping a notification
  still opens its screen. Guests change their device inbox at any time.
- Tapping an item opens its screen at once, also during a sync, and marks an
  unread one read in the background: a member's through
  `PushTapReads.markTapped`, as a tapped push, a guest's in the device copy.
  A failure is reported, not shown.
- The unread count is the backend's, over the whole inbox; the App loads only
  its first page, so it never counts the loaded items for it. A confirmed read
  takes one off.
- Mark-all-read and clear run one at a time through `NotificationInboxNotifier`'s
  `_mutate`, on the inbox of the account shown
  (`notification_inbox_account.dart` holds that account and the scope that
  drops work an earlier account started).
- The notification center's refresh restores the session again when the
  restore failed (`restoreSessionAgainIfFailed`); the inbox watches the
  session and rebuilds for the restored account.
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
  local write is reported; the push still shows or routes, not kept. A
  foreground push whose banner the local notifications plugin fails to show
  is reported (`showing a push while the App is open`) and stays kept.
- Guests see only guest pushes. A device keeps no other member's
  local pushes (members read the backend inbox):
  `PushNotificationInboxRepository.dropOtherMembersPushes` keeps guest pushes
  and the current account's. `PushNotificationsController` calls it, through
  `switchAccount`, when the session settles on another account (sign-in,
  sign-out, expiry, a retried restore), whether or not a screen shows the
  inbox or the device is registered for pushes; the inbox notifier calls it when it resolves an
  account and when a push arrives for another member while it shows an
  account. Neither awaits the write: a storage failure is reported
  (`reportFailureOf`), never thrown, and the pushes stay under their own
  account until the next drop.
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
  Items live under `push_notification_inbox_items_v2`.
- One `PushNotificationInboxRepository`: the Firebase platform service saves
  pushes; `NotificationOpener`, the inbox notifier and the push controller
  mark, clear or drop them. Each write is on its `changes` stream: a saved
  push (`PushInboxReceived`) reloads the guest list or resyncs the member
  backend inbox (queued once during a sync); one marked read or removed
  (`PushInboxUpdated`) only refreshes the device copies shown.
- A tapped member push's or inbox item's backend item (`PushTapReads`, see the
  [Notification Opening SDK](notifications_opening.md)) shows read as soon as
  the backend confirms the mark: the inbox notifier listens to
  `PushTapReads.changes` and lays the confirmed reads over the backend inbox
  (`NotificationInboxState.withReadAt`), also over a sync that read the inbox
  before the mark, as a backend read never becomes unread again. A mark that
  got no answer (`isTransientFailure`) is kept on the device
  (`PushTapReadQueue`, SharedPreferences key `push_tap_read_queue_v1`) under
  the account the push was sent to, so it outlives the App process, and is
  sent again before that member's next inbox sync (`sendQueued`), only with
  that member's session: another member signing in sends nothing of it. The
  first mark that again gets no answer ends that round, so an offline sync
  waits for one timeout, not one per mark. A
  mark the backend refuses, or whose answer the App cannot read, is dropped,
  and so is a mark still unsent 30 days after its tap
  (`PushTapReadQueue.maxAge`). Only a failure in the App is reported
  (`reportUnlessExpected`). The overlay belongs to one member; marks for
  another member start it over.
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

## Documentation Linkage

If the notification inbox changes, update:

- `docs/sdk/notifications_inbox.md`
- `docs/sdk/notifications.md` when the split between these docs changes
- `docs/push_notifications.md`
- `docs/api.md`
- `docs/privacy_security.md` when device or member data handling changes
