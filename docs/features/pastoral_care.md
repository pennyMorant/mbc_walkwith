# Pastoral Care

状态：第一版已落地

## Feature Goal

让会友提交关怀请求，让牧者或授权同工分配负责人、记录跟进、设置下一步和保护隐私。

## Non-Goals

- 不做医疗、法律或心理治疗记录系统。
- 不公开关怀记录给普通会友。
- 不把关怀备注推送到通知 payload。

## Owners

- Product owner：牧养同工。
- Backend owner：pastoral care service。
- Surface owners：App Life/Mine，Admin People。

## Source Of Truth

关怀请求、负责人、跟进记录、隐私等级、下一次跟进时间和状态以后端 pastoral care repository 为准。

## State Model

- request：`submitted`、`assigned`、`in_progress`、`resolved`、`archived`
- follow up：`planned`、`completed`、`cancelled`
- privacy：`pastoral_only`、`assigned_team`、`admin_restricted`

## Capability Contracts

- `scheduled_notification` 用于负责人提醒。
- `notification_delivery` 用于会友状态更新。

## App Surface Boundary

App Life 在会友登录后提供提交关怀请求和查看自己的请求状态。App 只接收 member-safe summary，不展示 `internalNote` 或 `followUps`。
会友列表的 `status` 和 `limit` 必须由 member query contract 校验，后端不得忽略 App 的分页意图。
关怀请求表单带一个提交 ID（`clientRequestId`）：失败或没有答复后再次提交沿用它，提交成功后或表单重新打开时才换新的。后端以 `idempotency_conflict` 拒绝时，表单显示共用的“已送出”提示，App 按 `nextAction: refresh` 重新读取我的关怀请求。

## Admin Web Surface Boundary

后台 Care 页面提供关怀队列、状态筛选、分配负责人、隐私等级、下一步、内部备注和跟进记录创建。页面只调用 admin API helper，不直接判断最终隐私权限。
负责人选择读取 `/v1/admin/care-assignees` 的最小目录，只包含具备 `care:manage` 的活跃管理员 ID 和姓名，不复用完整管理员用户列表。
状态、隐私等级和跟进结果按 `careLabel.*` 显示本功能自己的词（`submitted` 读作“新请求”）。
关怀队列不内嵌 follow-up 正文；打开记录后通过独立、隐私校验且有访问审计的 follow-up API 加载。

## Backend Service Boundary

后端负责 member/admin API、隐私权限、负责人、状态流转、跟进记录和审计。第一版已实现请求提交、后台更新、跟进记录和审计元数据；负责人提醒和会友状态通知留给 notification delivery 阶段接入。

- 负责人 ID 必须是有效 Admin UUID，显示名称不能代替权限判断。
- `planned` 跟进必须提供 `plannedAt`；非 `completed` 跟进不得提供 `completedAt`。
- 完成跟进推动请求进入 `in_progress` 的决定属于 care service；repository 只原子执行 service 给出的写入意图。
- 请求提交、后台更新和跟进创建的审计行由 care service 构建（`care_audit.ts`），repository 在改动的同一事务中写入；完成跟进推动请求状态时，跟进行和状态变更行一起写入，要么都写入要么都不写。审计写入失败时改动回滚，请求返回可重试的 500。
- 后台跟进创建要求请求体带 `clientRequestId`（一次表单提交一个 UUID）。跟进行保存这个 id（按关怀请求唯一）和规范化跟进（去空格的正文、状态、计划和完成时间）的哈希。repository 持有关怀请求行锁后先按 id 查找，再检查请求版本：同一 id 同一跟进返回第一次添加的跟进，不写入、不审计、不再推动状态，所以第一次已推动请求版本时重试仍然成功；同一 id 不同跟进返回 `409 idempotency_conflict`（`evidence.careRequestId`、`evidence.followUpId`），不改动任何数据。管理员仍须有权查看该请求。Admin Web 跟进表单在重试时保留同一个 id，表单重置（添加成功、打开其他请求或关闭面板）后换新 id；收到要求刷新的冲突时重新加载请求和跟进，其中 `idempotency_conflict` 还会保留所填内容并换新 id，可以再次提交。
- 会友提交要求请求体带 `clientRequestId`（一次表单提交一个 UUID）：后端把它和标题、正文、隐私等级的哈希存在请求行上，按会友唯一（`uq_care_requests_client_request`，`user_id` 与 `client_request_id` 的唯一索引）。创建事务内先取这个 id 的 advisory lock，再按会友和 id 查找：同一会友以同一 id 和内容重发得到这条请求现在的会友摘要，不建第二条、不再审计；两个同时到达的相同请求只建一条。同一 id 内容不同返回 `409 idempotency_conflict`（`nextAction: refresh`，`evidence.careRequestId` 为会友自己的请求），不改动任何记录。

