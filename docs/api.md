# MBC WalkWith API Contract

Status: active contract
Audience: backend API, admin Web, App and shared SDK maintainers

This document defines the active API contract for MBC WalkWith. The backend,
admin Web and shared API contracts live in this repository; the website and the App
follows [its SDK](../packages/app_sdk/README.md) from its own. Backend services are the source of truth for authorization,
business rules, provider callbacks, payments, event registration, notification
delivery, and audit-sensitive state. Mock or offline data is allowed only behind
explicit local-development boundaries.

Cross-cutting API rules now live in [api_standards.md](api_standards.md).
Use that document as the canonical source for request/response envelopes,
authentication, signing, pagination, idempotency, and webhook verification.

## 1. API Principles

- Use HTTPS and JSON for all app-facing APIs.
- Version every route under `/v1`.
- Keep the App thin: no AI provider keys, payment secrets, or privileged object storage credentials in the client.
- Support guest access for public landing resources, public Bible reading, sermons, and public church life content.
- Require authentication for giving, receipts, member profile, and admin actions. Public verse notes may be submitted by a member session or by an App-generated `external_user_id`; private local study notes remain App-local unless a future sync feature explicitly changes that boundary.
- Treat prayer and giving as sensitive domains with stricter access control and audit logging.
- Generated AI content should be sourced and reviewable. Sermon AI processing output should remain unpublished until reviewed by an authorized admin.

## 1.1 Current API Scope

当前 API 遵守 `/v1`、统一 envelope、结构化错误、权限和审计规则。范围分为会友端、后台端和 provider callback / diagnostic 端：

```text
Member/Public API:
  public landing resources and CTA actions
  sermons search, series, scripture links
  sermon discussion questions
  life posts
  event registration and check-in
  groups and my groups
  courses and my courses
  serving assignments
  prayer requests
  giving funds
  member profile
  newcomer follow-up
  reading plans
  care requests
  notification permission, device tokens, and inbox

Admin API:
  sermon discovery metadata and facets
  life publishing
  event registration and check-in
  group ministry
  course learning
  serving schedule
  prayer moderation
  giving funds
  member profiles
  newcomer follow-up
  reading plans
  pastoral care
  notification jobs
  ministry analytics

Provider callback / diagnostic API:
  scheduled notifications
  notification delivery retries
  analytics snapshot rebuild
  data export generation
```

Routes must not treat App success pages, QR payloads, scheduled jobs, analytics
snapshots, or notification provider callbacks as source of truth. Sermon
discovery currently queries canonical sermon data directly and has no reindex
route or index lifecycle.
Public Web must not hardcode visitor resources such as new-friend actions,
contact links, recurring schedules, public people profiles, map links, social
media, or App download URLs. Those values are
admin-managed settings under the `public_landing` category and are exposed to
the website through `GET /v1/public/landing?locale=...`.
The church address, map link, phone and email are not landing settings: they
live once in the church profile settings (`church.address`, `church.mapUrl`,
`church.contactPhone`, `church.contactEmail`), which the App's About card also
reads. The landing response derives from them, with labels in the requested
locale:

Each fact has exactly one field:

- `service.facts`: only the stored, localized service-time facts.
- `service.actions`: the map link (`id: "church-map"`, `kind: "map"`, subtitle
  the address) when it is set.
- `contact.address`: the plain address, or `""`.
- `contact.links`: the phone (`tel:`) and email (`mailto:`) links, in that
  order and only those set, followed by the stored contact links (social
  media, App stores).

Every action stored in a landing setting is a page-section link
(`kind: "anchor"`, `href` like `#service`) or a web link
(`kind: "external_link"`, `http(s)://`); the backend refuses map, phone and
email actions there with `400 setting_value_invalid`, and the service setting
holds no actions. The Sunday service time is localized copy written per
language in `publicLanding.<locale>.service.facts`, and only there.
The same response projects upcoming public events from canonical Life posts;
Landing settings own only the events section copy and display limit. The
response includes `timeZone` from `church.timezone`; public event dates must be
formatted in that timezone. Empty target-locale schedule or people lists fall
back to the `zh-Hans` source items while retaining localized section copy.
Every independently sortable repeated Landing resource includes the shared
non-negative integer `sort`, defaulting to `0`. The backend returns larger
values first and preserves stored array order for ties. Event `sort` is
projected from the canonical Life post rather than copied into Landing
settings.

