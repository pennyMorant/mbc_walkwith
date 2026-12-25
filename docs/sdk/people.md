# People SDK

状态：第一版已落地

This document covers member profile, notification preference linkage, and pastoral care client boundaries.

## Mobile Areas

- Mine profile page.
- Mine profile and preference cards.
- System notification permission entry.
- Life/Mine care request section.
- Device token registration and logout cleanup.

## Admin Areas

- Member list, member detail, role/status management, Care page request queue, care follow-up drawer, and privacy-gated access.

## Implemented SDK Boundaries

- Admin member list parses the minimal `MemberListItem` contract. Phone,
  address, emergency contact, and notification preferences are fetched only
  through `GET /v1/admin/members/:memberId` after an operator opens a member.
- Admin member create and update use shared contracts; member retention uses
  `inactive` or `blocked`, and the SDK exposes no member hard-delete helper.
- Concurrent Admin create or email update collisions return the stable
  `member_email_conflict` feature error; the API helper does not parse provider or SQL errors.
- Admin member create sends a `clientRequestId` (UUID) from the member form
  (`MemberEditorForm.clientRequestId`, `memberCreatePayloadFromForm`); update
  sends none. The id stays while the admin retries a failed or unanswered
  create and is replaced when the form is reset or a member is loaded into it
  (after success): the backend returns the member a lost answer already
  created and refuses the same id with other details (`idempotency_conflict`,
  `nextAction: refresh`), which reloads the member list and gives the open
  form a new id ([Admin SDK](admin.md#errors)).
- Notification recipient eligibility uses a dedicated member repository query
  rather than reusing the admin member list payload.
- Mobile `CareRepository` uses `GET /v1/me/care-requests` and `POST /v1/me/care-requests` with `MemberSession`. The submission carries the sheet's `SubmissionId` as `clientRequestId` ([Prayer SDK](prayer.md)).
- Member care list query supports backend-validated `status`, `limit` and `cursor` only; `CareRepository.fetchMine` reads every page; member identity always comes from the bearer session.
- Mobile `CareRequestDto` maps only member-safe summary fields and ignores admin-only fields.
- Member care response parsing is strict: malformed envelopes or item
  shapes, unsupported status/privacy values, invalid ISO timestamps, and
  timestamps that move backward fail visibly. The App never invents fallback
  care timestamps or silently drops malformed requests.
- Care `status` and `privacyLevel` are the `CareRequestStatus` and
  `CarePrivacyLevel` enums (`careRequestStatusSchema`, `carePrivacyLevelSchema`
  in `care.ts`). `CareRequest.isActive` owns the open-request rule, the
  repository serializes the chosen privacy level through its wire, and unknown
  values fail the request.
- Admin Web `core/api/care.ts` uses shared contract schemas for care list, update, follow-up list, and follow-up create.
- Admin follow-up create sends a `clientRequestId` (UUID) from the follow-up
  form (`CareFollowUpEditorForm.clientRequestId`). It stays while the admin
  retries a failed or unanswered add and is replaced whenever the form resets
  (after a follow-up is added, or another request is opened or the panel
  closed): the backend returns the follow-up a lost answer already added and
  refuses the same id with another follow-up on that request
  (`idempotency_conflict`, `nextAction: refresh`), which reloads the requests
  and follow-ups and gives the open form a new id
  ([Admin SDK](admin.md#errors)).
- Admin care list returns an empty `followUps` collection; follow-up text is fetched only from the audited subresource endpoint.
- Care assignee selection uses the minimal `/v1/admin/care-assignees` directory and never relies on free-text names.
- Care assignee IDs use Admin UUIDs. Planned follow-ups require `plannedAt`, and only completed follow-ups may send `completedAt`.
- Admin pages must not call raw `fetch` for care routes.

## Rules

- Member role and permission changes are admin/backend only.
- Member list/detail reads remain backend-authorized and audit-logged; clients
  must not reconstruct a full profile from list rows.
- Care follow-up notes must not be returned to normal mobile profile APIs.
- Device token failures should not block member login.
- Sensitive exports and care access must preserve audit evidence.

## Related Features

- [../features/member_profile.md](../features/member_profile.md)
- [../features/pastoral_care.md](../features/pastoral_care.md)
- [../features/notification_delivery.md](../features/notification_delivery.md)
