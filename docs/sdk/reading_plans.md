# Reading Plans SDK

This document covers reading plan assignments, day check-ins and their
offline queue, the plan progress every screen shows, the Bible reader's plan
banner, and the daily reading plan reminder. Bible text, the reader and
reading aloud are in [Bible SDK](bible.md), including which reading counts
as the member's own (`BibleReadingSource`).

## Mobile Files

- Reading plan actions (start, status, day check-in with offline queue, queue
  flush, history paging):
  `apps/mobile/lib/features/reading_plans/application/reading_plan_actions.dart`
- Reading plan check-in queue:
  `apps/mobile/lib/features/reading_plans/data/reading_plan_checkin_queue.dart`; its
  final-rejection and already-recorded rules (a completed assignment has the
  day) in
  `apps/mobile/lib/features/reading_plans/data/reading_plan_checkin_outcome.dart`.
  `ReadingPlanActions.flushPendingCheckins` runs one flush per account at a
  time; a call with the same identity joins it. A call after the member
  signed in again (a new token) waits for that flush, whose token may be
  revoked, then sends what it left with the new token. `completeDay` queues
  a day for the account of the identity it sent the day with.
- Plan progress every screen shows (Study bento, plan detail and history,
  My reading plans, Mine, the Bible reader banner):
  `apps/mobile/lib/features/reading_plans/application/reading_plan_progress.dart`.
  `queuedReadingPlanDaysProvider` follows the queue's `changes` stream for
  the settled account; `readingPlanProgressProvider` adds those days to the
  server's; `readingPlanDayStateProvider` gives the reader's day state.
- Queued check-in sending at App start, account change and foreground:
  `apps/mobile/lib/features/reading_plans/application/reading_plan_checkin_sync.dart`
- Rejected check-in notice (per account, shown once by the reading plans page):
  `apps/mobile/lib/features/reading_plans/application/reading_plan_checkin_notice.dart`
- Daily reading plan reminder: state and scheduling in
  `apps/mobile/lib/features/reading_plans/application/reading_plan_reminder_controller.dart`,
  the device preference keys in
  `apps/mobile/lib/features/reading_plans/data/reading_plan_reminder_repository.dart`,
  the local notification scheduler in
  `apps/mobile/lib/features/reading_plans/data/reading_plan_reminder_service.dart`, and
  the settings model in
  `apps/mobile/lib/features/reading_plans/domain/reading_plan_reminder_settings.dart`.
  The reminder is a device setting, not per account.
  - The scheduler calls `zonedSchedule` with `DateTimeComponents.time` at the
    next chosen hour:minute in the device's IANA time zone (today while still
    ahead, otherwise tomorrow; a day whose clock skips that time for
    daylight saving is passed over, so the plugin gets the chosen hour and
    minute). It uses `AndroidScheduleMode.inexactAllowWhileIdle`: no
    exact-alarm permission.
  - iOS repeats a calendar trigger for that hour and minute in that zone, so
    it keeps the wall-clock time across daylight-saving changes. Android
    (plugin 21.0.0) works out each next date itself, from today, and stores
    the local time it lands on. A time outside the skipped hour keeps its
    wall-clock time; a chosen time inside the hour the spring change skips
    (02:00-02:59 in the US) fires an hour late on that day and every day
    after, until the next reschedule (App start or return to the
    foreground).
  - The device zone comes from
    `apps/mobile/lib/core/platform/device_time_zone.dart` (`flutter_timezone`
    plus the full `timezone` database, because iOS still reports older names
    such as `Asia/Calcutta`). An unknown zone is reported and the reminder is
    scheduled from the device clock in UTC; after a daylight-saving change it
    is then an hour off every day until the next reschedule (App start or
    return to the foreground).
  - The scheduler never calls the plugin's `initialize`: the plugin is one
    object per App, and `LocalNotifications`
    (`apps/mobile/lib/core/platform/local_notifications.dart`) initializes it
    at App start, without Firebase, and owns the tap handler. The
    reminder's payload is `/mine/reading-plans`; a tap on it, also one that
    launched the App, opens My reading plans through `NotificationOpener`
    (see `docs/sdk/notifications_opening.md`). Each notification names its own
    Android icon and iOS presentation. The Android status-bar icon is the launcher's monochrome
    layer, `@drawable/ic_launcher_monochrome`, not the adaptive
    `@mipmap/ic_launcher`; `android/app/src/main/res/raw/keep.xml` keeps it
    through release resource shrinking.
  - `ReadingPlanReminderController.rescheduleIfEnabled` runs at App start
    (`WalkWithApp`, after the first frame), on each return to the foreground
    and when the device language changes (`didChangeLocales`). A reminder
    that is on is scheduled again, which brings back a schedule the device
    dropped and picks up the current time zone and language, also for a
    member who travels without a cold start; one that is off is left alone.
    Failures are reported only.
  - Scheduling takes several platform calls (the Android channel, the device
    zone, `zonedSchedule`) and cancelling one, so calls that overlap could
    land out of order. The controller runs every schedule and cancel one at
    a time, in the order they were asked for, and each reads the settings
    when its turn comes. A reschedule still running when the member turns
    the reminder off or picks a new time therefore cannot land after that
    choice; the device keeps the last one. Scheduling the same notification
    id replaces it.
  - The controller resolves the notification title and body itself, in the
    language the App shows, through `appLocalizationsResolverProvider`
    (`apps/mobile/lib/core/platform/platform_localizations.dart`); the card
    passes no strings.
  - Every schedule first reads the notification permission from
    `notificationPermissionProvider` (`NotificationPermissionController`,
    owned by `features/notifications`; see `notifications.md`). While the
    system does not show this App's notifications (never asked, refused, or
    switched off) nothing is scheduled: iOS refuses `zonedSchedule` and
    Android drops the notification. The card reads
    `NotificationPermissionState.blocksNotifications` from the same provider
    and says notifications are off; nothing is reported, as it is the
    member's choice, not a failure. The card's "Turn on notifications" calls
    the controller's `allow`, the Mine switch's action: the system prompt
    while the App never asked, otherwise the App's notification settings. A
    failure shows `notificationPermissionActionError` on the card. The
    reminder controller listens to the permission, so notifications allowed
    on any screen or in the system settings schedule a reminder that is on.
