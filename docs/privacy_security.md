# MBC WalkWith Privacy and Security

Status: draft

This app handles spiritual, personal, and financial data. Privacy must be enforced through product design, local storage rules, backend permissions, and audit logs.

## 1. Data Classification

```text
Public:
  Bible text, public sermons, public bulletins, public events.

Personal:
  profile, reading progress, sermon playback progress, bookmarks, highlights,
  device tokens.

Spiritual sensitive:
  prayer requests, private study notes, AI questions, pastoral context.

Financial:
  giving transactions, receipts, annual statements, payment provider IDs.

Admin/security:
  roles, audit logs, webhook events, moderation actions.
```

Public sermon responses exclude internal notes: `reviewMarkdown` is
admin-only even after a sermon is published.

## 2. Access Rules

Public without login:

- Bible reading.
- Public sermons.
- Public announcements.
- Current public bulletin.

Login required:

- Study notes.
- Highlights.
- Cross-device reading and sermon playback sync.
- Prayer requests.
- Giving.
- Statements.
- Notification settings.
- The church directory: people co-workers entered, each shown only after they
  agreed (a parent for a child). Every signed-in member reads it, so new
  accounts wait for approval by default (`member.requireAdminApproval`).
  Photos are private objects and contact details are rate limited
  ([Church Directory](features/church_directory.md)).

Low-sensitivity reading and sermon playback progress may use an installation
`X-External-User-Id` without login. Valid member identity takes precedence when
both identities are present. Progress records are isolated by owner and must
not expose another member or installation's activity.

Role-gated:

- Content publishing.
- Prayer moderation.
- Finance data.
- Admin user management. Co-workers may register themselves only while
  `admin.registrationOpen` is on, and can do nothing until an owner approves.
- Audit logs.

## 3. Local Storage Rules

Use local database for:

- Public content cache.
- Reading progress.
- Notes and highlights.

Personal local data (reading progress, notes, highlights, bookmarks, sermon
playback positions, queued reading plan check-ins) is partitioned by account:
guests share one partition and each member has their own. Another person
signing in on the same device never sees it, and queued check-ins are only sent
with the identity of the account that made them.

Use secure storage for:

- Access token.
- Refresh token.
- Session expiration.
- Cached member profile used only for transient offline recovery.

Use preferences for:

- Font size.
- Theme mode.
- Language.
- Playback speed.

Do not store locally by default:

- Giving history.
- Statement PDFs.
- Private prayer requests.
- Payment payloads.
- Raw AI questions.

## 4. Logging Rules

Never log:

- Auth tokens.
- Payment secrets.
- Giving details.
- Prayer bodies.
- Private note content.
- Full raw AI prompts.
- Query strings, such as member names or emails typed into admin search.

Safe to log:

- Request ID.
- Endpoint path.
- Status code.
- Latency.
- Error code.
- Non-sensitive entity ID where needed.

The backend request log (`backend/src/shared/http/request_logging.ts`) records
the method, the path without its query string, the request id, the status
code and the latency. It records no headers, so no tokens.

## 5. Admin and Audit

Audit-log these actions:

- Admin login.
- Content publish/archive/delete.
- Prayer visibility changes.
- Viewing/exporting giving data.
- Generating annual statements.
- Payment webhook processing failures.
- AI-generated sermon content approval/rejection.

Audit log fields:

```text
id
actor_user_id
action
entity_type
entity_id
metadata_json
created_at
```

A list or export audit row says whether there was a search and how long it
was, never the text, and holds no amounts. Reading audit rows needs
`audit:read`; the before/after detail of a row about money or people also
needs the permission to read that record (`giving:read` for giving), and is
`null` without it.

The logs keep a database error's code, table, column, constraint and
statement parameter, never the refused value or the row
(`backend/src/shared/db/database_error_log.ts`).

## 6. Giving Security

Rules:

- The app never handles raw card numbers.
- The backend creates checkout/payment intents.
- Payment provider webhook is the source of truth.
- Webhook signatures must be verified.
- Webhook processing must be idempotent.
- Financial data requires finance role.
- The donor of a gift is who the website's giving form names; the payer
  name and email Stripe reports are stored separately for finance
  reconciliation, shown only in the admin finance view, and never replace
  the donor.
- Anyone can type any email in the giving form. A member sees a website gift
  only when it is paid and its email is the one they proved to own.