后台关怀读取不是单纯的页面权限：

- `owner`、`admin` 可以读取和管理所有关怀隐私等级。
- `pastor` 可以读取和管理 `pastoral_only`、`assigned_team`，但不能读取或修改 `admin_restricted`。
- `content_editor`、`viewer`、`finance` 默认没有 `care:read` 或 `care:manage`。
- `assigned_team` 以后允许被分配负责人读取；具体负责人身份以后端保存的 `assigneeAdminUserId` 为准。
- Admin Web 可以根据权限隐藏入口，但最终可见性必须由后端 service 强制执行。

## Side Effects

- 审计记录访问和修改。
- 后续接入负责人提醒。
- 后续接入会友状态通知。

## Lifecycle And Recovery

请求提交后可分配负责人。跟进记录不可静默删除，只能更正或归档。归档后保留审计。

## Error Model

- `care_request_not_found`
- `idempotency_conflict`：这个提交 ID 已用不同内容送出（会友的关怀请求或后台跟进）；App 提示关闭表单重新打开，并重新读取我的关怀请求。
- `care_privacy_denied`
- `care_assignee_required`（后续负责人强校验）
- `care_assignee_invalid`
- `care_request_state_conflict`
- `care_follow_up_invalid`（后续细化跟进计划校验）

## Main Logic Chain

会友提交关怀请求 -> 后端保存 submitted -> 同工分配负责人 -> 负责人记录跟进 -> 后端更新状态和下一步 -> App 显示自己的公开状态。

## Failure Chains

- 无权限同工不能查看 restricted 请求。
- 无权限角色即使能登录后台，也不能通过 admin API 读取关怀列表或跟进记录。
- 有 `care:read` 的牧者不能读取或修改 `admin_restricted` 记录。
- 提醒失败不删除跟进计划。
- 状态冲突返回当前 canonical state。
- 更新和跟进创建使用递增 `version` 并发守卫；冲突后重新读取并先复核当前隐私权限，再返回脱敏 canonical evidence。

## Verification Checklist

- App 不展示内部备注。
- 同一会友以同一提交 ID 重发只有一条请求和一条提交审计，内容不同返回 409，另一会友的同一 ID 另建一条；两个同时到达的相同请求只建一条（路由测试和 Postgres 集成测试）。App 重试沿用提交 ID，成功后或重新打开表单换新的（App 测试）。
- 访问和修改关怀记录有审计。
- 隐私等级由后端强制执行。
- 审计 payload 只记录 `hasBody`、`hasInternalNote`、`hasNote` 等元数据，不记录关怀正文、内部备注或跟进正文。
- 列表审计不记录管理员原始搜索词或被筛选会员 ID，只记录存在性和长度。
- 更新审计保留脱敏 before/after；跟进推动主请求状态时另记主请求状态审计。
- 审计写入失败时请求返回 500，状态不变；重试只做一次改动并只审计一次。
- 负责人提醒接入后可重试。

## Related Docs

- [../domains/pastoral_care.md](../domains/pastoral_care.md)
- [../domains/privacy.md](../domains/privacy.md)
- [../domains/member_identity.md](../domains/member_identity.md)