- Reading plan repository: `apps/mobile/lib/features/reading_plans/data/reading_plan_repository.dart`
- Reading plan read providers (published plans, assignment lists and history,
  assignment detail, plan days) and the identity they read with:
  `apps/mobile/lib/features/reading_plans/application/reading_plan_providers.dart`
- Reading plan DTOs: `apps/mobile/lib/features/reading_plans/data/dto/reading_plan_dto.dart`
- Reading plan assignments DTOs: `apps/mobile/lib/features/reading_plans/data/dto/reading_plan_assignment_dto.dart`
- Reading plan envelope parser: `apps/mobile/lib/features/reading_plans/data/dto/reading_plan_envelope.dart`
- Reading plan JSON contract reader: `apps/mobile/lib/features/reading_plans/data/dto/reading_plan_json_reader.dart`
- Reading plan Study UI: `apps/mobile/lib/features/study/presentation/widgets/study_reading_plan_tile.dart`
  in the Study bento, over `studyReadingPlansProvider` (`application/study_reading_plans_provider.dart`):
  `not_started`/`active` assignments only, and a failed load shows a retry, never "Find plans". Plans already loaded stay through a refresh that fails.
- Reading plan Mine summary: `apps/mobile/lib/features/mine/presentation/widgets/mine_reading_plan_card.dart`
- Reading plan current/history page: `apps/mobile/lib/features/reading_plans/presentation/my_reading_plans_page.dart`

## Backend and Contracts

- Reading plan routes: `backend/src/modules/reading-plans/`
- Admin Reading Plans page: `apps/admin_web/src/features/reading-plans/pages/ReadingPlansPage.vue`
- Admin Reading Plans API helper: `apps/admin_web/src/core/api/reading_plans.ts`

## SDK Rules

- Reading plans are backend-owned, but plan days store scripture references only: `bookId`, `chapter`, `startVerse`, `endVerse`, and `referenceLabel`.
- New reading plans start as draft. Backend publication requires every day from
  `1..durationDays`; day edits are accepted only while draft or paused, and
  published/archived content cannot be edited in place.
- After the first assignment, Backend locks plan days, duration, visibility,
  and locale. Progress writes require a published plan and an assignment that
  is not paused or abandoned.
- Reading plan progress may use member auth or `X-External-User-Id`; giving, profile, annual statement, and pastoral care must not use external id authorization.
- A day check-in that cannot be sent waits in a queue partitioned by account
  (`guest` or `member:<id>`) and is only sent with that account's identity: at
  App start, when the account changes, when the App returns to the
  foreground, and when the reading plans page opens or refreshes. Guests and
  members behave the same. The queue lives in the `SharedPreferences` created
  in `main.dart`; there is no in-memory fallback. Each entry stores the day
  status as its wire name; an entry that does not parse is dropped on its own
  and the rest of the queue is kept.
- A queued check-in leaves the queue when the server accepts it or rejects it
  for good: not found (assignment, plan or day), validation failure,
  permission denied, or state conflict (plan or assignment paused, completed,
  abandoned or archived). No response, 408, 429, 5xx, errors marked
  retryable, authentication required, `reading_plan_user_required` and
  non-API errors keep it queued. The flush result reports how many were sent
  and which were rejected.
