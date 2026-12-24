# Auth SDK

This document covers member and admin authentication client boundaries.

## Mobile Member Auth

Primary files:

- `apps/mobile/lib/core/identity/member_session_notifier.dart`
- `apps/mobile/lib/core/identity/member_session_repository.dart`
- `apps/mobile/lib/core/identity/member_debug_session.dart`
- `apps/mobile/lib/core/identity/member_session_response_parser.dart`
- `apps/mobile/lib/core/identity/member_session_storage.dart`
- `apps/mobile/lib/core/identity/current_member.dart`
- `apps/mobile/lib/core/identity/current_identity.dart`
- `apps/mobile/lib/core/identity/local_account_key.dart`
- `apps/mobile/lib/core/identity/session_restore_failure.dart`
- `apps/mobile/lib/core/identity/external_user_identity_repository.dart`
- `apps/mobile/lib/features/member_auth/application/member_sign_out_coordinator.dart`
- `apps/mobile/lib/features/member_auth/presentation/`

Session owner:

- `memberSessionProvider` (`MemberSessionNotifier`) is the only in-memory
  owner of the signed-in session. Sign-in, registration, email verification,
  federated sign-in, profile updates, password reset, sign-out, and
  server-side expiry all change the session through it; UI never invalidates
  the provider to pick up a new session.
- `MemberSessionNotifier` adopts the session the backend just issued, so a
  sign-in does not trigger a second `/member/auth/me` restore.
- `ApiClient.rejectedAccessTokens` reports any bearer token the backend
  rejected with `401`. When it is the current token, the notifier clears the
  stored session while it holds that token (a sign-in may have stored a newer
  one) and the App falls back to guest; member pages show their sign-in view.
  A rejection for an earlier token is ignored.
  Credential failures without a bearer token and `403` permission decisions
  never sign the member out, and neither does a `401` or `403` page without
  the backend's error body (a proxy, firewall or captive portal; see
  [Errors and Transport SDK](errors.md)). A backend that cannot check the
  session (its session store or member lookup failing) answers a retryable
  `500`, not a `401`.
- Routes that serve guests as well as members (verse notes, reading plans,
  sermon progress, sermon discussion responses, prayer request submission, and
  the group and course catalogs) treat the bearer token by method. Without a
  token the request runs as a guest. A token the backend rejects is ignored on
  `GET`, so a read returns the guest response and does not sign the member
  out. On a write (`POST`, `PUT`, `PATCH`, `DELETE`) the same token returns the
  member-only `401`, so the write is never stored under the installation's
  guest identity and `rejectedAccessTokens` signs the member out. See
  [API Contract](../api.md) section 3.2.
- `MemberSignOutCoordinator` revokes the device push registration while the
  member token is still valid, then ends the session. Push registration
  follows `memberSessionProvider`, so the device re-registers as a guest
  after sign-out and as the member after sign-in without auth screens
  re-syncing it. Registration calls run in order, so the revoke waits for
  a member upsert already under way, and nothing registers the member
  again between the revoke and the session change (see
  `notifications_registration.md`).
  Once the session ended, or failed to, it deletes annual statement PDFs left
  on the device through `GivingStatementActions.deleteDeviceStatementFiles`
  (see `giving.md`).

Current user:

- Member-scoped data providers and actions resolve who is using the App
  through `core/identity/`; they do not read `memberSessionProvider` with
  `maybeWhen` or `.value`, which treats a session that is still restoring as
  a guest.
- `currentMemberProvider` is the member session for credentials, or `null`
  for a guest. It resolves only after session restore finishes and changes
  only when the access token or member id changes: sign-in, sign-out, account
  switch, or token expiry. Profile edits and the startup profile check do not
  refetch member data. A failed restore is an error, never a silent guest,
  and the stored session is kept: secure storage that cannot be read, for
  example while the device is locked (`StoredSessionUnreadable`, reported),
  or a stored token without a cached profile while the backend cannot be
  reached. Riverpod does not retry it (`retry: null`): while it retries, the
  session reads as loading and screens would spin instead of showing the
  error. The App restores again when it resumes. Its session can carry an
  older profile; widgets that show the profile watch `memberSessionProvider`.
