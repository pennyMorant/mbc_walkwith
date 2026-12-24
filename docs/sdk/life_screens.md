# Life Screens SDK

How Life screens in the mobile App are laid out, wait on the member session,
retry, and show the outcome of actions. Repository, DTO and cache rules stay
in the [Life SDK](life.md), registration rules in the
[Life Registration SDK](life_registration.md).

## Layout

- The Life tab (`LifeTab`, `LifeDashboardView`) is, top to bottom: the app
  bar, the weekly bulletin (`LifeSundayHeroStateView`), the ministry hub
  (`LifeMinistryHubGrid`), the pinned This week / Events bar, and the tab's
  feed; on This week a settled guest first sees the newcomer card.
- One card is emphasised: a published weekly bulletin, filled with the
  primary container, the screen's one accent fill (unread blends 12% primary
  over it). Its empty, loading and error states are neutral. The
  four hub tiles (groups, courses, serving, prayer) are equal, on the neutral
  card surface (`tintedCardColor`) with their own coloured icon badge; none
  is focal. The newcomer card is neutral too, and its "I'm new" button stays
  a filled primary button. The week/events bar is the shared
  `Md3ExpressiveBentoTabControllerBar`: its selected item uses the secondary
  container with a bolder label and the `selected` semantics flag, and an
  unread count badge keeps 3:1 contrast against it.
