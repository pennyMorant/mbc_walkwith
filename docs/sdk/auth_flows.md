# Auth Flows SDK

The member sign-in, registration and password recovery flows. Who owns the
session, how the App reads the current member and the token rules are in the
[Auth SDK](auth.md).

## Sign-in flow

1. User enters an email locally and then enters a password on a separate route; the email step never probes the backend.
2. `MemberSessionRepository.login()` calls `POST /v1/member/auth/login`.
3. Backend verifies the member password hash and active member status.
4. Backend returns access token and member profile for active members.
5. `MemberSessionRepository` persists the token and offline profile view in secure storage, and `MemberSessionNotifier` adopts the issued session.
6. Feature repositories receive `MemberSession?` when they need member context; providers and actions take it from `currentMemberProvider` or `currentIdentityProvider`.

## Registration flow

1. App reads public settings and shows registration only when `member.registrationMode` reads as `open` (`MemberRegistrationMode`): like the backend's `getRegistrationSettings`, every value but `closed` and `admin_only` is open. `GET /v1/settings/public` is a backend whitelist for App-safe church, feature, legal, and member registration keys; it must not expose `publicLanding.*` or other Admin-only settings.
2. `MemberSessionRepository.register()` calls `POST /v1/member/auth/register` with email and password. Display name can be completed later in profile.
3. If `member.requireEmailVerification` is true, backend returns a code challenge and the sheet continues to code verification. An email gets at most five registration codes an hour, then `429 member_auth_rate_limit_exceeded`; a code whose email could not be sent does not count.
4. If email verification is disabled, backend creates the member and password credential immediately, then either returns a signed-in session or a pending-approval profile.
5. Registration settings are owned by backend/admin settings, not by hard-coded App flags.
6. If email verification and admin approval are both enabled, `verifyCode()` returns pending approval after a valid code instead of treating the member as signed in.
7. Direct registration commits member, profile, and password atomically. Verification locks and consumes the challenge in the same transaction that creates the account, so concurrent verification cannot create duplicates.
8. Verification code HMAC comparison and failed-attempt increments also run inside that locked repository transaction. Clients receive the same generic invalid-code error after the limit and cannot infer transaction details.
9. Public settings loading is fail-closed: a network or contract failure hides registration and other backend-owned feature entries instead of falling back to development defaults. Mock mode may still use `AppSettings.defaults`.

## Firebase federated sign-in

1. The App authenticates with Google or Apple through Firebase Auth and obtains a short-lived ID token.
2. `MemberSessionRepository.signInWithFirebase()` sends only that token to `POST /v1/member/auth/firebase`.
3. The backend Firebase Admin adapter verifies signature, revocation, `google.com`/`apple.com` provider, and verified email.
4. The auth repository atomically resolves `provider + providerSubject`, links a verified email to an existing member, or creates a member when registration is open. Linking a member whose email nobody had proved clears its password and sessions and unlinks its push devices ([Member Auth](../features/member_auth.md)).
5. The backend returns its own `MemberAuthSession`; the Firebase credential is never persisted by the App repository.
6. New federated members honor `member.requireAdminApproval`. Existing linked members may sign in while public registration is closed.
7. A second subject for the same member/provider is an identity conflict and must not be auto-merged.
8. `FirebaseAppInitializer` is shared by member auth and push notifications so concurrent features cannot initialize the default Firebase app twice.

## Email code rules

- The App must not use email codes as the normal member login path.
- `verifyCode()` is for registration email verification and must not bypass password login.
- `verifyCode()` and `confirmPasswordReset()` refuse a code longer than the
  contract's 12 (trimmed, UTF-16) before sending (`memberAuthCodeLimit`,
  [Errors](errors.md#app-form-text-limits)); the page asks to shorten it.
- Password hashes stay on the backend. The App never stores or receives password hashes.
- Existing, passwordless, and unknown emails use generic auth failures without email evidence; clients must not branch on account existence.
- Concurrent Admin member create/update email conflicts are normalized by the backend to `member_email_conflict`; Admin clients must not depend on database error text.

## Password recovery

1. `requestPasswordReset()` calls `POST /v1/member/auth/password-reset/request` and receives an opaque challenge.
2. The backend answers every valid email alike, repeated requests included; it only delivers email for active accounts with a password credential. After `resendAfterSeconds`, or once the guesses are used up, asking again replaces the challenge and sends a new code, at most five an hour (then `429`). The answer comes before the email is sent and never reports a failed one: the person asks again, and the same challenge gets a new code.
3. `confirmPasswordReset()` calls `POST /v1/member/auth/password-reset/confirm` with the challenge, code and new password.
4. The backend atomically consumes the challenge, updates the password hash, revokes all prior member sessions and turns the member's push devices into guest devices ([Notification Registration SDK](notifications_registration.md)).

Self profile updates are in [Member Profile SDK](member_profile.md).