- `currentIdentityProvider` adds this installation's external user id and the
  account key (`CurrentIdentity`, equal when account key, external user id and
  token match). Features that also identify guests by device build their own
  identity types from it: reading plans, church verse notes, sermon progress,
  sermon discussion responses, and newcomer submissions. Providers that need
  only member credentials use `currentMemberProvider` and do not depend on the
  external user id.
- Member-only actions resolve the member when the person acts, not when the
  screen was built: `requireCurrentMember(ref)` awaits
  `currentMemberProvider` and throws `MemberSignInRequired` for a guest
  (care requests, life post read and event actions, group applications,
  course enrollment, serving responses, giving checkout, annual statement
  export). Actions that also serve guests await `currentMemberProvider` or
  `currentIdentityProvider` themselves (prayer requests, reading plans,
  sermon discussion responses). Screens watch `currentMemberProvider` only
  to choose guest or member controls, show a loading or disabled state
  while it loads, and do not hand a session to actions.
- Data that waits on `currentMemberProvider` fails with a failed restore,
  public content included, and retrying that data alone awaits the same
  failed restore again. Retry buttons call
  `retryAfterSessionError(ref, provider)` (`shared/utils/session_retry.dart`),
  which restores the session again when it failed; this includes data that
  waits on `currentIdentityProvider` or `localAccountKeyProvider` (reading
  plans, church notes, reading progress). Pull to refresh calls
  `restoreSessionForRefresh(ref)` first. A retry that reads the account
  right away instead of watching a provider (the sermon player loading the
  saved position) also awaits `restoreSessionForRefresh(ref)` first, since
  providers that `selectAsync` the session keep the old error until the new
  restore answers. Member-only screens show the restore error with a retry
  that calls `restoreSessionAgainIfFailed(ref)`, and show loading while that
  restore runs, so a second tap never starts it over; they never invalidate
  `memberSessionProvider` themselves.
- The session owner reports a failed restore. Code that reports its own
  failures and receives that failure through a provider that waits on the
  session does not report it again: `isFailedSessionRestore(ref, error)`
  recognizes it, as the `ProviderException` Riverpod rethrows whose
  innermost `exception` is the error the session holds. The queued reading
  plan check-in send, which runs on every return to the foreground, skips
  it this way and keeps reporting its other failures.
- `localAccountKeyProvider` (`'guest'` or `'member:<id>'`) partitions local
  data. A read in the same synchronous turn as a sign-in or sign-out still
  sees the previous key, as `currentMemberProvider` does; code that reacts
  to a session change derives the key from the new session.
- While `localAccountKeyProvider` reloads for a sign-in or sign-out, its
  value is still the previous account's key. Synchronous readers use
  `settledAccountKey(...)`, which is null while the key is loading or
  failed, so they never show or act on the previous account's local data
  (reading plan queued days and check-in notice, the recent played sermon,
  the check-in sync that sends once per settled account, Bible TTS verse
  progress). Async code awaits `localAccountKeyProvider.future`.

Current sign-in flow:

1. User enters an email locally and then enters a password on a separate route; the email step never probes the backend.
2. `MemberSessionRepository.login()` calls `POST /v1/member/auth/login`.
3. Backend verifies the member password hash and active member status.
4. Backend returns access token and member profile for active members.
5. `MemberSessionRepository` persists the token and offline profile view in secure storage, and `MemberSessionNotifier` adopts the issued session.
6. Feature repositories receive `MemberSession?` when they need member context; providers and actions take it from `currentMemberProvider` or `currentIdentityProvider`.

Current registration flow:

