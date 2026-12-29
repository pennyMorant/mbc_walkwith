# Growth SDK

状态：三阶段第一版已接入，newcomer follow-up、reading plan 和 sermon discussion guide 的 Admin SDK 已接入

## Scope

Growth SDK 覆盖门徒成长主线相关 client contract：

- newcomer follow-up。
- reading plan。
- sermon discussion guide。

三项都有共享合同、后端接口和 Admin Web 页面。App 用到的接口见 [App SDK](../../packages/app_sdk/README.md)，App 的实现在 App 仓库。

## Newcomer Follow-up Routes

Public/App submission：

- `POST /v1/newcomers`

Admin queue：

- `GET /v1/admin/newcomers`
- `GET /v1/admin/newcomers/:newcomerId`
- `PATCH /v1/admin/newcomers/:newcomerId`
- `GET /v1/admin/newcomers/:newcomerId/follow-ups`
- `POST /v1/admin/newcomers/:newcomerId/follow-ups`

Admin Web helper：

- `apps/admin_web/src/core/api/newcomers.ts`

## Rules

- Public newcomer submission can include `externalUserId`, but it does not create a member account. App clients send the same `ext_` installation id in `X-External-User-Id`; a conflicting body value is rejected. A public submission must include that installation identity, an email, or a phone number so the record remains follow-up capable.
- Public submission responses use `newcomerSubmissionSchema`, not the Admin `newcomerProfileSchema`; App code must not receive contact details, interest, identity links, or assignment fields.
- Admin follow-up notes are admin-only and must not be returned to normal App user profile APIs.
- A follow-up is a note on a contact, without a status or times of its own; the day of the next contact is the profile's `nextFollowUpAt`.
- An Admin follow-up create sends its form's `clientRequestId`: a retry keeps it and gets the first follow-up back; another follow-up under it is `idempotency_conflict`, which keeps the typed note, gives the form a new id and reloads the follow-ups.
- Audit payloads must avoid storing contact content or follow-up note body.
- App and Admin clients must call typed helpers/repositories and parse shared schemas from `packages/api_contracts/src/newcomers.ts`.

## Reading Plan Routes

Public/member read and progress side：

- `GET /v1/reading-plans`
- `GET /v1/reading-plans/:planId/days`
- `POST /v1/reading-plans/:planId/assignments`
- `GET /v1/me/reading-plans`
- `GET /v1/me/reading-plans/:assignmentId`
- `PATCH /v1/reading-plans/assignments/:assignmentId/status`
- `PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId`

Admin plan management：

- `GET /v1/admin/reading-plans`
- `POST /v1/admin/reading-plans`
- `PATCH /v1/admin/reading-plans/:planId`
- `GET /v1/admin/reading-plans/:planId/days`
- `GET /v1/admin/reading-plans/assignments`
- `POST /v1/admin/reading-plans/assignments`

Admin Web helper：

- `apps/admin_web/src/core/api/reading_plans.ts`

## Reading Plan Rules

- A create and an update carry every day of the plan in `days`; its order is the day number.
- Plan days store scripture references only, never Bible text.
- Public plans may be read without login; guest progress must use `X-External-User-Id`.
- Member-only plans require member auth.
- Day progress updates must be idempotent per assignment and day.
- Mine may list published templates in its dedicated discovery surface, must filter plans with an open assignment, and must join through `POST /v1/reading-plans/:planId/assignments`; unjoined templates remain absent from Study home.
- The published-plan list currently has no pagination envelope; App clients request the supported maximum catalog size and must keep an empty discovery result refreshable.
- Reading plan progress updates must not send `completedAt`; the backend sets
  and clears completion time from the submitted status.
- `GET /v1/me/reading-plans` accepts `scope=active|history|all`, `limit`, and an opaque `cursor`; clients preserve `nextCursor` for pagination and pass it back unchanged. It names the page's last plan (open first, then end time, update time and id, newest first), not an offset.
- `GET /v1/me/reading-plans/:assignmentId` returns `canRestart`; clients show
  restart only when the backend confirms that the template is published and no
  open attempt already exists.
- Assignment history uses backend snapshots (`planTitle`, `planDurationDays`, `attemptNumber`) and backend-owned `endedAt`.
- Completed/abandoned assignments cannot be reopened. A restart uses the self-assignment endpoint and creates a new attempt.
- Admin clients must parse schemas from `packages/api_contracts/src/reading-plans.ts`.
- The plan and assignment lists are pages; follow `nextCursor` for the rest.
- A plan create sends its form's `clientRequestId`: a retry keeps it and gets the first plan back; another plan under it is `idempotency_conflict`. An update sends none.

## Sermon Discussion Questions

- `GET /v1/sermons/:sermonId/discussion-guide` and
  `POST /v1/sermon-discussion-guides/:guideId/responses` for the App.
- `GET` and `PUT /v1/admin/sermons/:sermonId/discussion` for the sermon editor
  (`apps/admin_web/src/core/api/sermons.ts`); a save sends back the `revision`
  it read.
- A missing discussion is an empty optional section in the App, not a failure
  of the sermon.
- Clients parse schemas from `packages/api_contracts/src/sermon-discussion-guides.ts`.

## Related Docs

- [../features/newcomer_followup.md](../features/newcomer_followup.md)
- [../features/reading_plan.md](../features/reading_plan.md)
- [../features/sermon_discussion_guide.md](../features/sermon_discussion_guide.md)
