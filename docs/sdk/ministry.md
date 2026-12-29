# Ministry SDK

## Member Group Materials

- `GET /v1/member/groups/:groupId/materials` is available only to active group
  members and leaders.
- Assignments retain canonical `materialType` and `materialId` references. The
  group feature does not copy the referenced reading plan, sermon guide,
  course, or manual content.

状态：二阶段第一版已接入，三阶段 v2 可用性、到岗和小组材料基础链路已接入

This document covers event attendance, group ministry, course learning, and serving schedule client boundaries.

## Admin Areas

- Admin Ministry API helper should own groups, courses, serving, and attendance requests.
- Serving Admin assignment intents submit `userId` without duplicating member
  name/email. The backend serving-scoped member directory supplies picker data,
  and the service derives assignment projection fields from member state.
- Admin Serving transport lives in `apps/admin_web/src/core/api/serving.ts` and
  parses member, team, role, assignment, availability, and check-in responses
  with shared contract schemas. Vue components do not call `fetch` directly.
- Admin creation commands snapshot normalized intents before transport; late
  results refresh canonical queries without clearing newer form edits, and
  mutation feedback is isolated by serving command type.
- The group, group material, course, lesson, serving team, role, assignment and
  availability forms each own a `clientRequestId` (UUID) sent with the create,
  never with an update. It stays while the admin retries a failed or
  unanswered create and is replaced after a success or when the form is reset:
  the backend returns the record a lost answer already created and refuses the
  same id with other details (`idempotency_conflict`, `nextAction: refresh`),
  which keeps what was typed, gives the form a new id and reloads its list
  ([Admin SDK](admin.md#errors)). A success replaces it even when the form was
  edited meanwhile and keeps its text (`renewUsedSubmission`).
- The Admin workspace keeps an unfiltered assignment directory for selectors and
  an unfiltered check-in directory for correction decisions. Table filters only
  change presentation queries and cannot redefine whether an existing check-in
  requires a correction reason.
- Pages must submit typed intent and refresh canonical state after mutations.
- Bulk exports use the backend data export capability.
- Group Admin Web helpers live at `apps/admin_web/src/core/api/groups.ts` for
  group/application/membership state and `group_activity.ts` for material and
  attendance subresources.
- The helper parses group, application, membership, material, and attendance
  responses with shared schemas; Vue components never call `fetch` directly.
- Group v2 Admin routes include material assignments
  (`/v1/admin/groups/:groupId/materials`) and attendance: the meetings
  (`/v1/admin/groups/:groupId/attendance`) and one meeting by its date
  (`/attendance/:date`).
- Canonical Admin membership routes are
  `/v1/admin/groups/:groupId/memberships` (`POST` adds a member) and
  `/v1/admin/groups/:groupId/memberships/:userId`; status mutations are
  backend-owned and return the complete membership projection.
- One meeting's attendance comes with its whole roster from the backend; the
  page does not build it from the membership list.
- Group Admin mutations carry the selected group id and a monotonic operation id
  in controller context. Late results may invalidate canonical queries but must
  not change the active group's feedback or command forms; switching groups
  resets material and attendance intents.
- An attendance save sends `presentUserIds` only. The backend resolves the
  names and refuses anyone not on the meeting's roster.

## Rules

- App does not write final attendance, membership, enrollment, or serving assignment state.
- App group apply action submits an application intent only; backend approval writes
  membership and member `fellowshipGroupId`.
- App group withdrawal submits only a `withdrawn` intent for the signed-in
  member's own submitted application.
- Group material assignments store `materialType` and `materialId` only; they do
  not copy reading plan, sermon discussion guide, or course source content.
- Non-manual material creation and source changes must resolve the referenced
  reading plan, sermon discussion guide, or course through its repository owner.
  Source changes submit `materialType` and `materialId` together so concurrent
  edits cannot create an unvalidated mixed reference.
- Group attendance is backend-owned; one save writes one audit row.
- App course enroll action submits an enrollment intent only; backend returns
  canonical `enrolled` / `waitlisted` / `completed` state and progress.
- Retrying an existing active course enrollment returns the same canonical
  enrollment even if the course has since closed; a closed course rejects only
  a new enrollment intent.
- Course projections reject progress on non-learning enrollment states; when an
  enrollment leaves `enrolled` / `completed`, backend progress is reset to zero.
- Admin course mutation results are scoped by selected course and command type;
  late results may invalidate their own cache but cannot overwrite another
  course's editor, lesson draft, filters, or mutation feedback.
- App serving confirm / leave actions submit intents only; backend writes
  canonical assignment status and the repository maps the returned assignment.
- QR check-in results must be confirmed by backend response.
- Course materials require signed URLs and visibility checks.
- Serving notifications and confirmations are separate from the assignment source of truth.
- Serving availability and check-in records are backend-owned. Member App only
  submits intent; Admin can correct check-in state through backend routes.
- Member check-in requests only submit `status=checked_in` and an optional note;
  clients must not provide `checkedInAt`, `pending`, or `missed`.
- Member check-in reads use `/v1/me/serving-check-ins`; the backend derives the
  member filter from the bearer session, never from a client-supplied user id.
- Admin may correct check-in state, but backend normalizes timestamps: checked-in
  records retain or receive a server timestamp, while pending/missed clear it.
- Admin corrections to an existing status or timestamp require a non-empty note;
  members cannot overwrite an admin-owned `missed` state.
- The shared serving response schemas enforce required fields, time ordering,
  email and check-in timestamp invariants for every client.
- A refusal because the assignment changed (`serving_assignment_not_found`,
  `serving_assignment_conflict`, `serving_check_in_invalid`, and
  `serving_permission_denied` for an assignment given to someone else) has
  `nextAction: refresh`. Clients reload; they never work out overlaps.
- Check-in audit payloads must store `hasNote`, not raw correction notes.

## Related Features

- [../features/event_attendance.md](../features/event_attendance.md)
- [../features/group_ministry.md](../features/group_ministry.md)
- [../features/course_learning.md](../features/course_learning.md)
- [../features/serving_schedule.md](../features/serving_schedule.md)