- A final rejection refreshes the assignment lists so the day shows the
  server state, and leaves a one-time notice for that account, kept in
  application state (flushes run with no screen open) until the reading
  plans page shows it; never to another account or while one loads.
- Completing a day does not queue a final rejection: the action refreshes the
  plans and the screen shows the error. The plan detail sheet and the reader
  banner share `checkInReadingPlanDay`: no message when the server records
  the day (it shows completed), "saved offline" when it is queued, and the
  action's error (`readingPlanActionErrorMessage`) otherwise.
- A plan's completed days are the server's completed days plus the current
  account's days waiting in the queue, read through
  `readingPlanProgressProvider`; no screen counts `assignment.progress` on
  its own or keeps its own "completed" flag. The queue notifies on every
  write, so a day queued, sent or rejected shows everywhere at once. The
  reader route carries no completion: its `ReadingPlanDayBanner` (owned by
  reading_plans) reads `readingPlanDayStateProvider` (open assignments, then
  history once the last day completed the plan) and takes no check-in while
  the plans load or the plan is paused or ended. When the list it needs
  failed to load, also a reload that kept an older list (the history kept
  from before the last day lacks the plan it completed), the day is
  `failed`: the banner says the plans failed to load and offers the detail
  sheet's retry (the session again if its restore failed, then both lists);
  a load Riverpod retries still shows loading. The plan detail sheet finds
  its assignment the same way (`readingPlanDetailAssignmentProvider`), so
  after the last day it shows the plan completed instead of offering Start.
- Starting a plan or changing its status refreshes the assignment lists when
  the server refuses it as out of date (`nextAction: refresh`). The screens
  word failures through `readingPlanActionErrorMessage`: a plan that takes no
  check-ins now (`reading_plan_progress_closed`) or that changed meanwhile
  (`reading_plan_assignment_transition_invalid`, `nextAction: refresh`) says
  so instead of "try again"; other server refusals show `userMessage`.
- Reading plan list visibility is based on authenticated member identity, not on
  the mere presence of `X-External-User-Id`; external installations can list
  public plans only.
- App rendering and TTS for a reading plan must resolve those references against local Bible assets.
- Study opens reading plan references through the existing local Bible reader route; it does not request Bible text from the reading plan API.
- Mine owns the independent published-plan discovery surface and joins a selected template through the reading-plan repository; Study renders only in-progress (`not_started`/`active`) personal assignments, and paused ones stay in My reading plans.
- `listPublishedPlans` follows `nextCursor` through every page (`readEveryListPage`, `core/api/list_pages.dart`), so discovery offers every published plan; populated and empty discovery states stay refreshable.
- Mine reads active and historical reading-plan assignments by `scope`; completion state, attempt number, snapshots, `completedAt`, and `endedAt` remain backend-owned.
- Completed and abandoned assignments are immutable. Restarting a plan calls the self-assignment endpoint and receives a new attempt; clients never reset historical progress locally.
- Assignment `status` is the `ReadingPlanAssignmentStatus` enum (see `contract_enums.md`). Pause and resume follow the `canPause` and `canResume` getters, which match the backend transitions, and the status write serializes from the enum.
- Plan `status` and `visibility`, day progress `status`, and assignment
  `userType` and `sourceType` are enums too (`reading-plans.ts`).
  `ReadingPlan.isPublished` and `ReadingPlanDayProgress.isCompleted` own those
  checks; `updateDayProgress` takes a `ReadingPlanDayProgressStatus`, and the
  published-plan query serializes its status through the wire.
- Mine consumes `nextCursor` to load older attempts, passing it back unchanged
  (it names the last plan of the page, not an offset), and uses detail
  `canRestart` instead of assuming every historical template can be restarted.
- Reading plan response envelopes and DTO fields are parsed strictly. Missing or
  mistyped required fields, unknown enums, invalid dates, and malformed nested
  references/progress throw `FormatException`; repositories must not replace
  them with empty collections, fallback status values, or partial rows.
- Study, detail, and Mine surfaces must render a retryable error when assignment
  parsing fails. Until canonical assignment state loads, start/read/complete
  actions remain unavailable.
- Plans, assignment lists, and history are `MemberScoped` values tagged with
  the account (guest included) they were read for. Screens read them with
  `memberStateFor`: a refresh that fails keeps the lists, and another account
  never sees them. Day actions still need a settled assignment list.
- Reading plan assignment `sourceType/sourceId` is currently attribution on a
  concrete user assignment; it does not expand group, course, or discipleship
  membership.
- Member assignments are accepted only for an existing member. Self-assignment
  is idempotent by plan and user, including concurrent duplicate requests.

## Documentation Linkage

If reading plan SDK behavior changes, update:

- `docs/sdk/reading_plans.md`
- `docs/features/reading_plan.md`
- `docs/api.md` for reading plan endpoints