- A donation receipt is read with its Stripe session id, which only the donor's
  browser gets; the answer is never cached and the id is never logged.
- Statement PDFs use private storage and signed URLs.
- Turning giving off (`features.givingEnabled`) stops new checkouts in the
  backend, not only on the website; webhooks still record checkouts already
  started.
- The App keeps a statement PDF only in its temporary directory while the
  member previews, opens or shares it; the next export and sign-out delete
  it.

## 7. Prayer Security

Rules:

- New prayer requests default to private.
- Turning prayer off (`features.prayerEnabled`) stops new prayer requests in
  the backend, not only in the App.
- Visibility must be explicit: private, public, group, members.
- Public prayer requests require admin approval and must never be the default.
- Pastoral/admin access should be limited and audit-logged.
- Deleting or changing visibility should be logged.
- Prayer audit metadata must not contain raw bodies, moderation notes,
  submitter names, email addresses, or admin search text.

## 8. Member Profile Security

Rules:

- Admin member lists return operational summaries, not complete personal
  profiles.
- Phone, address, emergency contacts, and notification preferences require an
  explicit UUID-addressed detail read with `users:read`.
- Member list and detail reads are audit-logged without raw search text or
  personal field values.
- Normal administration uses `inactive` or `blocked`; it must not hard-delete a
  member and cascade away identity, notification, study, ministry, or audit
  history. Only members delete an account, their own: signed in, or with a
  code sent to its email. Gifts and annual statements are kept
  (`docs/features/member_auth.md`).
- Notification audience resolution uses a dedicated eligibility query and must
  not obtain private profile fields through an admin list response.
- Self-profile audit records field presence only; it does not retain address,
  emergency contact, faith/baptism years, or joined-church date values.
- Public register/login errors do not include the submitted email and do not
  distinguish unknown accounts from accounts without credentials.
- App session restoration clears secure state after terminal auth or member
  status failures. Cached identity is allowed only during transient network or
  provider failures.
- Member notification projections are invalidated on every session change;
  in-flight responses from a previous account cannot populate the current App
  inbox.
- Every push names the account it was sent to (`recipientAccount`: `guest`
  or `member:<userId>`, an opaque id, never profile data). A member's push
  also names that member's own backend inbox item (`inboxItemId`, an opaque
  id; never on a guest push), which a tap marks read only when the push was
  sent to the member signed in now, with that member's session; the backend
  marks only the session member's own items. A mark that got no answer
  keeps only that item id and the account key on the device, for at most 30
  days, and is sent only with that account's session. The App keeps a
  push on the device only under that account and only while the device is
  registered to it. Guests never see a member's pushes, including a member's
  push opened from the system tray after sign-out or an account switch; a
  member's local pushes are deleted when the member signs out, and a push
  that arrives while no registration is confirmed (after the session moves
  to another account, before the new registration) is not kept. A member
  registration already under way when the session moves can still land
  and confirm the member until the next registration; a push for that
  member in this window is kept under the member's account, never shown to
  another account, and deleted when the notification center next resolves
  its account or the session settles on another account.
- A password reset, or linking an account whose email nobody had proved, also
  turns the member's push devices into guest devices, in the transaction that
  ends the sessions: they get public pushes only until the member signs in on
  them again. A device whose session only expired stays registered for the
  member until the App runs and the backend rejects its token.
- A password reset or account deletion request answers before its email is
  sent and never reports a failed one, so neither tells whether a member has the email.

## 9. Authentication

First version:

- Guest access for public content.
- Email/password member login.
- Optional registration email verification controlled by backend settings.
- Stronger admin sessions.

Later:

- Passkeys.
- Managed identity provider.
- Device-based session management.

Auth rules:

- Short-lived access token.
- Refresh/session token in secure storage.
- Backend validates all permissions.
- Client-side hiding is not security.

## 10. Retention and Deletion

Retention needs church leadership decisions before production.

Defaults:

- Public sermons and bulletins: retained unless archived.
- Study notes: user controlled.
- Prayer requests: expire/archive policy recommended.
- Church directory: co-workers delete an entry when asked. Deleting an App
  account unlinks and hides the entry; it does not delete it.
- Giving records: follow finance/legal requirements.
- AI logs: minimize and retain briefly unless needed for safety/debugging.
