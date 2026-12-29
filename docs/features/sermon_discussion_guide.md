# Sermon Discussion Guide

状态：已接入。讨论题是讲道的一部分：在讲道编辑页里写，和讲道一起保存、一起公开。

## Feature Goal

讲道之后给会友几个问题、可做的行动和祷告方向，让“听完”延伸到“讨论和操练”。

## Non-Goals

- 不替代讲道，不复制讲道文字。
- 没有自己的状态、受众、标题或审核步骤。
- 不做公开评论；个人回应只有本人可见，同工也看不到。

## Source Of Truth

`sermon_discussion_guides`：一篇讲道最多一份。讲道本体归 sermon repository。

## State Model

没有自己的状态。讲道已发布、并且至少有一个问题、行动或祷告时，App 才看得到；讲道撤回后
随之隐藏，内容保留。三类各最多 50 条，问题和行动的 id 在各自列表里唯一。

个人回应（`sermon_discussion_responses`）固定为 `private`。

## Admin Web Surface Boundary

讲道编辑页的“讨论题”折叠部分：问题、行动、祷告各一组，一行一条，留空的行不保存。讲道的
“保存”“发布”“提交审核”按下时，改动过的讨论题先保存，再保存讲道；没改就不发送。讨论题保存
失败时讲道也不保存，所填内容保留。权限与讲道相同：编辑需要 `sermons:update`，讲道已发布时
还需要 `sermons:publish`。

## App Surface Boundary

App 在讲道详情显示讨论题，并让用户写只有自己可见的回应。App 不能修改讨论题，也不把契约错误
当作“没有讨论题”。

私密回应提交失败时保留弹窗和输入内容并允许重试。弹窗带一个提交 ID（`clientRequestId`）：
失败或没有答复后再次提交沿用它，提交成功后或弹窗重新打开时才换新的。

## Backend Service Boundary

- `GET/PUT /v1/admin/sermons/:sermonId/discussion`：整份读取和替换。`expectedRevision` 是读到的
  版本，还没有时为 `null`；别人先保存了就返回 `409 sermon_discussion_guide_state_changed`。
  保存时锁讲道行，两个人同时第一次保存也只会有一份。
- `GET /v1/sermons/:sermonId/discussion-guide`：公开读取；讲道未发布或内容为空时 404。
- `POST /v1/sermon-discussion-guides/:guideId/responses`：保存回应；`questionId` 必须属于当前
  讨论题，在事务内锁定后再核对一次。

## Side Effects

每次保存写一条审计 `sermon_discussion_guide.save`，只有 id 和条数，没有文字。

## Error Model

- `sermon_discussion_guide_not_found`
- `sermon_discussion_guide_state_changed`
- `sermon_discussion_sermon_not_found`
- `sermon_discussion_visibility_denied`
- `sermon_discussion_response_invalid`
- `sermon_discussion_user_required`
- `idempotency_conflict`（同一作者的同一 id 已提交另一份回应）

## Main Logic Chain

同工在讲道页写讨论题 -> 发布讲道 -> App 讲道详情显示 -> 会友或访客写私密回应 -> 后端保存。

## Failure Chains

- 回应要求 `clientRequestId`，按作者唯一（会员，或访客的 `external_user_id`）：答复丢失后用同一
  id 重试，返回第一次的答复，讨论题之后被去掉也一样；同一 id 不同回应返回
  `409 idempotency_conflict`，不指出是哪一份。
- 小组材料用讲道 id 引用它的讨论题；讲道没有讨论题时不能分配。

## Related Docs

- [../domains/sermon_discussion_guide.md](../domains/sermon_discussion_guide.md)
- [sermon_publishing.md](sermon_publishing.md)
- [group_ministry.md](group_ministry.md)