Supported locale values across public resources are `en`, `es`, `zh-Hans`, and
`zh-Hant`, defined once as `supportedLocales` in `@mbc/shared-types`; the
contract schemas (`supportedLocaleSchema`, `contentLocaleSchema`,
`aiLocaleSchema`, a member's `appLocale`) are built from it. Client surfaces
should default to the browser or device system locale and fall back to
`zh-Hans` when the system locale is unsupported.

## 1.2 Route And Contract Coverage

Backend routes, shared contract modules, SDK docs, and client entry files are
tracked in code by:

```text
packages/api_contracts/src/route-registry.ts          (types; joins the area files)
packages/api_contracts/src/route_registry_platform.ts  (health, settings, public site, media, sign-in, admin, notifications, AI, translation)
packages/api_contracts/src/route_registry_content.ts   (Bible, reading plans, sermons, prayer)
packages/api_contracts/src/route_registry_community.ts (newcomers, Life, giving, groups, courses, serving, care, members)
```

Run the local static coverage check after adding, deleting, or moving an API
route:

```sh
bun run check:contracts
```

The check verifies:

- every backend route literal is registered in the contract registry
- registered route files exist
- shared contract files exist
- linked SDK docs exist
- linked App/Admin client files exist
- registered route literals are still present in their owner route files

The registry is the compact source for route ownership. This document explains
the API rules and high-risk behavior; feature payload schemas live in
`packages/api_contracts/src/*.ts` and SDK usage rules live in `docs/sdk/*.md`.

## 2. Monorepo Layout

Use this monorepo layout:

```text
mbc_walkwith/
  apps/
    admin_web/                 # Admin web console
    sermon_studio/             # Local sermon processing workstation UI
    user_web/                  # Future member-facing web app
  docs/
    architecture.md
    api.md
  backend/
    src/
      modules/
        admin/
        ai/
        audit/
        bible-knowledge/
        bible-verse-notes/
        care/
        courses/
        giving/
        groups/
        health/
        life/
        media/
        members/
        newcomers/
        notifications/
        prayer/
        public/
        reading-plans/
        sermon-discussion-guides/
        sermons/
        serving/
        settings/
      shared/
        config/
        db/
        http/
        storage/
        security/
    migrations/
    scripts/
    tests/
  packages/
    api_contracts/
    app_sdk/
    shared_types/
    ui_tokens/
  infra/
    docker/
      api.Dockerfile
      web.Dockerfile
      compose.yml
      compose.env.example
      backend.env.example
  tools/
    scripts/
```

The first backend can be a modular monolith. Keep module boundaries strict so the service can be split later if scale or operational needs require it.

## 3. Common Conventions

### 3.1 Base URL

```text
Production: https://api.example.org/v1
Local:      http://localhost:3020/v1
```

The concrete production domain can be decided later.

### 3.2 Headers

Recommended request headers:

```text
Authorization: Bearer <access_token>
Accept-Language: zh-Hans
Content-Type: application/json
X-Client-Platform: ios | android | web | admin
X-Client-Version: 1.0.0
X-Request-Id: <uuid>
X-External-User-Id: ext_<stable_installation_id>
```

`Authorization` is optional for public endpoints and required for private endpoints.

Public endpoints that also identify members (verse notes, reading plans, sermon
progress, sermon discussion responses, prayer request submission, and the group
and course catalogs) treat the bearer token this way:

- No bearer token: the request runs as a guest, identified by
  `X-External-User-Id` where the route uses it.
- A valid token: the request runs as the member.
- A token the backend rejects (invalid, expired, revoked, or an inactive
  member) on `GET`, `HEAD`, or `OPTIONS`: the token is ignored and the response
  is the guest one.
- A rejected token on any other method: `401` with `member_session_invalid` or
  `member_account_inactive`, the same error a member-only route returns. The
  write never runs under the guest identity.

`X-External-User-Id` is an App installation-level external identity used only
for low-sensitivity guest flows such as public verse notes. It must not
authorize giving, annual statements, member profile, admin actions, or private
pastoral data.

### 3.3 IDs

- Database entities should use UUIDs.
- Bible verse IDs can use a stable canonical ID such as `rom.8.28`.
- External provider IDs, such as payment provider transaction IDs, should be stored separately from internal IDs.

### 3.4 Date and Time

- API timestamps should use ISO 8601 UTC strings.
- Display timezone should be handled by the app or user profile.

Example:

```json
{
  "createdAt": "2026-05-10T18:30:00Z"
}
```

### 3.5 Money

Money should be represented in minor units.

```json
{
  "amountCents": 5000,
  "currency": "USD"
}
```

Do not use floating-point numbers for giving amounts.

### 3.6 Success Response Shape

Use a consistent envelope:

```json
{
  "data": {},
  "meta": {}
}
```

For list responses:

```json
{
  "data": {
    "items": [],
    "nextCursor": "2026-05-03T00:00:00.000Z~c17d7bc4-35ec-41fa-a7ff-08103fe1f722"
  },
  "meta": {
    "pagination": {
      "limit": 20,
      "nextCursor": "2026-05-03T00:00:00.000Z~c17d7bc4-35ec-41fa-a7ff-08103fe1f722"
    }
  }
}
```

### 3.7 Error Response Shape

```json
{
  "error": {
    "code": "auth_required",
    "category": "authentication_required",
    "sourceLayer": "surface",
    "message": "Authentication is required.",
    "recoverable": true,
    "retryable": false,
    "evidence": {
      "requestId": "8e9426d7-1b74-4988-a62e-2f58720f5d31"
    },
    "nextAction": "sign_in",
    "details": {}
  },
  "requestId": "8e9426d7-1b74-4988-a62e-2f58720f5d31"
}
```

`category` is one of the closed `apiErrorCategories` in
`packages/api_contracts/src/envelope.ts`; see
[core/error_model.md](core/error_model.md#2-categories).

Common error codes are stable product contracts, not temporary messages. Shared
rules live in [api_standards.md](api_standards.md). Important examples:

```text
bad_request
auth_required
forbidden
not_found
route_not_found
validation_failed
rate_limited
admin_auth_rate_limit_exceeded
anonymous_write_rate_limit_exceeded
event_capacity_full
feature_disabled
statement_not_ready
checkout_session_failed
sermon_not_found
media_missing
object_read_failed
notification_provider_unavailable
internal_error
```

### 3.8 Pagination

Cursor pagination should be the default for growing lists. The rules are in
[api_standards.md §11](api_standards.md#11-pagination): the list order ends
with the row id, `nextCursor` names the last row of the page, the next page
is the rows after it, clients pass the cursor back unchanged, and a
malformed cursor is `400 validation_failed`. Section 11 there names every
list that pages this way.

Request:

```text
GET /v1/sermons?limit=20&cursor=<cursor>
```

Response:

```json
{
  "data": {
    "items": [],
    "nextCursor": null
  },
  "meta": {
    "pagination": {
      "limit": 20,
      "nextCursor": null
    }
  }
}
```

### 3.9 Status Enums

Common content status values:

```text
draft
processing
needs_review
published
archived
failed
```

Common visibility values:

```text
public
members
group
private
```

### 3.10 Public App Settings

```text
GET /v1/settings/public
```

This endpoint returns admin-managed public settings used by App and Web
surfaces. The App About card consumes these keys when present; the address,
map link, phone and email are the same values the public landing response
derives its contact details from (§1.1):

```text
church.name
church.about
church.address
church.mapUrl
church.contactPhone
church.contactEmail
legal.privacyPolicyUrl
legal.termsOfUseUrl
```

Missing optional values are hidden by the App instead of being replaced with
promotional or hard-coded content.

`PATCH /v1/admin/settings/:settingKey` trims the church contact values and
refuses, with `400 setting_value_invalid`, a map link that is not an
`http(s)` URL, a phone number with characters other than digits, spaces and
`+ ( ) . -` (or fewer than three digits), and an email that is not an address.
An empty string clears a value.

The AI configuration is stored as a setting too, but the settings API neither
lists nor changes it (`404 setting_not_found`): it holds encrypted provider
keys and has its own routes and permissions under `/v1/admin/ai`.

```text
GET /v1/admin/settings/completeness
```

Needs `settings:read`. It returns what the public site and the App still lack,
read from the same settings they read (`settingsCompleteness` in
`backend/src/modules/settings/settings_completeness.ts`). Each item has the
`check`, the `locale` (only for a per-language fact, else `null`), the
`surfaces` that show it (`public_web`, `app`), whether it is `complete`, and
the `setting` that holds it, so the admin can open that setting directly:

| `check` | Complete when | Setting returned |
| --- | --- | --- |
| `service_time` (one per locale) | that locale's `publicLanding.<locale>.service` has a non-empty fact | that service setting |
| `church_address` | `church.address` is not empty | `church.address` |
| `church_map_url` | `church.mapUrl` is not empty | `church.mapUrl` |
| `church_contact` | `church.contactPhone` or `church.contactEmail` is not empty | `church.contactPhone` |
| `church_about` | `church.about` is not empty | `church.about` |
| `privacy_policy` | `legal.privacyPolicyUrl` is not empty | `legal.privacyPolicyUrl` |
| `terms_of_use` | `legal.termsOfUseUrl` is not empty | `legal.termsOfUseUrl` |

`features.prayerEnabled` and `features.directoryEnabled` are public settings
too, which the App reads;
`features.givingEnabled` reaches the website as `givingOpen` of the landing
response and `open` of `GET /v1/public/giving`. Turning one off hides the
feature there and makes the backend refuse its member and guest writes with
`409 feature_disabled` (`state_conflict`, `nextAction: refresh`,
`evidence.feature` and `evidence.settingKey`):

| Switch | Refused while off | Unaffected |
| --- | --- | --- |
| `features.prayerEnabled` | `POST /v1/prayer-requests` (guests and members) | prayer reads, including the public prayer wall; admin moderation |
| `features.givingEnabled` | `POST /v1/public/giving/checkout-sessions` | Stripe webhooks (a started checkout is still recorded) and its receipt; giving history, annual statements and their downloads; admin giving |
| `features.directoryEnabled` | `GET /v1/directory`, its households and photos | the member's own entry (`/v1/me/directory`); admin editing |

- A switch is on only when its value is `true`. With no stored row it reads its
  seed default, `true`; any other stored value reads as off.
  `PATCH /v1/admin/settings/:settingKey` refuses a value that is not a boolean
  for a switch (`400 setting_value_invalid`).
- `FeatureSwitches` (`backend/src/modules/settings/feature_switches.ts`) is the
  backend's one owner of the answer. The prayer and giving services ask it
  before writing; routes do not.
- The setting is read on every request, never cached, so an admin's change
  applies to the next request on every backend instance.
- The public prayer wall stays readable while prayer is off: it shows only
  approved public requests, which admins can still hide or archive, and the
  App stops showing it.

## 4. Auth API

The first version should support simple member login without making public content depend on login.

### 4.1 Member Registration Settings

```text
GET /v1/member/auth/registration-settings
```

Response:

```json
{
  "data": {
    "mode": "open",
    "requireEmailVerification": true,
    "requireAdminApproval": true,
    "helpText": ""
  },
  "meta": {}
}
```

The backend/admin settings own these values. App surfaces must not hard-code
whether registration requires email verification.

### 4.2 Register Member

```text
POST /v1/member/auth/register
```

Request:

```json
{
  "email": "member@example.com",
  "password": "MemberPass123!"
}
```

Response when email verification is required:

```json
{
  "data": {
    "status": "pending_email_verification",
    "codeRequest": {
      "accepted": true,
      "challengeId": "7b56a159-0b47-40f2-8149-f4df89af3026",
      "delivery": "email",
      "maskedEmail": "m***@example.com",
      "expiresInSeconds": 600,
      "resendAfterSeconds": 60
    },
    "registrationSettings": {
      "mode": "open",
      "requireEmailVerification": true,
      "requireAdminApproval": true,
      "helpText": ""
    }
  },
  "meta": {}
}
```

Response when email verification is disabled may be `signed_in` with a member
session, or `pending_approval` when admin review is required.

Direct registration creates `users`, `member_profiles`, and the password
credential in one transaction. An existing email returns
`member_registration_unavailable` without email evidence; public clients must
not infer account existence from a specialized conflict payload.

An email gets at most five registration codes an hour; the next request
returns `429 member_auth_rate_limit_exceeded` with `Retry-After`. A code whose
email could not be sent does not count.

### 4.3 Login Member

```text
POST /v1/member/auth/login
```

Request:

```json
{
  "email": "member@example.com",
  "password": "MemberPass123!"
}
```

Response:

```json
{
  "data": {
    "accessToken": "eyJ...",
    "expiresInSeconds": 2592000,
    "member": {
      "id": "4d53f9e8-875b-43c8-996e-5a905623bb15",
      "email": "member@example.com",
      "displayName": "Grace Lee",
      "roles": ["member"],
      "appLocale": "en",
      "fellowshipGroupId": null,
      "notificationSettings": {
        "weeklyBulletin": true,
        "sermonPublished": true,
        "lifePostPublished": true,
        "prayerUpdates": false
      }
    }
  },
  "meta": {}
}
```

Unknown emails and member records without a password both return
`member_credentials_invalid` with no email evidence. A sign-in leaves the
member's sessions on other devices as they are.

### 4.4 Verify Email Code

```text
POST /v1/member/auth/verify-code
```

Request:

```json
{
  "challengeId": "7b56a159-0b47-40f2-8149-f4df89af3026",
  "code": "123456"
}
```

Response:

```json
{
  "data": {
    "accessToken": "eyJ...",
    "expiresInSeconds": 2592000,
    "member": {
      "id": "4d53f9e8-875b-43c8-996e-5a905623bb15",
      "email": "member@example.com",
      "displayName": "Grace Lee",
      "roles": ["member"],
      "appLocale": "en",
      "fellowshipGroupId": null,
      "notificationSettings": {
        "weeklyBulletin": true,
        "sermonPublished": true,
        "lifePostPublished": true,
        "prayerUpdates": false
      }
    }
  },
  "meta": {}
}
```

When the code belongs to a new registration and admin approval is required,
the response can be:

```json
{
  "data": {
    "status": "pending_approval",
    "member": {
      "id": "4d53f9e8-875b-43c8-996e-5a905623bb15",
      "email": "member@example.com",
      "displayName": "Grace Lee",
      "status": "pending",
      "roles": ["member"],
      "appLocale": "en",
      "fellowshipGroupId": null,
      "notificationSettings": {
        "weeklyBulletin": true,
        "sermonPublished": true,
        "lifePostPublished": true,
        "prayerUpdates": false
      }
    },
    "registrationSettings": {
      "mode": "open",
      "requireEmailVerification": true,
      "requireAdminApproval": true,
      "helpText": ""
    }
  },
  "meta": {}
}
```

Verification locks the challenge and consumes it in the same transaction that
creates the member and password credential. Concurrent submissions can complete
only once. A registration-mode rejection does not consume the challenge, and a
verification email delivery failure deletes its undelivered challenge.

A lost password is replaced with a code sent to the member's email:

```text
POST /v1/member/auth/password-reset/request
POST /v1/member/auth/password-reset/confirm
```

`request` takes the `email` and answers with a `challengeId`, the same for a
known and an unknown email. `confirm` takes the `challengeId`, the `code` and
the new password, and ends every session of the member. An email gets five
codes an hour, then `429` with `Retry-After`. See the App SDK (`packages/app_sdk/reference/account.md`).

Members delete their own account, signed in or with a code sent to their
email:

```text
DELETE /v1/member/account
POST   /v1/public/account-deletion/request
POST   /v1/public/account-deletion/confirm
```

`request` takes the `email` and answers as a password reset request does.
`confirm` takes the `challengeId` and the `code`; a wrong or expired one is
`401 member_login_code_invalid`. Without an email provider both answer
`503 member_email_verification_unavailable`. What is deleted and kept is in
`docs/features/member_auth.md`.

### 4.5 Current Member

```text
GET /v1/member/auth/me
```

Response:

```json
{
  "data": {
    "member": {
      "id": "4d53f9e8-875b-43c8-996e-5a905623bb15",
      "email": "member@example.com",
      "displayName": "Grace Lee",
      "appLocale": "en",
      "roles": ["member"],
      "fellowshipGroupId": null,
      "notificationSettings": {
        "weeklyBulletin": true,
        "sermonPublished": true,
        "lifePostPublished": true,
        "prayerUpdates": false
      }
    }
  },
  "meta": {}
}
```

### 4.6 Update Current Member Profile

```text
PATCH /v1/member/profile
```

Auth: member required.

Writable fields are limited to self-editable profile data:

```json
{
  "displayName": "Grace Lee",
  "phone": "+1 555 0144",
  "address": "Example member address",
  "faithStartYear": 2008,
  "baptizedYear": 2011,
  "joinedChurchAt": "2022-09-04",
  "emergencyContactName": "Care Lead",
  "emergencyContactPhone": "+1 555 0155",
  "appLocale": "zh-Hans"
}
```

The endpoint never accepts roles, status, finance permissions, group ownership,
or admin-only notes. Successful updates are audited. Each update answers with
the whole member and moves its `updatedAt` forward under the row lock, by at
least a millisecond (the precision the API serialises), so two updates never
answer with the same time and of two concurrent updates the answer with the
later `updatedAt` holds both; the App orders the answers by it, not by the
order it sent them.

### 4.7 Logout

```text
POST /v1/member/auth/logout
```

Response:

```json
{
  "data": {
    "accepted": true
  },
  "meta": {}
}
```

### 4.8 Member Notifications

Member notification routes require member authentication and return the
server-backed notification inbox. Push delivery remains a side effect; these
routes read and update the canonical per-member inbox item state.

Public App device routes do not require authentication. They register or revoke
a device token for public push only and do not create server-backed inbox items:

```text
PUT  /v1/app/devices/push-token
POST /v1/app/devices/push-token/revoke
```

```text
GET   /v1/member/notifications?limit=50
PATCH /v1/member/notifications/:notificationId/read
PATCH /v1/member/notifications/read-all
PATCH /v1/member/notifications/archive-all
PATCH /v1/member/notifications/:notificationId/archive
```

List response:

```json
{
  "data": {
    "items": [
      {
        "id": "member-notification-1",
        "messageId": "notification-message-1",
        "type": "life_post_published",
        "title": "Members meal",
        "body": "Dinner details for church members.",
        "route": "/life/posts/life-post-1",
        "data": {
          "lifePostId": "life-post-1",
          "targetType": "life_post",
          "targetId": "life-post-1"
        },
        "readAt": null,
        "archivedAt": null,
        "createdAt": "2026-06-24T16:00:00.000Z"
      }
    ],
    "unreadCount": 1
  },
  "meta": {}
}
```

Single item mutations return `{ "item": ... }`. `read-all` returns
`{ "updatedCount": 1 }`. The response never includes another member's `userId`.

Each FCM push carries `type`, optional `route`, the message data keys, and
`recipientAccount`: `guest` for a guest registration or `member:<userId>` for
that member's own device (`pushDeliveryDataSchema` in `push.ts`). The App keeps
a push in its local inbox only for that account. A member's push also carries
`inboxItemId` (`pushInboxItemIdDataKey`), the `id` of that member's item for
the event in this inbox; a guest's push never does. A tap on a member's push
sends `PATCH /v1/member/notifications/:notificationId/read` with it, only when
the push was sent to the member signed in now.

### 4.9 Admin Member Profiles

```text
GET   /v1/admin/members
GET   /v1/admin/members/:memberId
POST  /v1/admin/members
PATCH /v1/admin/members/:memberId
```

Auth: admin `users:read` for list/detail and `users:manage` for mutations.

The list is a page (3.8), last updated first.
The list response is intentionally minimal: it contains member identity,
status, roles, locale, fellowship group, and timestamps. It does not contain
phone, address, faith/baptism years, joined-church date, emergency contacts, or
notification preferences. Those fields are returned only by the UUID-addressed
detail route. List and detail reads are audited without storing raw search text
or personal field values.

There is no ordinary admin member delete route. Operators retain records and
disable access by setting status to `inactive` or `blocked`, preserving giving,
audit, notification, Bible-note, and ministry history.

`POST /v1/admin/members` requires `clientRequestId`, a UUID naming the form
submission, with the member's details (`PATCH` takes no id). The backend
stores the id, unique across members, with a hash of the normalized details
(the email lowercased and trimmed). The same id again with the same details
returns the member it created, as that member is now, without the email
check, a write, or a second audit row, so a retry after a lost answer
succeeds once and never adds a second member. The same id with other details
returns `409 idempotency_conflict` (`state_conflict`, `nextAction: refresh`,
`evidence.memberId`) and changes nothing. A new id with an email already in
use is still `member_email_conflict`.

## 5. Bible and Study API

The App reads and searches Bible text from its local database, and private
notes, highlights and bookmarks stay on the device; no endpoint returns or
stores them (App repository). The backend serves the published Bible
knowledge entries (`GET /v1/bible-knowledge`), public verse notes, reading plans
and AI study help, which refer to verses by ID.

The bundled public-domain translations:

```text
web   World English Bible, en
cuvs  Chinese Union Version, Simplified, zh-Hans
cuvt  Chinese Union Version, Traditional, zh-Hant
```

### 5.4 Member AI Study Help

```text
POST /v1/member/ai/study
```

Auth: member required. The app sends only the selected reference, question, and explicit context. Do not include private notes, prayer requests, giving records, care records, or payment data. Both member tasks require a non-empty question. `bible_study_help` additionally requires a non-empty reference and `resourceType=bible_passage`; `sermon_qa` requires `resourceType=sermon`; both require a stable `resourceId`.

Request:

```json
{
  "task": "bible_study_help",
  "locale": "zh-Hans",
  "input": {
    "reference": "Romans 8:28",
    "question": "这里的万事互相效力是什么意思？"
  },
  "resource": {
    "resourceType": "bible_passage",
    "resourceId": "rom.8.28"
  }
}
```

Response:

```json
{
  "data": {
    "task": "bible_study_help",
    "markdown": "## 学习辅助\n\n...",
    "provider": "openai",
    "model": "gpt-4o-mini",
    "safetyNotice": "AI 学习辅助仅供反思，不取代牧养关怀或教会教导。",
    "usage": {
      "inputTokens": 100,
      "outputTokens": 80,
      "totalTokens": 180
    },
    "latencyMs": 1200
  }
}
```

### 5.9 Bible Verse Notes

Bible verse notes are public reflections attached to a local Bible verse ID.
The backend stores only the reference and reflection, not the Bible text.

```http
GET /v1/bible/verse-notes?verseId=rom.8.28&limit=50&cursor=
POST /v1/bible/verse-notes
PATCH /v1/bible/verse-notes/:noteId
DELETE /v1/bible/verse-notes/:noteId
```

Auth:

- `Authorization: Bearer <member_token>` publishes as a member.
- `X-External-User-Id: ext_...` publishes as an external App installation.
- If neither identity is present, write requests fail.
- A write that carries a rejected member token returns `401` (see 3.2); it is
  not published as the external installation.

Create payload:

```json
{
  "clientRequestId": "7d2e4c1a-5b3f-4e8d-9a6c-0f1b2c3d4e5f",
  "verseId": "rom.8.28",
  "bookId": "rom",
  "chapter": 8,
  "verse": 28,
  "content": "This verse reminds me to trust God.",
  "externalDisplayName": "Guest"
}
```

`clientRequestId` (required, UUID) names the form submission, unique per
author: the member, or the guest's installation id. The same author sending
the same id and note again (a retry after a lost answer) gets the first
answer, the text and guest name it sent with the id and creation time of the
note it made, and publishes nothing more. When the author has deleted that
note since, the retry returns `404 bible_verse_note_not_found` instead. The
same id with another note returns `409 idempotency_conflict`
(`nextAction: refresh`), names no note, and changes nothing; if the note is
still published, the author finds it in the verse's list and edits it.

Update payload:

```json
{
  "content": "This verse still reminds me to trust God.",
  "externalDisplayName": "New Guest Name"
}
```

`externalDisplayName` (optional) is a guest's new name for the note; left out
or blank, the note keeps its name. It is ignored for a member, whose name the
backend holds. Only a `published` note can be updated; any other returns
`404 bible_verse_note_not_found`.

Public list response returns only `published` notes and marks `isMine` when the
request identity owns a note. It is a page (3.8), newest first.

Admin moderation:

```http
GET   /v1/admin/bible/verse-notes?query=&bookId=rom&chapter=8&status=&authorType=&limit=100&cursor=
PATCH /v1/admin/bible/verse-notes/:noteId/hide
PATCH /v1/admin/bible/verse-notes/:noteId/restore
```

Admin hide/restore requires `bible_notes:moderate` and writes audit logs. The
list's `query` searches the verse id, the text, the author name it shows, the
external user id and the hiding reason.

### 5.10 Reading Plans

Reading plans are backend-owned plan templates, day references, assignments,
and completion progress. The backend returns scripture references only:
`bookId`, `chapter`, `startVerse`, `endVerse`, and optional `referenceLabel`.
It must not return canonical Bible verse text.

Public/member routes:

```http
GET   /v1/reading-plans?limit=100&cursor=
GET   /v1/reading-plans/:planId/days
POST  /v1/reading-plans/:planId/assignments
GET   /v1/me/reading-plans
GET   /v1/me/reading-plans/:assignmentId
PATCH /v1/reading-plans/assignments/:assignmentId/status
PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId
```

Auth:

- Published public plans can be browsed without login.
- `X-External-User-Id: ext_...` may self-assign and store low-sensitivity
  progress for guest App installations.
- Member-only plans require a member token.
- Self-assignment, status, and day progress writes that carry a rejected
  member token return `401` (see 3.2) instead of running as the installation.
- `GET /v1/me/reading-plans` accepts `scope=active|history|all`, `limit`, and
  `cursor`. Open plans come first, then by when they ended, newest first; then
  by when they last changed and by id, newest first. The response returns
  `nextCursor`, naming the page's last plan, when another page exists; it is
  opaque, and a malformed one (an old numeric offset included) is 400.
- `GET /v1/me/reading-plans/:assignmentId` returns `canRestart`; it is true only
  while the template is published and the user has no open attempt for it.
- Day progress updates accept only `status` and optional `note`. The backend
  owns `completedAt` and assignment `endedAt`.
- Completed and abandoned assignments are immutable history. Rejoining the
  same plan creates the next attempt; an existing open attempt remains
  idempotent under duplicate or concurrent requests.

Admin routes:

```http
GET   /v1/admin/reading-plans?limit=100&cursor=
POST  /v1/admin/reading-plans
PATCH /v1/admin/reading-plans/:planId
GET   /v1/admin/reading-plans/:planId/days
GET   /v1/admin/reading-plans/assignments?limit=100&cursor=
POST  /v1/admin/reading-plans/assignments
```

Admin management requires `reading_plans:read` or `reading_plans:manage`.
Plan creation, plan updates, and admin assignment write audit logs.
`POST /v1/admin/reading-plans` requires `clientRequestId`, a UUID naming the
form submission (`PATCH` takes none). The backend stores it, unique across
plans, with a hash of the plan's normalized details. The same id again with
the same details returns the plan it created, as it is now, without a write
or a second audit row; the same id with other details returns
`409 idempotency_conflict` (`nextAction: refresh`, `evidence.planId`) and
changes nothing.
A plan is saved with all its days in one request. `days` holds each day's
`title`, `description` and `references`, in order: the first is day 1, and
their number is the plan's `durationDays` (1 to 366). A create takes `status`
`draft` or `published`; a `PATCH` that sends `days` replaces every day, and one
with the same days leaves them as they are. Published plans must move to
`paused` before content or day edits, while archived plans must return to
`draft`; invalid transitions or locked edits return
`409 reading_plan_transition_invalid`.
After the first assignment, days, visibility, and locale are locked;
attempted changes return `409 reading_plan_structure_locked`. Day progress is
accepted only while the plan is published and the assignment is not paused,
completed, or abandoned; otherwise it returns
`409 reading_plan_progress_closed`, whose `evidence` carries `planId`,
`assignmentId`, `planStatus`, and `assignmentStatus`. Recording the last day
completes the assignment, so a repeated send of that day gets this error with
`assignmentStatus: "completed"`; the App treats a completed day as already
recorded in that case.
An admin assigns a plan to a member (`planId`, `userId`); a missing member
returns `404 reading_plan_assignment_user_not_found`. Assignment creation is
idempotent by `(planId, userType, userId)` and concurrent duplicate requests
return the same canonical assignment.

## 6. Sermons API

Public sermon browsing and playback should usually work without login unless the church chooses to restrict some files.

### 6.1 List Sermons

```text
GET /v1/sermons?limit=20&cursor=&speaker=&series=&topic=&bookId=&query=&from=&to=
```

The mobile app expects this endpoint through `ApiClient` and caches the returned
rows into local Drift tables. If the backend is unavailable, the app falls back
to the cached `local_sermons`, `local_sermon_outlines`, and
`local_sermon_references` rows.

Public sermon list, recommendation, and detail endpoints return only published
records using the public sermon projection. Admin-only `reviewMarkdown` and
and the Admin concurrency field `revision`, are never
included. `sermonDate` is a strict
`YYYY-MM-DD` calendar date.

`from` and `to` are optional ISO 8601 UTC timestamps. The mobile Sermons tab
uses them to browse one selected month at a time while keeping `query` as an
optional search filter inside that period.

`query` searches title, speaker, series, topics, primary reference, summary,
transcript, and structured Scripture reference text. `speaker`, `series`, and
`topic` are exact discovery filters. Public queries always force published
visibility at the backend repository boundary.

The list is ordered by `sermonDate` then id, both newest first, so sermons
sharing a date have a fixed order. `nextCursor` names the last sermon of the
page; passing it back as `cursor` returns the sermons after it, so no sermon
is skipped or repeated. It is opaque; a malformed one is
`400 validation_failed`. `GET /v1/admin/sermons` takes the same query and
cursor.

`GET /v1/sermons/recommendations` accepts `bookId`, optional `chapter`, optional
`verseId`, and `limit`. When `chapter` is present, results must contain a
structured reference from that chapter; an exact `verseId` ranks first. A
different chapter from the same book is not a match. Book-wide matching is
allowed only when `chapter` is omitted.

Response:

```json
{
  "data": {
    "items": [
      {
        "id": "c17d7bc4-35ec-41fa-a7ff-08103fe1f722",
        "title": "在苦难中的盼望",
        "speaker": "Pastor Name",
        "sermonDate": "2026-05-03",
        "series": "罗马书系列",
        "topics": ["盼望", "苦难"],
        "primaryReference": "罗马书 8:18-30",
        "durationSeconds": 2380,
        "summary": "本篇讲道讨论信徒在苦难中如何理解神的保守与盼望。",
        "thumbnailUrl": null,
        "outline": [],
        "references": []
      }
    ],
    "nextCursor": null
  },
  "meta": {
    "pagination": {
      "limit": 20,
      "nextCursor": null
    }
  }
}
```

### 6.2 Sermon Discovery Facets

```text
GET /v1/sermons/facets
```

Returns distinct speakers, series, and topics from published sermons only.
Draft-only metadata must not appear in the public filter catalog.

```json
{
  "data": {
    "speakers": ["Pastor Name"],
    "series": ["罗马书系列"],
    "topics": ["盼望", "苦难"]
  },
  "meta": {}
}
```

### 6.3 Get Sermon

```text
GET /v1/sermons/:sermonId
```

Response:

```json
{
  "data": {
    "id": "c17d7bc4-35ec-41fa-a7ff-08103fe1f722",
    "title": "在苦难中的盼望",
    "speaker": "Pastor Name",
    "sermonDate": "2026-05-03",
    "series": "罗马书系列",
    "primaryReference": "罗马书 8:18-30",
    "durationSeconds": 2380,
    "summary": "本篇讲道讨论信徒在苦难中如何理解神的保守与盼望。",
    "thumbnailUrl": null,
    "outline": [],
    "references": [
      {
        "verseId": "rom.8.28",
        "reference": "罗马书 8:28",
        "startSeconds": 1320
      }
    ],
    "status": "published"
  },
  "meta": {}
}
```

### 6.4 Stream Sermon Audio

```text
GET /v1/sermons/:sermonId/audio
```

This endpoint streams church-uploaded sermon audio. Clients may pass an HTTP
`Range` header for playback seeking.

Response:

```text
200 OK or 206 Partial Content
```

For public MP3 files, `expiresAt` can be null. For private files, use short-lived signed URLs.

### 6.6 Playback Progress

```text
GET  /v1/sermons/:sermonId/progress
POST /v1/sermons/:sermonId/progress
```

Identity is required through either a member bearer token or
`X-External-User-Id`. When both are present and the token is valid, the member
identity owns the record. A `POST` with a rejected token returns `401` and a
`GET` with one returns the installation's record (see 3.2). External
installation IDs provide same-install sync; member identity provides
cross-device sync after sign-in. Missing identity returns
`sermon_progress_identity_required`.

`GET` returns the current viewer's record or `null`. `POST` performs an
idempotent upsert keyed by sermon and viewer. Only published sermons are
accepted. The backend bounds position to the canonical sermon duration and
derives completion when playback reaches the final 15 seconds, so clients do
not own completion truth.

Request:

```json
{
  "positionSeconds": 420,
  "completed": false
}
```

Response:

```json
{
  "data": {
    "sermonId": "c17d7bc4-35ec-41fa-a7ff-08103fe1f722",
    "positionSeconds": 420,
    "completed": false,
    "completedAt": null,
    "updatedAt": "2026-07-12T18:00:00.000Z"
  },
  "meta": {}
}
```

### 6.7 Sermon Discussion Questions

A sermon has at most one discussion: questions, action steps and prayer
prompts. It has no status or audience of its own; it is public while its sermon
is published and it holds anything.

```http
GET  /v1/sermons/:sermonId/discussion-guide
POST /v1/sermon-discussion-guides/:guideId/responses
GET  /v1/admin/sermons/:sermonId/discussion      (sermons:read)
PUT  /v1/admin/sermons/:sermonId/discussion      (sermons:update; of a published sermon also sermons:publish)
```

`PUT` replaces the whole discussion: `questions` (`id`, `prompt`),
`actionSteps` (`id`, `title`) and `prayerPrompts` (text), at most 50 each, with
ids unique in their list; empty lists take it off the sermon.
`expectedRevision` is the `revision` that was read, `null` while there is none;
when another admin saved meanwhile it returns
`409 sermon_discussion_guide_state_changed`. Each save writes one audit row
without its text.

The public answer keeps `title` (the sermon's), `status`, `audienceType` and
`audienceId` with fixed values for Apps that still read them.

A response accepts members and guests (`X-External-User-Id`), is always
`private`, and needs a `clientRequestId`, unique for its author: the same id
again with the same response returns the first answer, also after the
discussion was taken off; with another response it is
`409 idempotency_conflict`. No admin route reads responses.

## 7. Church Life API

### 7.1 List Life Posts

```text
GET /v1/life/posts?limit=20&cursor=&visibility=&type=&query=&sort=&from=&to=
```

Member-aware lists use the same query contract:

```text
GET /v1/member/life/posts?limit=20&cursor=&type=&query=&sort=&from=&to=
```

`from` and `to` are optional ISO 8601 UTC timestamps. Public and member life
lists return posts that touch the requested half-open range `[from, to)`.

These lists, and `GET /v1/admin/life-posts`, page by `cursor`: pass the
answer's `nextCursor` back unchanged with the same filters and `sort`; it is
null on the last page and a malformed one is a 400. The default order is
priority (`sort`) descending, then start time descending (no start last),
then `updatedAt` descending, then id; `sort=starts_at_asc` puts the start
time first, ascending. The member list reads the public and members-only
posts as one list in that order.
The mobile Life tab uses the current natural week for the weekly tab and the
selected month for the other life tabs.

Response:

```json
{
  "data": {
    "items": [
      {
        "id": "d027d3e8-44d4-4566-8cd4-bc7c30a5cc9e",
        "type": "announcement",
        "title": "本周主日崇拜安排",
        "body": "主日崇拜上午 10:00 开始。",
        "meta": "周日 10:00 AM",
        "location": "主堂",
        "iconName": "church",
        "startsAt": "2026-05-10T17:00:00Z",
        "endsAt": null,
        "visibility": "public",
        "imageMediaId": null,
        "imageUrl": null,
        "sort": 50,
        "updatedAt": "2026-05-09T17:00:00Z"
      }
    ],
    "nextCursor": null
  },
  "meta": { "pagination": { "limit": 20, "nextCursor": null } }
}
```

Life post lists are ordered by backend display strategy: higher
`sort` first, then scheduled time, then update time. `sort`
is an admin-owned ordering field, not a user-facing App label. Callers that
need the nearest upcoming records, such as Public Landing aggregation, use
`sort=starts_at_asc`; the default remains `priority_desc`.

Canonical post types:

```text
announcement
event
fellowship
weekly_bulletin
sunday
group
course
serving
prayer
care
giving
```

### 7.2 Get Life Post

```text
GET /v1/life/posts/:postId
```

Only public posts are returned. Private, member-only, group-only, or unpublished
posts return 404 from the public endpoint.

### 7.3 Latest Bulletin In A Week

```text
GET /v1/life/bulletin/latest?from=<iso>&to=<iso>
GET /v1/member/life/bulletin/latest?from=<iso>&to=<iso>
```

Both boundaries are required ISO 8601 timestamps and define a half-open natural
week range. The backend returns the highest-priority published
`weekly_bulletin` or `sunday` post in that range, or `data: null`. The member
route also projects member visibility and read/registration state. Clients must
not select a hero from a truncated general feed.

### 7.5 Member Life, Events, Groups, Courses, and Serving

```text
GET   /v1/life/posts
GET   /v1/life/posts/:postId
GET   /v1/life/bulletin/latest
GET   /v1/member/life/posts
GET   /v1/member/life/posts/:postId
GET   /v1/member/life/bulletin/latest
POST  /v1/member/life/posts/:postId/read
POST  /v1/member/life/posts/:postId/register
PATCH /v1/member/life/posts/:postId/registration
POST  /v1/member/life/posts/:postId/registration/cancel
POST  /v1/member/life/posts/:postId/registration/check-in
GET   /v1/me/event-registrations?limit=50&cursor=
GET   /v1/groups
GET   /v1/groups/:groupId
GET   /v1/me/groups
POST  /v1/groups/:groupId/applications
PATCH /v1/groups/:groupId/applications/:applicationId
GET   /v1/courses
GET   /v1/courses/:courseId
POST  /v1/courses/:courseId/enrollments
GET   /v1/me/courses
GET   /v1/me/serving-assignments
POST  /v1/serving-assignments/:assignmentId/confirm
POST  /v1/serving-assignments/:assignmentId/leave-request
GET   /v1/me/serving-availability
POST  /v1/me/serving-availability
POST  /v1/serving-assignments/:assignmentId/check-in
```

Member life post list/detail responses include backend-owned `isRead` and
`readAt`. `POST /v1/member/life/posts/:postId/read` marks the current content
revision as read for the signed-in member. The backend compares `readAt` with
the post `updatedAt`; admin edits make the item unread again until the member
opens it.

Event registration, cancellation, update, and check-in require member login.
Each answers with the life post as that intent left it: `registrationSummary` is
built in the intent's transaction from the registration it committed (none after
a cancel), on the post the intent was checked against, so the answer always
shows the committed change and is never `data: null`. Check-in writes canonical
attendance fields on the backend, so its answer always shows the member checked
in; a member already checked in who rescans a rotated or expired code gets that
check-in, while such a code checks in nobody new. A change committed right after
the intent (an admin undo, the post hidden) shows on the next read.
`GET /v1/me/event-registrations` lists the signed-in member's own active
registrations (`confirmed` or `checked_in`) on posts members read (published,
`public` or `members`); cancelled and absent registrations and hidden, draft
or archived posts are not listed, and nobody else's registrations ever are.
Each item is the life post as that member reads it (in the request's content
locale, with `isRead`/`readAt`) with `registrationSummary` built from that
registration. Items come newest event first: by `startsAt`, or for a post
without one by when the member registered, then by registration. The list is
a keyset page: `limit` 1-100 (default 50), `nextCursor` (`<ISO time>~<registration
id>`) in `data` and `meta.pagination`; an invalid cursor or limit is 400.

```json
{
  "data": {
    "items": [
      {
        "id": "8b1d5f2e-1c4a-4f7b-9a63-2f0d8c9e7a41",
        "type": "event",
        "title": "Church picnic",
        "startsAt": "2031-06-01T17:00:00.000Z",
        "visibility": "members",
        "status": "published",
        "registrationSummary": {
          "enabled": true,
          "registeredCount": 12,
          "myRegistrationStatus": "confirmed",
          "myPartySize": 2
        },
        "isRead": true
      }
    ],
    "nextCursor": null
  },
  "meta": { "pagination": { "limit": 50, "nextCursor": null } }
}
```

The group and course catalogs, a group's materials (`/v1/member/groups/:groupId/materials`)
and the member's serving assignments, availability and check-ins are pages
(3.8). Assignments and availability read oldest first, the others last updated
first. `/v1/me/groups` and `/v1/me/courses` answer whole: a member has few.

Group list/detail routes accept optional member identity: guests only receive
active `public` groups, while members also receive allowed member/group scopes
and their application/membership state. `/v1/me/groups` is the canonical Mine
membership read. Apply/withdraw routes require member login. Submission and
approval serialize capacity decisions, and only the applicant can withdraw a
submitted application.
Group material assignments and attendance are currently Admin API routes; they
store references and attendance state only, not copied reading-plan, sermon, or
course content. Non-manual material references are validated through the source
feature repository. An admin adds a member with
`POST /v1/admin/groups/:groupId/memberships` (`userId`), under the same capacity
and group status rules as an approval; someone already in the group is answered
as they are. Attendance is one meeting by its date (`YYYY-MM-DD`): `GET
…/attendance/:date` lists the whole group with who was there, and `PUT` the same
route takes `presentUserIds` and saves everyone else as absent, in one
transaction with one audit row. A saved meeting keeps who left since, and adds
who joined since only when they were there. `GET …/attendance` lists the
meetings with their counts.
Course list/detail may include signed-in member state. Enrollment requires
member login and returns canonical enrollment/progress state.
Serving assignment reads and actions require member login. The backend verifies
that the assignment belongs to the signed-in member before status changes.
Serving availability and check-in records are backend-owned state; audit
payloads store `hasNote`, not raw notes.

## 8. Prayer API

Prayer is sensitive. Default visibility should be `private`.

### 8.1 List Prayer Requests

```text
GET /v1/prayer-requests?limit=20&cursor=&groupId=
GET /v1/member/prayer-requests?limit=20&cursor=
GET /v1/member/prayer-requests/shared?limit=20&cursor=
```

Each is a page (3.8) of at most 100, newest first. The first is public and
returns approved public prayer requests only. The other two require a member:
their own requests in every status, and the approved requests they may read
(public, members-only, and their own group's). The shared list includes the
public one, so a member's wall reads one list.

### 8.2 Create Prayer Request

```text
POST /v1/prayer-requests
```

Auth: public. A valid member token records the member as the author; a request
without one is anonymous. A rejected member token returns `401` (see 3.2).
While `features.prayerEnabled` is off it returns `409 feature_disabled` and
stores nothing (see 3.10); the switch is checked before anything else.

`clientRequestId` (required, UUID) names the form submission. The backend
stores it with a hash of what was asked (title, body, visibility, group,
submitter name and email), unique per member and once among guests (a guest
has no account to scope it by; a random UUID v4 cannot be guessed). The same
submitter sending the same id and details again (a retry after a lost
answer) gets the first answer: what it sent, with the id and creation time
of the request it made, still `pending`, never the moderation since. Nothing
is written or audited again, and two identical requests at once make one
request. The same id with other details returns `409 idempotency_conflict`
(`state_conflict`, `nextAction: refresh`), names no request, and changes
nothing. Another member's or a guest's id is another scope: it never finds
this request.

Request:

```json
{
  "clientRequestId": "6f1c2b8e-3d4a-4f5b-8c6d-7e8f9a0b1c2d",
  "title": "为家人健康代祷",
  "body": "请小组为我的家人健康祷告。",
  "visibility": "group",
  "groupId": "0aeb93fe-8a03-4d9a-9832-0ccca478f2af"
}
```

Response:

```json
{
  "data": {
    "id": "a5bc6a6d-fec5-4c9e-9ccb-ec4190fd4970",
    "title": "为家人健康代祷",
    "body": "请小组为我的家人健康祷告。",
    "visibility": "group",
    "status": "active",
    "createdAt": "2026-05-10T18:30:00Z"
  },
  "meta": {}
}
```

## 9. Pastoral Care API

Care requests are member-private and pastoral-sensitive. Member routes return
only summary fields. Internal notes and follow-up records are admin-only.

### 9.1 List My Care Requests

```text
GET /v1/me/care-requests
```

Auth: member required. A page (3.8) of at most 100, last updated first.

Response:

```json
{
  "data": {
    "items": [
      {
        "id": "3acb6d50-0d2b-4b28-99e0-4aa9d457a7c1",
        "userId": "member-1",
        "memberDisplayName": "Grace Lee",
        "memberEmail": "grace@example.com",
        "title": "Pastoral visit",
        "body": "Please ask a pastor to call me this week.",
        "status": "in_progress",
        "privacyLevel": "pastoral_only",
        "assigneeName": "Pastor Lee",
        "nextFollowUpAt": "2026-07-10T18:00:00.000Z",
        "createdAt": "2026-06-20T18:00:00.000Z",
        "updatedAt": "2026-06-21T18:00:00.000Z"
      }
    ],
    "nextCursor": null
  },
  "meta": { "pagination": { "limit": 20, "nextCursor": null } }
}
```

### 9.2 Create Care Request

```text
POST /v1/me/care-requests
```

Auth: member required.

Request:

```json
{
  "clientRequestId": "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
  "title": "Pastoral visit",
  "body": "Please ask a pastor to call me this week.",
  "privacyLevel": "pastoral_only"
}
```

`clientRequestId` (required, UUID) names the form submission. The backend
stores it, unique per member, with a hash of the title, body, and privacy
level. The member sending the same id and details again (a retry after a
lost answer) gets the request it made as the member reads it now (the
`9.3` summary), without a second request or audit row; two identical
requests at once make one. The same id with other details returns
`409 idempotency_conflict` (`state_conflict`, `nextAction: refresh`,
`evidence.careRequestId` naming the member's own request) and changes
nothing.

The backend records `care.request.submit` audit metadata with `hasBody` in
the request's transaction; it must not write the raw body into audit
payloads.

### 9.3 Get My Care Request

```text
GET /v1/me/care-requests/:careRequestId
```

Auth: member required. The backend verifies ownership and returns
`care_privacy_denied` if a member tries to access another member's request.

## 9.4 Newcomer Follow-up API

Newcomer follow-up is guest/public at submission time and admin-only after
submission. It does not create a member account and does not expose admin
follow-up notes to normal App member profile APIs.

### 9.4.1 Submit Newcomer Profile

```text
POST /v1/newcomers
```

Auth: public.

Request:

```json
{
  "clientRequestId": "9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
  "externalUserId": "ext_installation_123",
  "displayName": "New Friend",
  "email": "friend@example.com",
  "phone": "626-555-0100",
  "preferredLanguage": "zh-Hans",
  "source": "app",
  "interest": "I would like someone to contact me about Sunday service."
}
```

The backend records only safe audit metadata, such as contact presence and
source, in the profile's transaction (`newcomer.submit`). It must not write
the raw interest text into audit payloads.

`clientRequestId` (required, UUID) names the form submission. Submitters are
guests, so it is unique on its own; a random UUID v4 cannot be guessed. The
stored hash covers every field, the installation's `externalUserId`
included. The same id and details again (a retry after a lost answer) get
the first answer (`id`, the name sent, status `new`, `createdAt`), never the
follow-up since, without a second profile or audit row; two identical
requests at once make one. The same id with other details, or from another
installation, returns `409 idempotency_conflict` (`state_conflict`,
`nextAction: refresh`), names no profile, and changes nothing.

The response uses the public `newcomerSubmission` projection and contains only
`id`, `displayName`, `status`, and `createdAt`. Contact details, interest,
installation identity, assignment, and member links remain
Admin-only.

Provide at least one of `externalUserId`, `email`, or `phone`. App clients
send installation identity through `X-External-User-Id`; when a body value is
also supplied, it must match the `ext_` header value.

### 9.4.2 Admin Newcomer Queue

```text
GET    /v1/admin/newcomers
GET    /v1/admin/newcomers/:newcomerId
PATCH  /v1/admin/newcomers/:newcomerId
GET    /v1/admin/newcomers/:newcomerId/follow-ups
POST   /v1/admin/newcomers/:newcomerId/follow-ups
```

Auth: admin with `newcomers:read` or `newcomers:manage`. The newcomer list is
a page (3.8), last updated first.

Admin can assign a follow-up owner, update status, link a member user id, set
the next contact (`nextFollowUpAt`), and add a note on each contact. Follow-up note bodies are
admin-only and audit payloads store only `hasNote`. A follow-up
moves a `new` newcomer to `contacted` and clears a `nextFollowUpAt` of the
church's today or before, in the same transaction, audited as its own
`newcomer.update`. Statuses: `new`, `contacted`, `converted_to_member`,
`closed`.

Newcomer PATCH requests must contain at least one field.

The follow-up create requires `clientRequestId`, a UUID naming the form
submission. The backend stores it, unique per newcomer, with a hash of the
follow-up as sent. The same id again with the same follow-up returns the one it
added, without a write, a second change to the newcomer, or a second audit row; the
same id with another follow-up returns `409 idempotency_conflict`
(`nextAction: refresh`, `evidence` naming the newcomer and the follow-up) and
changes nothing.

## 10. Giving API

Giving is high-sensitivity. The app should never handle raw card details. Transactions should be finalized only from verified payment provider webhooks.
Annual statement downloads use the statement's exact donor identity and all
gifts the church received that year, by its own time zone (`church.timezone`). They fail with `statement_stale` after relevant
giving records change and with `statement_currency_mismatch` for mixed currency;
the backend never silently truncates statement details to an admin list limit.

### 10.1 Give On The Website

No account is needed. The App has no payment entry.

```text
GET  /v1/public/giving
POST /v1/public/giving/checkout-sessions
GET  /v1/public/giving/receipt?session=<checkoutSessionId>
```

`GET /v1/public/giving` returns `open` and the active `funds` (`id`, `name`,
`description`; the general offering first). `open` is false, without funds,
while `features.givingEnabled` is off or Stripe is not configured.

Checkout request (unknown keys are rejected; `fundId` and `donorAddress` are
optional):

```json
{
  "amountCents": 5000,
  "currency": "USD",
  "fundId": "9ec38b39-828e-49c6-a421-05cf9596ddec",
  "donorName": "Synthetic Donor",
  "donorEmail": "donor@example.com",
  "donorAddress": "1 Example Street"
}
```

The donor is who the form says; the email, stored in lower case, is Stripe's
`customer_email`. The response carries `checkoutUrl`, which the site opens,
and `checkoutSessionId`. Final transaction state is recorded only after the
verified Stripe webhook. While `features.givingEnabled` is off it returns
`409 feature_disabled` and creates no pending gift (see 3.10). Checkouts per
address are limited like other anonymous writes (`429`).

Stripe sends the donor back to `<PUBLIC_WEB_ORIGIN>/give?session=...` (the
first origin when several are listed), or `/give?canceled=1`.

The receipt answers `status` and, only when it is `paid`, `receipt`:

- `processing`: Stripe has not confirmed the payment; a bank payment may take
  days, and the same address shows the receipt afterwards.
- `paid`: number (the start of the gift's id), donor name, email and address,
  amount less refunds, currency, fund, date and the church's tax ID
  (`church.taxId`). The church's name and contacts are in the landing response.
- `failed`; `refunded` for a full refund or a lost dispute.

An unknown session is `404 giving_receipt_not_found`. The session id is the
only key to the receipt: Stripe makes it unguessable, the answer is
`no-store`, and server logs keep paths without queries.

The checkout has no `clientRequestId`: a retry after a lost answer makes a
second pending gift and Stripe session. No money moves twice, because a
payment needs the donor to complete the hosted page the site opened, and the
site opens only the session it received. The unopened session expires at
Stripe, and its `checkout.session.expired` webhook marks that gift failed.
See `docs/api_standards.md` section 12.

A member's history, totals and annual statement hold the gifts recorded under
their id and the paid website gifts whose donor email is the email they proved
to own (`users.verified_email = users.email`). Anyone can type an email on the
website or sign up with it, so an unproved email shows nothing.

```text
POST /v1/webhooks/giving/stripe
```

The webhook route verifies the Stripe signature when live Stripe secrets are configured.
It also requires stable provider event/session identities, checks checkout amount
and currency against the canonical transaction, retries `received`/`failed`
events idempotently, and prevents late events from reversing terminal state.
It records provider events idempotently and handles:

- `checkout.session.completed`: marks a transaction succeeded only when `payment_status` is `paid`; otherwise it remains pending.
- Checkout events record the payer Stripe collected (`customer_details` name
  and email) as `billingName`/`billingEmail` in the admin finance view. They
  never change `donorName`/`donorEmail`, the donor recorded when the checkout
  was created, which annual statements use.
- `checkout.session.async_payment_succeeded`: marks ACH or other asynchronous payments succeeded.
- `checkout.session.async_payment_failed` and `checkout.session.expired`: marks the pending transaction failed.
- `charge.succeeded` and `charge.updated`: records the charge id, Stripe fees,
  net amount and available date. Stripe captures
  asynchronously, so a `charge.succeeded` without a balance transaction records
  only the charge id and the fees follow in `charge.updated`; a
  `charge.updated` whose finance data is incomplete is answered with the
  retryable `502 provider_finance_unavailable`.
- `charge.refunded`, `refund.updated`, `refund.failed` and the older
  `charge.refund.updated`: the backend asks Stripe for the charge's refunds and
  stores what is refunded now, without failed and canceled ones. A gift is
  `refunded` only while all of it is, so a refund the bank returned makes it
  `succeeded` again.
- `charge.dispute.created`, `charge.dispute.updated` and
  `charge.dispute.closed`: the backend asks Stripe how the payment's disputes
  stand now and stores the dispute id, status and disputed amount.
- `payout.reconciliation_completed` and `payout.failed`: records the payout of
  every charge it pays out, also of a gift whose charge event is still to come.

The reconciliation status follows from what is stored, in whatever order the
events arrive: `needs_review` while a refund stands, a dispute is open or lost,
or the payout failed, and `reviewed` once an admin has reviewed exactly that
(11.7); otherwise `reconciled` once paid out, and `unreconciled` before.

### 10.2 Giving History

```text
GET /v1/member/giving/transactions?year=2026&status=succeeded&limit=20&cursor=
```

Response (`memberGivingTransactionListResponseSchema`):

```json
{
  "data": {
    "items": [
      {
        "id": "790d3070-c78f-4c7d-9f35-1408fb87edc4",
        "amountCents": 5000,
        "receivedAmountCents": 5000,
        "currency": "USD",
        "category": "offering",
        "status": "succeeded",
        "givenAt": "2026-05-10T18:30:00Z"
      }
    ],
    "nextCursor": null,
    "summary": {
      "year": 2026,
      "totalAmountCents": 5000,
      "transactionCount": 1,
      "currency": "USD"
    }
  },
  "meta": { "pagination": { "limit": 20, "nextCursor": null } }
}
```

The list is a page (3.8), newest gift first. `summary` covers every gift the
filters match, not the page, so each page carries the same totals. Without
`year` both cover every year and `summary.year` is `null`.

`receivedAmountCents` is what the church kept: the paid amount less refunds and
lost disputes, 0 until paid. Totals, fund totals and annual statements add it up
and do not count gifts returned in full.

This is the member view: donor identity, fees, net, payouts, disputes,
reconciliation, and provider ids are only in the admin finance view
(`GET /v1/admin/giving/transactions`).

### 10.3 Transaction Detail

```text
GET /v1/member/giving/transactions
```

Member transaction detail is intentionally not exposed as a separate route in the
current contract. Use the paginated transaction list for member history. Admin
transaction detail lives under `/v1/admin/giving/transactions/:transactionId`.

### 10.4 Annual Statements

```text
GET /v1/member/giving/statements?limit=20&cursor=
GET /v1/member/giving/statements/:year
GET /v1/member/giving/statements/:year/download
```

`GET /v1/member/giving/statements/:year` response:

```json
{
  "data": {
    "id": "0b7c3c52-6d0e-4a57-9a53-0d1f6f1b2c11",
    "userId": "9f0f3f0e-2f5b-4d3c-8a51-6d5f0c3f7a20",
    "donorName": "Example Member",
    "donorEmail": "member@example.com",
    "taxYear": 2026,
    "totalAmountCents": 125000,
    "currency": "USD",
    "status": "ready",
    "generatedAt": "2027-01-10T19:30:00.000Z",
    "updatedAt": "2027-01-10T19:30:00.000Z",
    "outdated": false,
    "downloadAvailable": true
  },
  "meta": {}
}
```

The list holds the newest statement of each year. `outdated` is true once the
gifts no longer add up to the statement; it then cannot be downloaded until an
admin generates a new one.

### 10.5 Payment Webhooks

Payment webhooks are backend-only and should not be called by the app.

```text
POST /v1/webhooks/giving/stripe
```

Rules:

- Verify provider signatures.
- Make webhook processing idempotent.
- Record provider event payloads for audit/debugging.
- Do not mark a transaction as succeeded from app-side callbacks alone.

## 11. Admin API

Admin routes require admin authentication and role-based authorization. All
admin requests except login and registration must include:

```text
Authorization: Bearer <admin_access_token>
```

Admin roles:

```text
content_editor
pastor
finance
admin
owner
```

Finance permission should be separate from content publishing permission.

### 11.1 Admin Auth

Admin accounts, hashed passwords, and refresh tokens are stored in the
database. Only `owner` holds `users:manage`.

```text
POST  /v1/admin/auth/login
POST  /v1/admin/auth/refresh
POST  /v1/admin/auth/logout
GET   /v1/admin/auth/me
POST  /v1/admin/auth/change-password
GET   /v1/admin/auth/registration
POST  /v1/admin/auth/register
GET   /v1/admin/users
POST  /v1/admin/users
PATCH /v1/admin/users/:adminUserId
DELETE /v1/admin/users/:adminUserId
POST  /v1/admin/users/:adminUserId/reset-password
```

Co-worker registration (`admin.registrationOpen`, off by default):

- While it is on, the sign-in page links to a register page. `register` takes
  an email, a name and a password and creates a `pending` account with the
  role `viewer`; it never takes a role. While it is off, or 50 accounts wait,
  it is refused (`409 admin_registration_closed`, `admin_registration_full`).
- The answer holds a six-digit `registrationCode`. The email is not verified,
  so a stranger may type a co-worker's: the owner asks the person for the code
  and compares it with the one shown beside the account
  (`adminRegistrationCode`). For an email that already has an account nothing
  changes, and the code is one of no account.
- A pending account cannot sign in; the answer is the same as for a wrong
  password (`401 admin_credentials_invalid`).
- It is stored as `disabled` with `approval_requested_at`, so the program
  before this one sees an account that cannot sign in.
- An owner approves with `PATCH` (`status: "active"` and the role) or rejects
  with `DELETE`, which deletes a pending account and no other
  (`409 admin_user_not_pending`).

Session rules:

- Each refresh token renews its session once. A second use within 10 seconds
  is refused with `409 admin_refresh_token_superseded` and changes nothing,
  so two tabs refreshing at once stay signed in. Any later use is treated as
  a stolen token: `401`, and every token of that session is revoked.
- A new password (`change-password` or `reset-password`) revokes all refresh
  tokens of the account and ends its access tokens at once. Disabling an
  account does the same.
- Logout revokes the whole session, also when it sends a token that a refresh
  has just replaced.
- An update that would leave no active owner is refused with
  `409 admin_last_active_owner`.
- Account changes commit with their audit row (`admin.user.*`).

Login request:

```json
{
  "email": "admin@mbc.local",
  "password": "password123"
}
```

Login response:

```json
{
  "data": {
    "accessToken": "<jwt>",
    "expiresInSeconds": 900,
    "user": {
      "id": "dev-admin",
      "email": "admin@mbc.local",
      "name": "Development Admin",
      "role": "owner"
    }
  },
  "meta": {}
}
```

Current session response:

```json
{
  "data": {
    "user": {
      "id": "dev-admin",
      "email": "admin@mbc.local",
      "name": "Development Admin",
      "role": "owner"
    }
  },
  "meta": {}
}
```

### 11.2 Dashboard Analytics

```text
GET /v1/admin/dashboard
```

Requires `dashboard:read`. The backend uses the authenticated admin role to decide which
canonical feature services may be queried. A finance role receives giving metrics only;
metrics and drill-down paths for unauthorized features are omitted.

Response data is validated by `adminDashboardResponseSchema` and includes:

- `snapshot`: `fresh` or `stale`, successful generation time, latest attempt time, and
  optional structured error code.
- `metrics`: exact repository count/summary values with a stable localization key,
  display format, tone, and permitted drill-down path.
- `actionItems`: with `users:manage`, `pending_admin_users` while co-workers who
  registered wait for approval; with `members:approve`, `pending_members` while people who
  signed up wait for approval; with `worship:manage`, first `worship_video` when the coming
  service starts within three days or goes on without a video; then the
  non-zero review queues derived from canonical metrics, with role-filtered
  drill-down paths.
- `recentContent`: the six most recently updated sermon or church-life records visible
  to the admin role. It contains operational metadata only, not private body content.

Counts must not be derived from paginated list lengths. If a live refresh fails, the
backend returns the last successful in-process snapshot for that role as `stale`. If no
successful snapshot exists, it returns `analytics_build_failed` with HTTP 503.

Admin shell search uses:

```text
GET /v1/admin/search?query=...
```

Requires `dashboard:read`. The backend queries sermons, church-life content, and
members only when the authenticated role owns the corresponding read permission.
The response is validated by `adminSearchResponseSchema` and returns at most 15
title-level projections with a resource type and a destination path that identifies
the selected record through the `open` query parameter. It does
not search giving, prayer text, care notes, or other sensitive content.

Admin church-life detail loading uses:

```text
GET /v1/admin/life-posts/:postId
```

It requires `life_posts:read` and supports exact record opening from Dashboard and
global search results.

### 11.3 Sermon Admin

```text
GET    /v1/admin/sermons
POST   /v1/admin/sermons/local-drafts
GET    /v1/admin/sermons/:sermonId
PATCH  /v1/admin/sermons/:sermonId
POST   /v1/admin/sermons/:sermonId/audio
DELETE /v1/admin/sermons/:sermonId/audio
POST   /v1/admin/sermons/:sermonId/publish
POST   /v1/admin/sermons/:sermonId/submit-review
POST   /v1/admin/sermons/:sermonId/return-draft
POST   /v1/admin/sermons/:sermonId/archive
DELETE /v1/admin/sermons/:sermonId
GET    /v1/admin/sermons/audio-cleanups?status=&limit=50&cursor=
POST   /v1/admin/sermons/audio-cleanups/:cleanupTaskId/retry
```

`POST /v1/admin/sermons/local-drafts` creates the complete initial manual draft
in one command. Its payload includes required `title`, `speaker`, and
`sermonDate`, plus optional `series`, `topics`, `primaryReference`, `summary`,
`transcript`, and `reviewMarkdown`. The backend persists the parent sermon,
topics, and initial transcript in one transaction; clients must not emulate
creation with a follow-up PATCH.

It also requires `clientRequestId`, a UUID naming the form submission. The
backend stores it, unique across sermons, with a hash of the draft as stored.
The same id again with the same draft returns the sermon it created, as it is
now (later edits included), without a write or a second audit row; the same
id with another draft returns `409 idempotency_conflict` (`nextAction:
refresh`, `evidence.sermonId`) and changes nothing. Audio upload takes no id:
it replaces the one audio of an existing sermon at the sent revision, so a
retry after a lost answer is refused as `sermon_state_changed` and never adds
a record.

Admin sermon responses include a non-negative integer `revision`, starting at
`0`. Every sermon mutation listed above except local-draft creation and cleanup
task retry must send the latest value as `x-sermon-revision`. Successful
metadata, status, and audio writes increment the value. Missing
or malformed headers fail request validation; stale values return
`sermon_state_changed` (409). Clients must refresh instead of automatically
retrying stale content.

`POST /v1/admin/sermons/:sermonId/audio` accepts raw audio bytes with
`Content-Type: audio/mpeg | audio/mp4 | audio/aac | audio/wav | audio/x-m4a |
audio/x-wav`. Maximum upload size is 250 MB. The backend reads the recording's
length from the file into `durationSeconds`; removing the audio sets it to `0`.

Publishing requires `title`, `speaker`, `sermonDate`, and ready audio; what is
missing is refused as `review_required`. The full text (`transcript`), summary,
and Scripture references are optional and can be added after publishing.
`coverMediaId` names the cover, a public image of the media library, or is
`null`; responses add its address as `thumbnailUrl`. Public responses carry only
the address.

`outline` is always `[]`: sermons no longer have one, and the list stays in the
answer only because the installed App reads it.

All mutations of an already published sermon require `sermons:publish`,
including generic PATCH, return-to-draft, archive, delete,
audio upload, and audio removal. Published sermons must retain ready audio;
return the sermon to draft before deleting that asset. Concurrent aggregate
changes return `sermon_state_changed` (409), and direct removal of required
published audio returns `sermon_published_asset_locked` (409).

Audio replacement, removal, and sermon deletion atomically register old-object
cleanup with the canonical database mutation. A provider deletion failure does
not reverse or falsify the committed sermon response. The cleanup list is the
recovery projection: listing requires `sermons:read`, retry requires
`sermons:update`, and every retry writes `sermon.audio_cleanup.retry` audit
evidence. Retrying an already succeeded task is idempotent.

Cleanup list response:

```json
{
  "data": {
    "items": [
      {
        "id": "8dff6983-cf88-4cc2-b47e-34210cddc3ad",
        "sermonId": "c17d7bc4-35ec-41fa-a7ff-08103fe1f722",
        "reason": "audio_replaced",
        "status": "failed",
        "attempts": 1,
        "lastError": "object_delete_failed: Audio object deletion failed.",
        "completedAt": null,
        "createdAt": "2026-07-12T18:00:00.000Z",
        "updatedAt": "2026-07-12T18:00:01.000Z"
      }
    ]
  },
  "meta": {}
}
```

The private object `storagePath` is never returned by list, retry, or audit
responses. Missing retry targets return `sermon_audio_cleanup_not_found` (404).
A new upload's task within its first 15 minutes, or a task being attempted,
returns `sermon_audio_cleanup_not_ready` (409, `evidence.retryAvailableAt`). The
backend also retries due tasks by itself.

Local draft request:

```json
{
  "title": "在苦难中的盼望",
  "speaker": "Pastor David Chen",
  "sermonDate": "2026-05-24",
  "series": "罗马书系列",
  "primaryReference": "罗马书 8:18-30",
  "summary": "本地初始草稿摘要。"
}
```

Admins can use `PATCH /v1/admin/sermons/:sermonId` to save prepared manuscript
text directly:

```json
{
  "transcript": {
    "text": "Prepared sermon manuscript uploaded by church staff.",
    "source": "church-recorded-sermon.md",
    "updatedAt": null
  },
  "reviewMarkdown": "# 审核备注\n\n同工已核对讲章文案和经文引用。"
}
```

Recommended local processing flow:

```text
create local draft
  -> paste or import prepared sermon manuscript
  -> upload original audio
  -> upload local reviewed package
  -> needs_review
  -> publish
  -> published
```

### 11.4 Life Post Admin

```text
GET    /v1/admin/life-posts
POST   /v1/admin/life-posts/images
POST   /v1/admin/life-posts
POST   /v1/admin/life-posts/:postId/notification-translation
PATCH  /v1/admin/life-posts/:postId
POST   /v1/admin/life-posts/:postId/publish
POST   /v1/admin/life-posts/:postId/submit-review
POST   /v1/admin/life-posts/:postId/return-draft
POST   /v1/admin/life-posts/:postId/archive
GET    /v1/admin/life-posts/:postId/recap              (life_posts:read)
PUT    /v1/admin/life-posts/:postId/recap              (life_posts:update; a published recap also life_posts:publish)
POST   /v1/admin/life-posts/:postId/recap/publish      (life_posts:publish)
POST   /v1/admin/life-posts/:postId/recap/unpublish    (life_posts:publish)
GET    /v1/admin/worship                               (worship:read)
PUT    /v1/admin/worship/schedule                      (worship:manage)
PUT    /v1/admin/worship/services/:date                (worship:manage)
GET    /v1/admin/member-approvals                      (members:approve; who waits: name, email, when)
POST   /v1/admin/member-approvals/:memberId            (members:approve; approve or decline, only while waiting)
GET    /v1/admin/directory                             (directory:read)
GET    /v1/admin/directory/photos/:photoId             (directory:read; the image)
PUT    /v1/admin/directory/households/:householdId     (directory:manage; expectedRevision 0 for a new one)
DELETE /v1/admin/directory/households/:householdId?expectedRevision=  (directory:manage)
POST   /v1/admin/directory/households/:householdId/photo?personId=    (directory:manage; image body; the family's without personId)
DELETE /v1/admin/directory/households/:householdId/photo?personId=    (directory:manage)
PUT    /v1/admin/directory/people/:personId/account    (directory:manage; memberId or null)
POST   /v1/admin/directory/import/preview              (directory:manage)
POST   /v1/admin/directory/import                      (directory:manage)
GET    /v1/admin/life-posts/:postId/registrations
POST   /v1/admin/life-posts/:postId/registrations
PATCH  /v1/admin/life-posts/:postId/registrations/:registrationId
GET    /v1/admin/life-posts/:postId/registrations/export
GET    /v1/admin/groups
POST   /v1/admin/groups
PATCH  /v1/admin/groups/:groupId
GET    /v1/admin/groups/:groupId/applications
PATCH  /v1/admin/groups/:groupId/applications/:applicationId
GET    /v1/admin/groups/:groupId/memberships
POST   /v1/admin/groups/:groupId/memberships
PATCH  /v1/admin/groups/:groupId/memberships/:userId
GET    /v1/admin/groups/:groupId/materials
POST   /v1/admin/groups/:groupId/materials
PATCH  /v1/admin/groups/:groupId/materials/:assignmentId
GET    /v1/admin/groups/:groupId/attendance
GET    /v1/admin/groups/:groupId/attendance/:date
PUT    /v1/admin/groups/:groupId/attendance/:date
GET    /v1/admin/courses
POST   /v1/admin/courses
PATCH  /v1/admin/courses/:courseId
GET    /v1/admin/courses/:courseId/lessons
POST   /v1/admin/courses/:courseId/lessons
PATCH  /v1/admin/courses/:courseId/lessons/:lessonId
GET    /v1/admin/courses/:courseId/enrollments
PATCH  /v1/admin/courses/:courseId/enrollments/:enrollmentId
GET    /v1/admin/serving/members
GET    /v1/admin/serving/teams
POST   /v1/admin/serving/teams
PATCH  /v1/admin/serving/teams/:teamId
GET    /v1/admin/serving/roles
POST   /v1/admin/serving/roles
PATCH  /v1/admin/serving/roles/:roleId
GET    /v1/admin/serving/assignments
POST   /v1/admin/serving/assignments
PATCH  /v1/admin/serving/assignments/:assignmentId
GET    /v1/admin/serving/availability
POST   /v1/admin/serving/availability
GET    /v1/admin/serving/check-ins
POST   /v1/admin/serving/assignments/:assignmentId/check-in
DELETE /v1/admin/life-posts/:postId
```

The admin event registration list accepts `status`, `query`, `limit`, and
`offset`. Its response contains `items`, `total`, `limit`, and `offset`. It
is ordered by registration time, then id, both newest first, so each
numbered page is a slice of one order. The CSV
export endpoint always returns the complete canonical registration set and is
not paginated.

`POST /v1/admin/life-posts` requires `clientRequestId`, a UUID naming the form
submission (`PATCH` takes none). The backend stores it, unique across posts,
with a hash of the post as stored. The same id again with the same post
returns the post it created, as it is now, without checking its image again, a
write, or a second audit row; the same id with another post returns
`409 idempotency_conflict` (`nextAction: refresh`, `evidence.lifePostId`) and
changes nothing.

`POST /v1/admin/life-posts/:postId/registrations` (an offline registration)
requires `clientRequestId`, a UUID naming the form submission, with
`attendeeName`, optional `attendeeEmail`, `partySize`, and optional `note`. The
backend stores the id, unique per event, with a hash of the details. The same
id again with the same details returns the registration it created, as it is
now, without checking the event, writing, or auditing again, so a retry after
a lost answer succeeds once and never adds a second registration. The same id
with other details returns `409 idempotency_conflict` (`state_conflict`,
`nextAction: refresh`, `evidence.registrationId`) and changes nothing.

```json
{
  "clientRequestId": "0b6f3f8e-4d0a-4c55-9a8e-2f1f6c3d9b21",
  "attendeeName": "Walk-in Guest",
  "attendeeEmail": null,
  "partySize": 2,
  "note": "Called the church office."
}
```

The group, course, group application, membership, material and attendance,
course enrollment, and serving member, assignment, availability and check-in
lists are pages (3.8). Assignments and availability read oldest first and
group meetings by date, newest first; the others last updated first.
Serving teams and roles and a course's lessons are few and answer whole.

The creates `POST /v1/admin/groups`, `/groups/:groupId/materials`, `/courses`,
`/courses/:courseId/lessons`, `/serving/teams`, `/serving/roles`,
`/serving/assignments` and `/serving/availability`, and the member's
`POST /v1/me/serving-availability`, require `clientRequestId`, a UUID naming the
form submission (`PATCH` takes none). The backend stores it with a hash of the
record's normalized details: unique per group for materials, per course for
lessons, per member for availability, and across all records of the kind for
the others. The same id again with the same details returns the record it
created, as it is now, without a write or a second audit row, and before the
checks a repeat would fail (an overlapping assignment or availability record,
a material whose source is gone). The same id with other details returns
`409 idempotency_conflict` (`nextAction: refresh`, `evidence` naming the created
record) and changes nothing. Saving attendance takes no id: it writes one
record per group, meeting and member.

Serving assignment create/update requests submit a canonical member `userId`;
the backend resolves `memberDisplayName` and `memberEmail` from the member
repository. `GET /v1/admin/serving/members` exposes the minimal member directory
under `serving:read` so serving coordinators do not need general member-management
permission or duplicate member profile fields in the scheduling UI.

Group membership routes return canonical membership rows enriched with the
current member display name and email. The update route accepts `active`,
`inactive`, or `leader`; backend service/repository rules own capacity checks,
member profile projection synchronization, idempotency, and audit.

`POST /v1/admin/life-posts/images?clientRequestId=` accepts raw image bytes with
`Content-Type: image/jpeg | image/png | image/webp | image/gif` and returns a
canonical `mediaId` plus a transient `imageUrl` and its small copy
`previewUrl` (the image itself when it has none). Life post mutation
requests save only `imageMediaId`; read responses project `imageUrl` through the
Media service. Production stores the object in R2.

Both image uploads, this one and `POST /v1/admin/media/images`, require
`clientRequestId` in the query: a UUID naming this upload of the file. The
backend stores it, unique across media assets, with a hash of the file's
bytes, name, type and details. The same id again with the same file and
details returns the asset it created, as it is now, and stores no second
object; with another file or other details it returns
`409 idempotency_conflict` (`nextAction: refresh`, `evidence.mediaId`) and
changes nothing.

Both also take `previewBytes` (default 0): how many bytes at the end of the
body are the image's small copy, of the same type. A public, approved image
keeps it as `previewUrl`; other images store none. The backend removes the
place, camera and notes a file carries before it stores either.

Media upload recovery is available to administrators through
`GET /v1/admin/media/cleanup-tasks` (a page, 3.8) and
`POST /v1/admin/media/cleanup-tasks/:cleanupTaskId/retry`. Responses expose the
asset ID, lifecycle status, attempt count, safe error, and timestamps, but never
the internal object-storage key. Each task includes backend-owned `retryable`;
fresh `unbound_upload` candidates and tasks being attempted return `false`, and
retry requests fail with `media_cleanup_not_ready` (409) until
`details.retryAvailableAt`. The backend also retries due tasks by itself; see
[Object Storage](capabilities/object_storage.md).

`PATCH /v1/admin/media/:mediaId` returns `media_asset_state_changed` (409,
`nextAction: refresh`) when another change moved the image or its consent after
this request read it, also while the image's file was being copied; nothing
changes. Read the image again before deciding whether to send the change again.

`GET /v1/admin/media/:mediaId/usages` returns canonical content references for
one media asset under `media:read`. Each item contains only a safe source type,
source ID, display label, and image slot. Life and Public Landing resolve their
own references through feature-owned providers; the response never exposes a
database table, object key, bucket, or private setting payload.

`POST /v1/admin/life-posts/:postId/publish` may ask the backend to notify the
App after the post reaches `published`. Push delivery is a side effect and must
not roll back the publish state if FCM is unavailable.

`POST /v1/admin/life-posts/:postId/notification-translation` generates one
localized notification-copy draft for a Life post before publication. It
requires both Life content edit and AI-use permissions, follows the shared AI
Token limit and audit contract, and rejects published or archived posts.

Admin life-post responses include a non-negative integer `revision`, starting
at `0`. PATCH, publish, review transitions, archive, and delete must
send the latest value as `x-life-post-revision`. Successful aggregate writes
increment it. Missing or malformed headers fail validation; stale values return
`life_post_state_changed` (409). Public and member Life responses omit revision,
and event registration/check-in mutations do not change it.

Publishing is a single aggregate command. The optional `content` object carries
the current editor snapshot; the backend validates and saves that content,
visibility, and `published` state in one revision-guarded write. A client must
not emulate publishing with PATCH followed by publish. Published content can be
changed, returned to draft, archived, or deleted only by an actor with
`life_posts:publish`.

Admin create/update payloads accept `sort` as an integer display
priority. Current UI presets are `0` normal, `50` important, and `100` very
important. The backend stores this as `public_posts.sort` and uses it
for list ordering.

For every admin-authored display priority field, `sort` is a non-negative
integer with a default of `0`. Higher values are returned first. Repositories
must add a domain-specific secondary order and a stable ID tie-breaker. This
contract does not replace canonical order fields such as Bible book
`sortOrder`, and does not apply to transactions, registrations, audit rows, or
other operational history.

Ordered workflow children use `position` instead. `position` is a non-negative
integer, starts at `0`, and is returned in ascending order. It currently
applies to course lessons. Sermon outline order
is represented by its array order and persisted with the same position rule.

```json
{
  "visibility": "members",
  "content": {
    "title": "Members meal",
    "body": "Dinner details for church members.",
    "ctaLabel": "Open details",
    "ctaUrl": "https://example.com/members-meal"
  },
  "notifyApp": true,
  "notification": {
    "title": "Members meal",
    "body": "Dinner details for church members."
  }
}
```

Admin notification operations:

```text
GET  /v1/admin/notifications/deliveries?limit=50&status=retrying&type=life_post_published
POST /v1/admin/notifications/deliveries/retry-due
POST /v1/admin/notifications/deliveries/:taskId/retry
POST /v1/admin/notifications/deliveries/:taskId/cancel
```

`GET /v1/admin/notifications/deliveries` pages by creation time and id, newest
first, with `cursor` and `nextCursor` as in 3.8. It returns delivery tasks
with payload,
audience, preference key, recipient count, attempts, provider evidence, and retry
timestamps. `retry-due` sends the currently due tasks, as the retry scheduler
does: `retrying` tasks whose next attempt is due, and `queued` publish
notifications whose send after the commit failed or never ran, once their
one-minute grace period passed. It returns the processed push results. Single-task retry is limited to failed or
retrying tasks. Cancel is limited to queued or retrying tasks.

### 11.5 Prayer Admin

```text
GET   /v1/admin/prayer-requests
PATCH /v1/admin/prayer-requests/:requestId
POST  /v1/admin/prayer-requests/:requestId/approve
```

The list is a page (3.8), newest first.

`POST /v1/admin/prayer-requests/:requestId/approve` accepts the final optional
`visibility`, `groupId`, `moderationNote`, and `notifyApp` intent. The backend
atomically applies the moderation fields with `status=approved`, then uses the
updated canonical visibility to decide whether a generic prayer update push is
broadcastable. The notification payload must not include private prayer text.

Generic Admin prayer PATCH requests must include at least one moderation field.
Status, visibility, group scope, and moderation-note changes all refresh the
canonical moderator metadata.

Pastoral/admin access to prayer content should be limited and logged.

### 11.6 Pastoral Care Admin

```text
GET   /v1/admin/care-requests
GET   /v1/admin/care-requests/:careRequestId
PATCH /v1/admin/care-requests/:careRequestId
GET   /v1/admin/care-requests/:careRequestId/follow-ups
POST  /v1/admin/care-requests/:careRequestId/follow-ups
```

Required permissions:

- `care:read` for list/detail/follow-up reads.
- `care:manage` for assignment, status, privacy, internal note, and follow-up
  creation.

The list is a page (3.8), last updated first, of the requests this admin may
read: the query itself leaves out other privacy levels, so a page is never
short, and never tells how many requests the admin may not see.

Admin responses may include `internalNote` and `followUps`. Audit payloads
must record only metadata such as status, privacy level, assignee id,
`hasInternalNote`, and `hasNote`, never raw pastoral body text or follow-up
notes.

The follow-up create requires `clientRequestId`, a UUID naming the form
submission, with `note`. The backend stores the id, unique per care request,
with a hash of the trimmed note. A follow-up moves a `submitted` request to
`in_progress` and clears a `nextFollowUpAt` of the church's today or before. Under the care request's row lock it looks for that
id's follow-up before checking the request version: the same follow-up again
returns the one it added, without a write, a second audit row, or a second
change to the request (a retry succeeds although the first add changed the
request); the same id with another follow-up returns `409
idempotency_conflict` (`nextAction: refresh`, `evidence.careRequestId` and
`evidence.followUpId`) and changes nothing.

### 11.7 Giving Admin

```text
GET  /v1/admin/giving/transactions?limit=50&cursor=
POST /v1/admin/giving/transactions/:transactionId/review
GET  /v1/admin/giving/reconciliation
GET  /v1/admin/giving/provider-events?limit=50&cursor=
GET  /v1/admin/giving/statements?limit=50&cursor=
GET  /v1/admin/giving/statements/:statementId
GET  /v1/admin/giving/statements/:statementId/download
POST /v1/admin/giving/statements/:year/generate
GET  /v1/admin/giving/export?year=2026
```

`/v1/admin/giving/reconciliation` supports `year`, `provider`, and
`status=unreconciled|reconciled|needs_review|reviewed`. It returns gross amount,
fees, net deposits, refunded amount, disputed amount, transaction count,
unreconciled count, finance-review count, dispute count, and payout count.

`POST /v1/admin/giving/transactions/:transactionId/review` requires
`giving:manage` and the `reviewKey` of the gift as the admin saw it, and returns
the gift with `reviewedAt` and `reviewedByName`. When the refund, dispute or
payout behind that key has changed since, it returns `409
giving_review_outdated` (`nextAction: refresh`) and changes nothing. A gift
already reviewed is returned as it is, so a retry needs no `clientRequestId`.
Any later change of those facts clears the review.

Transactions, provider events and statements are pages (3.8), newest first.
Transactions take `year`, `status`, `reconciliationStatus`, `category`, `fundId`
and `query`; `reconciliationStatus=needs_review` lists what is still to review; like
`/reconciliation`, that filter covers paid gifts only. The
transactions `summary` covers every gift the filters match, not the page;
without `year` that is every year, and `summary.year` is `null`.

`/v1/admin/giving/export` is a CSV of every gift the filters match, newest
first. It takes the transaction list's filters and no `limit` or `cursor`.

`/v1/admin/giving/provider-events` supports `provider`, `status`, and `query`
filters so finance/admin users can inspect Stripe webhook delivery and
processing state.

`POST /v1/admin/giving/statements/:year/generate` requires `clientRequestId`, a
UUID naming the form submission, with optional `userId`, `donorName`, and
`donorEmail`. The backend stores the id, unique across statements, with a hash
of the year and the normalized donor. Inside the generate's transaction, under
a lock on the id and before any gift is read, the same request again returns
the statement it generated, without a write or a second audit row; the same id
with another year or donor returns `409 idempotency_conflict` (`nextAction:
refresh`, `evidence.statementId`) and changes nothing.

The admin statement download audit records the tax year, the statement's
member `userId` (null for an all-donor or name-only statement),
`hasDonorEmail`, the filename, and the byte length; it never records the
donor's name or email.

Fund creation and updates and statement generation write their audit row in
the same transaction as the change: when the audit write fails, the request
answers a retryable `500` and nothing changed, and the retry makes the change
and audits it once. Reads and exports are audited before the answer; a failed
audit returns no data. Stripe webhook changes are recorded by their provider
event, marked processed in the same transaction, rather than an audit row.

Annual statement downloads still include CSV for app compatibility and now also
include `pdfBase64`, a generated PDF giving statement. Gift totals are
what the church received (10.2); Stripe fees and net deposits are shown in
finance reconciliation rather than deducted from donor statements.

Finance role required.

### 11.8 Audit Logs

```text
GET /v1/admin/audit-logs?actorUserId=&action=&resourceType=&resourceId=&scope=all&limit=50&cursor=
```

The response contains `items` and `nextCursor`. Pagination is ordered by
`createdAt DESC, id DESC`; `cursor` is the opaque composite cursor returned by
the previous page, naming its last record. Clients must not construct a cursor
from a timestamp or infer that the first 50 records are the complete audit
history. A malformed cursor, or one naming a time that does not exist, is
`400 validation_failed`. `scope=changes` leaves out actions that only looked at
something (`.list`, `.view`); downloads and exports stay. `action` matches any part of an action's code, its
characters literally.

It requires `audit:read`. `beforeJson` and `afterJson` of a row about money or
people are `null` unless the admin may also read that kind of record
(`giving:read` for giving rows, `care:read` for care rows and so on).

Audit log should include:

- Admin login events.
- Publishing and archiving content.
- Viewing or exporting giving data.
- Generating annual statements.
- Prayer visibility changes.
- Care request updates and care follow-up creation.
- AI-generated content approval or rejection.

## 12. AI Contract

AI is a backend-owned capability. The App and Admin Web call MBC WalkWith
endpoints only; they never call OpenAI, Gemini, or third-party relay APIs
directly.

Routes:

```text
GET  /v1/admin/ai/status
POST /v1/admin/ai/drafts
POST /v1/member/ai/study
```

AI runtime management routes require `ai:read` or `ai:manage` as appropriate:

```text
GET  /v1/admin/ai/management
PUT  /v1/admin/ai/providers/:providerId
POST /v1/admin/ai/providers/:providerId/test
PUT  /v1/admin/ai/policies/:capability
PUT  /v1/admin/ai/budget
```

Provider keys are write-only. Management responses expose only whether a key is
configured and its last four characters. Provider updates preserve the existing
key when `apiKey` is omitted; clients must not send an empty string to represent
an unchanged credential. AI management records input, output, and total Token
usage; it does not calculate or expose monetary cost.

## 12.1 Content Localization

```text
GET  /v1/admin/content-localizations/:resourceType/:resourceId
PUT  /v1/admin/content-localizations/:resourceType/:resourceId/:locale
POST /v1/admin/content-localizations/:resourceType/:resourceId/:locale/auto-translate
```

The write and auto-translate requests include `sourceVersion`. The backend
rejects missing resources, stale source versions, and fields not allowed for
that resource type. Public Life and sermon endpoints select a current
translation from `Accept-Language`; they fall back to the approved source text.
So do the posts member Life actions answer with (mark read, register, change,
cancel, both check-ins): the App shows that post in place of the one it read.

`GET /v1/admin/ai/status` requires `ai:use` and returns provider status:

```json
{
  "data": {
    "enabled": false,
    "provider": "disabled",
    "model": null,
    "auditEnabled": true,
    "supportedAdminTasks": [
      "sermon_summary",
      "life_post_draft",
      "notification_draft"
    ],
    "supportedMemberTasks": ["bible_study_help", "sermon_qa"]
  }
}
```

`POST /v1/admin/ai/drafts` requires `ai:use`:

Admin task owns its audit resource attribution:

- `sermon_summary` accepts only `sermon`.
- `life_post_draft` accepts only `life_post`.
- `notification_draft` accepts `notification`, or the `life_post` whose publish
  action is being drafted.
- A new unsaved object may omit `resourceId`, but it cannot use an unrelated
  `resourceType`.

```json
{
  "task": "sermon_summary",
  "locale": "zh-Hans",
  "input": {
    "title": "主日讲道",
    "body": "讲道稿或整理内容",
    "reference": "Romans 8:28",
    "audience": "主日会众",
    "context": [
      {
        "label": "Speaker",
        "value": "Pastor John"
      }
    ]
  },
  "resource": {
    "resourceType": "sermon",
    "resourceId": "sermon-id"
  }
}
```

`POST /v1/member/ai/study` requires member authentication:

The task owns its resource attribution: `bible_study_help` must use a
`bible_passage` resource and `sermon_qa` must use a `sermon` resource. A stable
`resourceId` is required so audit records cannot be attributed to an unrelated
feature. Both tasks require a non-empty question, and `bible_study_help` also
requires a non-empty passage reference at the shared API contract boundary.

```json
{
  "task": "bible_study_help",
  "locale": "zh-Hans",
  "input": {
    "reference": "Romans 8:28",
    "question": "这节经文是什么意思？"
  },
  "resource": {
    "resourceType": "bible_passage",
    "resourceId": "rom.8.28"
  }
}
```

AI response:

```json
{
  "data": {
    "task": "bible_study_help",
    "markdown": "## 学习辅助\n\n...",
    "provider": "openai",
    "model": "gpt-4o-mini",
    "safetyNotice": "AI 学习辅助仅供反思，不取代牧养关怀或教会教导。",
    "usage": {
      "inputTokens": 100,
      "outputTokens": 80,
      "totalTokens": 180
    },
    "latencyMs": 1200
  }
}
```

AI safety rules:

- No provider keys or relay secrets in App, Admin Web, SDK, logs, or docs.
- No unsourced theological certainty.
- Admin AI output is a draft only and must be reviewed before publishing.
- Member AI output is study help only and must not replace pastoral care.
- Do not send giving records, payment disputes, annual statements, private care notes, or other high-sensitivity data as AI context.
- Audit logs record task/provider/usage/input summary, not complete prompt or output.
- Provider upstream error bodies are not returned to clients.
- Repeated generation requests return `429 ai_rate_limited` with
  `retry-after`, `x-ratelimit-limit`, `x-ratelimit-remaining`, and
  `x-ratelimit-reset` headers.

## 12. Privacy Requirements by Endpoint

```text
Public without login:
  Local packaged Bible text in the App
  GET /v1/public/landing?locale=en|es|zh-Hans|zh-Hant
  GET /v1/public/events?locale=...                (upcoming public events)
  GET /v1/public/events/:eventId?locale=...       (also after it has ended)
  GET /v1/public/event-recaps?locale=&limit=&cursor=  (past public events with a published recap, latest first)
  GET /v1/public/worship                          (the weekly service: next, latest to watch again, channel)
  GET /v1/public/events/:eventId/share-tags       (HTML head tags; empty if not public)
  GET /v1/public/robots                           (text; served as /robots.txt)
  GET /v1/public/sitemap                          (XML; served as /sitemap.xml)
  GET /v1/settings/public
  GET /v1/bible-knowledge
  GET /v1/sermons
  GET /v1/sermons/facets
  GET /v1/sermons/:sermonId
  GET /v1/sermons/:sermonId/audio
  GET /v1/sermons/recommendations
  GET /v1/life/posts
  GET /v1/life/posts/:postId
  GET /v1/prayer-requests
  POST /v1/prayer-requests
  GET /v1/courses
  GET /v1/courses/:courseId
  GET /v1/groups
  GET /v1/groups/:groupId
  POST /v1/sermons/:sermonId/progress
  GET /v1/bible/verse-notes

Login required:
  /v1/member/auth/*
  /v1/member/ai/study
  /v1/member/life/posts/*
  GET /v1/me/event-registrations
  GET /v1/me/groups
  POST/PATCH /v1/groups/:groupId/applications/*
  /v1/me/courses
  /v1/me/care-requests/*
  /v1/directory/*                                 (the church directory; shown people only)
  /v1/me/directory
  /v1/me/serving-assignments
  /v1/member/notifications/*
  /v1/member/preferences/notifications
  /v1/member/devices/push-token
  /v1/bible/verse-notes write routes without X-External-User-Id
  /v1/member/prayer-requests
  /v1/member/giving/*

Admin required:
  /v1/admin/auth/*
  /v1/admin/ai/*
  /v1/admin/*

Provider callback:
  /v1/webhooks/*
```

AI routes use backend-owned provider configuration and rate limiting.

## 13. Backend Implementation Notes

Current implementation rules:

1. Backend routes live under `backend/src/modules/**`.
2. Shared request/response schemas live under `packages/api_contracts/src`.
3. The route/contract/client/doc matrix lives in the area files
   `packages/api_contracts/src/route_registry_*.ts`, joined by `route-registry.ts`.
4. Add or remove a route only with the matching shared schema, SDK doc, and
   nearest client/repository update.
5. Run `bun run check:contracts` after route changes.
6. Run `bun run typecheck` for TypeScript contract/backend/admin changes.
7. Mock or offline behavior must remain behind explicit local-development
   switches and must not become a second source of truth.

Health endpoint:

```text
GET /v1/health
```

Response:

```json
{
  "data": {
    "ok": true,
    "service": "mbc-walkwith-backend",
    "data": {
      "mode": "postgres",
      "databaseConfigured": true,
      "databaseReady": true
    },
    "timestamp": "2026-05-10T18:30:00Z"
  },
  "meta": {}
}
```

Postgres mode performs a lightweight database query for every health request.
An unreachable database returns HTTP `503`, `ok=false`, and
`databaseReady=false`; deployment scripts must not treat configuration alone as
readiness. Mock mode reports `databaseReady=true` without a database query.

## 14. Production Hardening Decisions

These decisions remain before production launch:

- Whether additional licensed Bible translations should be added beyond the current public-domain seed set.
- Which sermon audio files are public versus member-only.
- Whether production admin auth should add MFA, managed identity, or both.
- Final production object-storage bucket, CDN, and retention rules.
- Final App Store / Google Play review wording for donation and privacy flows.