- Text wraps instead of being cut: the empty bulletin text and the hub tile
  titles and subtitles have no line limit. The hub has two columns only
  while every tile title fits on one line in a column (measured with the
  tile's title style and the text scale) and stacks otherwise, and above
  1.45x text as before.
- The app bar (`LifeAppBarActions`) shows, after the title, the check-in
  scan button and then the dates of the week the This week request loads
  (`lifeWeekRangeLabel`: intl `MMMd`/`d` in the App language, such as
  "Dec 20–26", "12月20日–26日", "20–26 dic", across months
  "Dec 27 – Jan 2") on This week, or the month picker on Events. The scan
  button opens `lifeCheckInScan` and keeps the `eventCheckInScanAction`
  tooltip; it shows its short label (`lifeCheckInAction`) only while the
  whole title, the label and the period control fit, measured with the app
  bar's own (clamped) text scaler against the bar width from a
  `LayoutBuilder`, and is the icon alone otherwise.

## Rules

- Every Life retry whose data waits on `currentMemberProvider` calls
  `retryAfterSessionError` (`auth.md`), so a failed session restore recovers:
  the Life tab week and events feeds and Sunday hero, post detail page and
  sheet, my registrations, group and course detail, subpage post feeds and
  group and course lists, the serving, care and member prayer sections, and the
  Mine reading plan card. Public prayer requests do not wait on the session
  and only reload. My serving, serving detail, QR check-in, my groups, my
  courses and the Mine tab's sign-in card show the restore error with the
  shared `SessionRestoreErrorView` (`lib/shared/widgets/`), which says the
  sign-in could not be loaded (`memberSessionRestoreError*`): its retry calls
  `restoreSessionAgainIfFailed`, and it shows loading while that restore runs
  (the current member keeps the old error until then), so a second tap never
  starts the restore over. Serving detail reads its assignment from the
  schedule list (there is no detail endpoint), so its retry reloads
  `servingAssignmentsProvider`. A list that lacks the assignment (removed or
  reassigned since the link was made) makes `servingAssignmentByIdProvider`
  null, not an error: the page says it is no longer on the member's schedule,
  reports nothing, and its reload checks the list again. A Life post the
  backend says is gone or hidden (`lifePostByIdProvider` null, for example
  after a refusal with `event_not_found` reloads it) shows
  `LifePostUnavailableView` on the post page and sheet, with Back instead of
  a retry that cannot help.
  Pull to refresh on the Life tab and the groups, courses, serving and
  prayer pages calls `restoreSessionForRefresh` first:
  after a failed restore it restores the session again instead of refreshing
  data that would await the same failed restore.
- A restoring session is neither guest nor member. QR check-in shows loading
  while it restores, the sign-in prompt only for a settled guest, and on a
  failed restore an error whose retry restores the session again. A camera
  that cannot start replaces the preview (`EventCheckInCameraErrorView`):
  denied camera access offers system settings and a retry, any other failure
  a retry. Camera failures other than denied access are reported, and so is
  the first frame the scanner could not read. The Life
  hub locks serving and offers the newcomer card only for a settled guest.
  My registrations loads nothing until the session settles: a settled guest
  sees `MemberSignInCard`, which sends them to Mine, as my serving does,
  and a failed restore shows the list's error and retry. A member's list
  shows only once loaded for that member (`memberStateFor`), and stays
  through a reload that fails (`life_registration.md`).
  The prayer form shows progress instead of guest or member copy, hides the
  guest name field and keeps submit disabled; the care form keeps its care
  copy and stays disabled.
- Shared screen states name no screen, so one copy fits each screen that
  shows them: `MemberSignInCard` (`memberSignInToViewTitle` and
  `memberSignInToViewBody`, with a `memberSignInAction` button that sends the
  guest to Mine; also the member profile page's guest card, which opens the
  sign-in directly) on the Life groups, courses and serving pages,
  my serving, serving detail and my registrations, and
  `ContentLoadErrorView` (`contentLoadError*`, with its screen's retry) when
  a Life post, my registrations, a course, a group, my groups or courses, or
  a serving schedule fails to load (`lib/shared/widgets/`).
- Registration and QR check-in copy (`event_registration_error_message.dart`,
  `event_check_in_error_message.dart`) maps the stable codes in
  `backend/src/modules/life/event_registration_errors.ts`. A
  `MemberSignInRequired` or a failure with category `authentication_required`
  (`member_auth_required`, `member_session_invalid`, `member_account_inactive`)
  asks to sign in; QR check-in uses `eventCheckInScanSignInRequired`, never the
  registration sign-in copy. A scan refused with `check_in_not_allowed` reads
  `evidence.reason`: `before_window` and `after_window` say check-in has not
  opened or has closed. No answer (`network_request_failed`), an answer
  without the backend's error body (`unexpected_response`) or a `retryable`
  failure asks to try again; `validation_failed` shows the form's own copy
  (`formRequestInvalidError`), never the backend's developer text, and the
  registration, prayer, care, serving availability and newcomer forms report
  it once with `reportFormSubmitFailure` (`errors.md`); any other
  backend failure shows `ApiError.userMessage`, and a failure in the App
  shows generic copy. A change or scan whose answer the App cannot read
  (`FormatException`) may have been recorded: a registration change says it
  could not be confirmed and to check the registration before trying again
  (`eventRegistrationUnconfirmed`), never that it failed; a scan says the
  check-in could not be confirmed and to open the event, not to scan again.
- Form text the request schema caps (`z.string().trim().max(n)`) is checked
  before sending with `RequestTextLimit` (`lib/shared/domain/`), which counts
  the trimmed text in UTF-16 code units as zod does. A text field's
  `maxLength` counts characters, so emoji text can fit the field and still be
  too long: the action throws `RequestTextTooLong` with nothing sent, and the
  screen asks to shorten it (`textTooLongError`) without reporting it. This
  covers the event registration note, the serving availability note, the
  care title and body, the prayer title, body and guest name, the newcomer
  form, the member profile, the sermon discussion response, church verse
  notes and a guest's name on one, the AI study and sermon questions, and
  the emailed verification and password reset codes ([Errors](errors.md#app-form-text-limits)).
  Each limit is a copy of its zod bound:
  `bun run check:mobile-contract-limits`
  (`tools/scripts/check_mobile_contract_limits.mjs`) compares every one, and
  the profile's 1900–2100 year range, with `packages/api_contracts`.
- Life actions (event registration and check-in, group applications, course
  enrollment, serving responses and availability, care, prayer and newcomer
  forms) keep their user-facing message for any failure (a session the
  backend refused shows the screen's sign-in copy, or its generic copy for
  forms guests may send) and report unexpected
  ones with `reportUnlessExpected`, reading the reporter before the first
  `await` (`errors.md`). Screens read every provider an action needs before
  the first `await`, so a scan or form already sent is delivered when the
  screen closes meanwhile. A sheet shows its result inside itself: the post
  detail sheet has its own `ScaffoldMessenger`, and form sheets show a
  failure inline; a SnackBar on the page would sit under the sheet.

## Documentation Linkage

If Life screen behavior changes, update:

- `docs/sdk/life_screens.md`
- `docs/sdk/life.md` when shared Life rules change
- `docs/sdk/life_registration.md` when registration rules change
- `docs/sdk/auth.md` when session restore behavior changes
