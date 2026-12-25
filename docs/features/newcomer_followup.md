# Newcomer Follow-up

状态：三阶段第一版已接入，后端基础闭环、Admin Web 第一版和 App Life 提交入口已接入

## Feature Goal

让新朋友从第一次留下资料开始，能被教会同工有序跟进、邀请、关怀，并在合适时进入会员资料、成长路径、小组、课程或关怀系统。

## Non-Goals

- 不替代会员资料。
- 不替代长期牧养关怀。
- 不做营销 CRM 或群发骚扰。
- 不公开新人名单给无权限用户。
- 不把游客自动变成正式会友。

## Owners

- Product owner：新朋友接待和牧养团队。
- Backend owner：newcomer follow-up service。
- Surface owners：Public Web new friend entry，App Life/Mine，Admin People。
- Source of truth owner：backend newcomer follow-up repository。

## Source Of Truth

新朋友资料、状态、来源、负责人、联系记录、下一步动作、转会员记录和进入成长路径记录以后端 newcomer follow-up repository 为准。

公开提交响应使用独立的最小 projection，只返回提交 ID、显示名、初始状态和创建时间；联系方式、兴趣、external user id、负责人、会员关联和转接状态只保留在后端/Admin contract，不进入 App submission DTO。

会员账号和资料归 `member_profile`；关怀请求和内部牧养备注归 `pastoral_care`；成长路径归 `discipleship_journey`。

## State Model

Newcomer profile：

- `new`
- `assigned`
- `contacted`
- `visited`
- `invited_to_group`
- `invited_to_course`
- `in_discipleship`
- `converted_to_member`
- `paused`
- `closed`

Follow-up item：

- `planned`
- `completed`
- `missed`
- `cancelled`

Conversion：

- `none`
- `linked_existing_member`
- `created_member`
- `declined`

## Capability Contracts

- `notification_delivery` 用于新朋友提交提醒、负责人提醒和下一次联系提醒。
- `scheduled_notification` 用于跟进到期提醒。
- `data_export` 用于授权的新朋友名单导出。
- `audit_log` 用于负责人、状态、隐私和转会员操作。

## App Surface Boundary

App 可以：

- 让未登录访客或已登录会友提交新朋友资料。
- 使用 external user id 绑定未登录提交。
- 展示自己提交的基础状态，例如“已收到”“同工将联系你”。
- 登录后请求把自己的新人记录关联到会员账号。
- 欢迎表单带一个提交 ID（`clientRequestId`）：失败或没有答复后再次提交沿用它，提交
  成功后或表单重新打开时才换新的，所以重试不会多建一份新朋友资料。后端以
  `idempotency_conflict` 拒绝时，表单显示共用的“已送出”提示；App 不显示新朋友列表，
  `nextAction: refresh` 没有可重新读取的内容。

App 不可以：

- 查看其他新朋友资料。
- 查看内部跟进备注。
- 自己改负责人或转会员状态。

## Admin Web Surface Boundary

Admin Web 可以：

- 查看新朋友队列。
- 分配跟进负责人。
- 添加联系记录和下一次联系时间。
- 标记状态。
- 邀请加入小组、课程或成长路径。
- 将新朋友链接到已有会员或创建会员候选。

Admin Web 不直接决定小组成员关系、课程报名最终状态或成长路径任务完成状态。

当前代码第一版已接入 `/newcomers` 后台页面，支持列表筛选、详情抽屉、状态更新、负责人/下次跟进、转会员状态和跟进记录创建。关联会员用共享会友选择器按姓名或邮箱选择（需要 `users:read`，否则说明需要权限），已保存的关联显示会友姓名。状态、跟进结果和来源按 `newcomerLabel.*` 显示本功能自己的词。邀请小组、课程或成长路径的受控 intent 后续接入对应 feature 后再开放。

列表筛选通过共享筛选栏生效：选择项选中即查询，搜索和文本条件在停止输入后查询，不逐字符请求后端；查询只读取已生效的筛选快照；“清除筛选”一步回到默认条件。刷新当前快照失败时保留最后一次成功列表，并在列表内提供重试。

详情抽屉分别呈现资料更新错误、跟进记录首次加载错误和已有记录刷新错误。异步更新或新增跟进完成时，只能更新发起操作时对应的新朋友；管理员已切换到另一条记录时，不得覆盖选择或清空当前表单。

## Backend Service Boundary

后端负责：

- 新朋友资料校验和去重提示。
- external user id 与会员账号关联。
- 状态流转。
- 负责人权限。
- 跟进记录和隐私控制。
- 校验跟进记录时间语义：非 completed 状态必须有 plannedAt，且不能携带 completedAt。
- 转接到 member、group、course、discipleship 或 care 的受控 intent。
- 审计：`newcomer.submit` 审计行由 service 构建（`newcomer_audit.ts`），repository
  在建资料的同一事务内写入；审计写入失败时资料一起回滚。`newcomer.update` 和
  `newcomer.follow_up.create` 相同。