1. App reads public settings and shows registration only when `member.registrationMode` is `open`. `GET /v1/settings/public` is a backend whitelist for App-safe church, feature, legal, and member registration keys; it must not expose `publicLanding.*` or other Admin-only settings.
2. `MemberSessionRepository.register()` calls `POST /v1/member/auth/register` with email and password. Display name can be completed later in profile.
3. If `member.requireEmailVerification` is true, backend returns a code challenge and the sheet continues to code verification.
4. If email verification is disabled, backend creates the member and password credential immediately, then either returns a signed-in session or a pending-approval profile.
5. Registration settings are owned by backend/admin settings, not by hard-coded App flags.
6. If email verification and admin approval are both enabled, `verifyCode()` returns pending approval after a valid code instead of treating the member as signed in.
7. Direct registration commits member, profile, and password atomically. Verification locks and consumes the challenge in the same transaction that creates the account, so concurrent verification cannot create duplicates.
8. Verification code HMAC comparison and failed-attempt increments also run inside that locked repository transaction. Clients receive the same generic invalid-code error after the limit and cannot infer transaction details.
9. Public settings loading is fail-closed: a network or contract failure hides registration and other backend-owned feature entries instead of falling back to development defaults. Mock mode may still use `AppSettings.defaults`.

Firebase federated sign-in:

1. The App authenticates with Google or Apple through Firebase Auth and obtains a short-lived ID token.
2. `MemberSessionRepository.signInWithFirebase()` sends only that token to `POST /v1/member/auth/firebase`.
3. The backend Firebase Admin adapter verifies signature, revocation, `google.com`/`apple.com` provider, and verified email.
4. The auth repository atomically resolves `provider + providerSubject`, links a verified email to an existing member, or creates a member when registration is open.
5. The backend returns its own `MemberAuthSession`; the Firebase credential is never persisted by the App repository.
6. New federated members honor `member.requireAdminApproval`. Existing linked members may sign in while public registration is closed.
7. A second subject for the same member/provider is an identity conflict and must not be auto-merged.
8. `FirebaseAppInitializer` is shared by member auth and push notifications so concurrent features cannot initialize the default Firebase app twice.

Email code rules:

- The App must not use email codes as the normal member login path.
- `verifyCode()` is for registration email verification and must not bypass password login.
- Password hashes stay on the backend. The App never stores or receives password hashes.
- Existing, passwordless, and unknown emails use generic auth failures without email evidence; clients must not branch on account existence.
- Concurrent Admin member create/update email conflicts are normalized by the backend to `member_email_conflict`; Admin clients must not depend on database error text.

Password recovery:

1. `requestPasswordReset()` calls `POST /v1/member/auth/password-reset/request` and receives an opaque challenge.
2. The backend returns the same public response shape for every valid email input; it only delivers email for active accounts with a password credential.
3. `confirmPasswordReset()` calls `POST /v1/member/auth/password-reset/confirm` with the challenge, code and new password.
4. The backend atomically consumes the challenge, updates the password hash and revokes all prior member sessions.

Self profile updates:

- `PATCH /v1/member/profile` has two App SDK owners on `MemberSessionRepository`: `updateProfile()` for the profile form
  and `MemberAppLocaleUpdate.updateAppLocale` (`core/identity/member_app_locale.dart`) for `appLocale` alone.
- The App may update display name (required), phone, address, faith/baptism years, joined-church date, and emergency contact name and phone (`MemberProfileField`). `MemberProfileActions` refuses, before sending, a blank name, a year outside 1900–2100, a date that is not a real `YYYY-MM-DD`, and a text longer than the contract takes (`checkMemberProfileChanges` and `memberProfileTextLimit`, `features/mine/domain/`); the page only shows the copy for each. The language (`appLocale`) is not a profile form field; it follows the App (see below).
- A profile save sends only the fields the member changed
  (`Map<MemberProfileField, Object?>`, `core/identity/member_profile_field.dart`);
  the request is partial, so the backend keeps every other field and a save
  never writes an older copy back over a field the member did not edit.
  Empty text and a null year clear a field.
- The profile page saves through `MemberProfileActions`
  (`features/mine/application/`), which compares the form with the values it
  was filled from. The form refills when a newer canonical profile arrives
  (the startup check, an admin edit) while it has no unsaved edits; unsaved
  edits are kept and only they are sent.
