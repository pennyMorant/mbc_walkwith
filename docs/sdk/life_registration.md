# Life Registration SDK

Event registration and check-in on Life posts in the mobile App. Life files,
reads and the content cache stay in the [Life SDK](life.md); messages on
registration screens are in [Life Screens SDK](life_screens.md).

## Rules

- Registration state comes from `registrationSummary`.
- UI should treat `myRegistrationStatus` as the source of truth.
- Which registration controls show comes from the `LifePost` and
  `EventRegistrationSummary` getters (`registrationClosedAt`,
  `registrationPartySizeLimit`, `canRegisterAt`, `canUpdateRegistrationAt`,
  `canCancelRegistration`, `canCheckInRegistration`), which mirror
  `LifeEventRegistrationService`; widgets only render them. The form starts
  from `registrationFormPartySize`: null when the member's party is more than
  the backend now accepts, so the member must choose a party size before
  saving and the App never sends one they did not choose. When the post
  reloads (also with another saved registration, as after a refusal),
  `EventRegistrationPartyChoice.keptFor` keeps a party the member
  picked while it fits and otherwise drops it (Register and Save wait for a
  new pick), and an untouched form follows that starting party, so a party
  that fits again can be sent; a note the member edited stays, an unedited
  one follows the saved note. Only the member's own successful action or
  another post resets the form. A reload that leaves the member's
  registration and party limit as they were (a read receipt, or the old copy
  kept on screen while the post reloads after that action) leaves the form
  and its cursor alone. The over-limit message shows only while
  `registrationPartyOverLimit`. A post without a `registrationSummary` (an
  offline cache copy) shows that spots and the member's registration are
  unavailable offline and offers no action.
- Onsite check-in is an App scan intent; backend validates the QR payload or
  short code, writes `myCheckedInAt`, and sets `myCheckInMethod` to `onsite_qr`.
- Self check-in (`checkInEventRegistration`, `POST .../registration/check-in`,
  method `member_self`, same window rule) stays in the repository because the
  feature allows a self check-in intent (`event_registration.md`), but no
  screen or action calls it yet: onsite events use the QR scan.
- A check-in succeeds only as the response shows it: the returned post's
  `registrationSummary.myRegistrationStatus` is `checked_in` and, for the QR
  scan, the returned `registration` is that post's and `checked_in`. Any other
  200 answer is a `FormatException` (a contract defect, reported), never a
  success screen; like any write answer the App cannot read, it may have been
  committed, so open post details reload and the scan says the check-in could
  not be confirmed and to open the event (`eventCheckInUnconfirmed`).
- Checked-in registrations cannot be edited by members.
- Capacity and deadline enforcement belongs on the backend. A registration
  change or check-in it refuses with `nextAction: refresh` reloads the post's
  projections (`LifePostActions`), so remaining spots stay current; the App
  follows `nextAction` (a member's `event_party_size_invalid` says `refresh`:
  the post's maximum may have been lowered since it loaded). A `retryable`
  failure (no answer, a gateway or server failure) may have taken effect, so
  only that post's detail reloads (offline: the member's last copy) and the
  member sees whether it did before sending again; lists wait for the next
  answer, as my registrations has no offline copy and would turn into an
  error. A registration or change sent again with the same party size and
  (trimmed) note returns the member's registration unchanged, even after the
  deadline, a lowered maximum or a full event, so a retry after a lost
  answer succeeds. A repeat registration with another party size or note is
  refused with `registration_already_exists` (`nextAction: refresh`); only
  `updateEventRegistration` changes a registration. The action throws it as
  `EventRegistrationAlreadyExists` with the reloaded post, whose copy points
  to Save changes only while it can still be changed
  (`canUpdateRegistrationAt`), not once checked in or past the deadline.
- The persistent Life cache (`life.md`) never stores the
  `registrationSummary` (spots taken or member-specific registration state);
  an offline copy has none. Canonical member responses are retained
  in a process-memory cache partitioned by member ID, so a refresh failure after
  register/update/cancel/check-in can reuse the latest response without exposing
  it to another signed-in member. A registration response always replaces the
  cached post; a read or read receipt replaces it only when its request was
  sent after the last registration response for that post arrived, so a slow
  read never brings back the state the member just changed.

## Documentation Linkage

If event registration SDK behavior changes, update:

- `docs/sdk/life_registration.md`
- `docs/features/event_registration.md`
- `docs/sdk/life_screens.md` when registration screen states or messages change
- `docs/api.md`
- `packages/api_contracts/src/life.ts`