- 跟进与状态：保存跟进和随之的状态推进（`completed` 跟进把 `new`/`assigned` 推进到
  `contacted`）在同一事务内完成，并锁定新朋友资料行：不会只保存跟进，也不会覆盖同时
  做出的状态修改。推进了状态时另写一行 `newcomer.update` 审计（含前后快照），两行一起
  写入或都不写。
- 提交幂等：访客没有账号，`clientRequestId` 单独唯一（`client_request_id` 的唯一
  索引，UUID v4 无法猜到），连同全部字段（含安装的 external user id）的哈希存在资料
  行上。创建事务内先取这个 id 的 advisory lock 再查找已有资料。同一 ID 和内容重发得到第一次的答复（ID、所送姓名、状态 `new`、创建时间），
  不显示之后的跟进，不建第二份、不再审计；两个同时到达的相同请求只建一份。同一 ID
  内容不同或来自另一安装返回 `409 idempotency_conflict`（`nextAction: refresh`），
  不指出已有资料，也不改动任何记录。
- 后台跟进创建同样要求 `clientRequestId`，按新朋友唯一：同一 ID 同一跟进返回第一次添加的
  跟进，不再写入、审计或推进状态；同一 ID 不同跟进返回 `409 idempotency_conflict`，不改动
  任何记录。Admin 跟进表单重试时保留 ID，添加成功或打开另一位新朋友后换新 ID；ID 被拒绝时
  保留所填内容、换新 ID 并重新加载。

## Side Effects

- 新朋友提交后通知负责同工。
- 跟进到期提醒。
- 转会员或关联会员审计。
- 授权导出。

## Lifecycle And Recovery

新朋友记录可以从 `new` 进入 `assigned`，再进入联系、邀请、成长路径或转会员。关闭记录不删除历史跟进。误关联会员时需要管理员纠正并写审计。

## Error Model

- `newcomer_not_found`
- `newcomer_assignee_invalid`：负责人不是已有的后台账号（400）。
- `idempotency_conflict`：这个提交 ID 已用不同内容或从另一安装送出；或后台跟进的提交 ID 已添加
  另一条跟进。
- `newcomer_duplicate_candidate`
- `newcomer_assignment_required`
- `newcomer_transition_invalid`
- `newcomer_permission_denied`
- `newcomer_member_link_conflict`
- `newcomer_followup_invalid`

## Main Logic Chain

新朋友提交资料 -> 后端保存 newcomer profile -> 通知接待/牧养负责人 -> Admin 分配跟进人 -> 同工记录联系和下一步 -> 邀请参加小组、课程或活动 -> 分配成长路径 -> 合适时关联或创建会员 -> 原记录保留历史。

## Failure Chains

- 重复邮箱或电话只提示候选，不自动合并。
- 未登录提交必须有 external user id 或 contact method。
- 无权限同工不能查看或导出新朋友资料。
- 跟进通知失败不改变 newcomer 状态。
- 转会员失败时 newcomer 状态保持原值并提示可重试。

## Verification Checklist

- 新人、会员、关怀三类 source of truth 分开。
- 未登录 external user id 能绑定提交记录。
- 状态变更和负责人变更有审计。
- 内部跟进记录不返回给普通 App。
- 公开提交响应不返回联系方式、兴趣、external user id 或任何 Admin-only 字段。
- 同一提交 ID 重发得到第一次的答复（同工改动状态后仍为 `new`），只有一份资料和一条
  `newcomer.submit` 审计；内容不同或来自另一安装返回 409 且不含资料 ID；两个同时到达的
  相同请求只建一份；审计写入失败时不留资料（路由测试和 Postgres 集成测试）。App 重试
  沿用提交 ID，成功后或重新打开表单换新的（App 测试）。
- PATCH 只写入请求携带字段，不能用先读后整行回写覆盖并发更新。
- 转接小组、课程、成长路径只提交 intent，不直接写其他 feature 私有状态。
- 列表筛选不逐字符触发请求；筛选快照、清空和刷新都由 Feature 查询 owner 执行。
- 列表或跟进记录后台刷新失败时保留最后一次成功数据，并提供上下文内重试。
- 异步跟进结果不能清空或覆盖另一个新朋友的详情表单。

## Related Docs

- [../domains/newcomer_followup.md](../domains/newcomer_followup.md)
- [../domains/member_identity.md](../domains/member_identity.md)
- [../domains/privacy.md](../domains/privacy.md)
- [member_profile.md](member_profile.md)
- [pastoral_care.md](pastoral_care.md)
- [discipleship_journey.md](discipleship_journey.md)
- [group_ministry.md](group_ministry.md)
- [course_learning.md](course_learning.md)
- [notification_delivery.md](notification_delivery.md)