- The profile page shows the member's group by name, from the member's
  groups, or no group row; never the `fellowshipGroupId`. Mine's group tile
  names it with the same rule (`memberGroupLabel` in
  `mine/presentation/member_group_name.dart`).
- The member's `appLocale` follows the language the App shows
  (`member_app_locale.dart`): it is saved when a member's session settles and
  when the device language changes, once per session and language. The
  backend writes the inbox of a member with no push device in it.
- The App must not update roles, status, finance permissions, group ownership, or admin-only notes.

Rules:

- Do not call member endpoints directly from UI.
- Do not call `MemberSessionRepository` from UI to sign in, sign out, or
  update the profile; use `memberSessionProvider.notifier` or the sign-out
  coordinator so the session owner and push registration stay in step.
- Do not store member tokens outside `MemberSessionRepository`.
- Keep strict auth envelope and status parsing in
  `MemberSessionResponseParser`, including the `{ data: { member } }` answers
  of the session check, profile saves and language saves
  (`memberFromEnvelope`): a malformed answer is a `FormatException`, never a
  `TypeError`. Transport and secure persistence remain owned by
  `MemberSessionRepository`.
- Do not store member profile JSON in SharedPreferences. The cached profile lives in secure storage next to the token.
- Sign-out (after revoking the token when it can) and a session the backend
  ended delete the stored session. When secure storage cannot (a locked
  keychain), the token may be valid (a sign-out offline), so the repository
  remembers the sign-out (`PendingSignOut`, a SharedPreferences flag without
  the token), reported once: the next restore is a guest at once, deletes
  the session again and revokes the token in the background; a delete that
  fails again stays pending. A later sign-in ends it.
- A response that answers after a sign-out or account switch does not store
  its session again: it writes (or, for a terminal verification error,
  clears) only while secure storage still holds its token. Every change to
  the stored session runs in turn through one `memberSessionStorageProvider`
  queue, so a sign-out's delete never lands between that check and the write.
- Other App data providers use `appProviderRetry` (`core/providers/`): only
  a request that may pass on a second try is retried, twice and quickly.
- Startup does not wait for the network. `restoreSession()` returns the stored
  token with its secure cached profile at once (`verified: false`), and the
  notifier then calls `verifySession()` in the background. A stored token
  without a readable profile has nothing to show, so it is verified before
  startup continues, and restore fails with the `ApiError` when the backend
  cannot be reached.
- `verifySession()` clears token and profile for authentication, permission,
  invalid-session, or inactive-member errors; the notifier falls back to
  guest. A transient API failure keeps the cached session, and an unchanged
  profile returns the cached session itself (no rebuild). The notifier adopts
  and stores a changed profile only while the session is still the restored
  one, a save's answer only for the current token and when its `updatedAt` is
  not older than the profile shown (`MemberProfileSaveOrder`; equal times go
  by send order). A save stands when the device fails to store it (reported).
- Missing or malformed required response fields are contract failures, not empty successful sessions.
- Guest mode must remain possible for public content.
- Member-only SDK calls should accept `MemberSession` explicitly.
- App registration UI must reflect backend settings and should not bypass closed or admin-only registration.
- Google/Apple buttons must use the shared federated-auth controller; UI must not call Firebase or `/member/auth/firebase` directly.
- Auth screens show every failure and report the ones the backend did not
  answer with `reportUnlessExpected`, such as a session that could not be
  stored or a Google or Firebase configuration failure; a cancelled provider
  sheet is not reported.
- App input fields for auth/profile must use filled hint-only fields; do not use floating labels.

## Admin Auth

Primary files:

- `apps/admin_web/src/core/api/client.ts`
- `apps/admin_web/src/core/auth/auth_storage.ts`
- Admin auth API helpers under `apps/admin_web/src/core/api/`

Rules:

- Admin pages use `core/api` helpers.
- Token refresh belongs in `ApiClient`.
- Permissions should be read from admin auth state, not hard-coded in pages.
