# Prayer Moderation

状态：二阶段第一版已接入，App 提交/查看、Admin 审核/隐藏/归档和后端隐私边界基础闭环已接入

## Feature Goal

让会友提交代祷请求，让同工按隐私等级审核、展示、隐藏和归档代祷内容。

## Non-Goals

- 不做公开社交评论区。
- 不默认公开任何代祷内容。
- 不把私密代祷长期缓存到普通 App storage。

## Owners

- Product owner：牧养/代祷同工。
- Backend owner：prayer moderation service。
- Surface owners：App Life/Mine，Admin Ministry。

## Source Of Truth

代祷内容、提交人、可见性、审核状态、隐藏状态和归档状态以后端 prayer repository 为准。

## State Model

- `pending`
- `approved`
- `hidden`
- `archived`

## Capability Contracts

- `notification_delivery` 用于审核结果和更新提醒。

## App Surface Boundary

App 提交代祷、显示我的代祷和我可见的已审核代祷。App 不决定公开范围。
会话恢复完成前，代祷表单既不按访客也不按会友显示，提交按钮保持禁用。

代祷表单带一个提交 ID（`clientRequestId`）：失败或没有答复后再次提交沿用它，提交成功后
或表单重新打开时才换新的，所以重试不会多建一条代祷。后端以 `idempotency_conflict`
拒绝（这个 ID 已用不同内容送出）时，表单显示共用的“已送出”提示，App 按
`nextAction: refresh` 重新读取公开代祷和我的代祷。

App 对后端代祷 DTO 使用严格映射，坏响应必须显式失败，不能退化为空列表、空 ID
或 1970 时间。我的代祷与共享代祷合并时按 `id` 去重；两次请求之间发生审核更新
时，以 `updatedAt` 最新记录为 canonical 显示版本。

## Admin Web Surface Boundary

后台展示待审核列表、敏感标记、审核动作、隐藏、归档和审计。状态和可见范围按 `prayerLabel.*` / `visibilityLabel.*` 显示本功能自己的词（`pending` 读作“待审核”，不借用服事签到的“待到岗”）；没有小组查看权限时，审核抽屉说明需要权限，不要求输入小组 ID。

列表筛选通过共享筛选栏生效：选择项选中即查询，搜索和文本条件在停止输入后查询，不逐字符请求后端；查询只读取已生效的筛选快照；“清除筛选”一步回到默认条件。首次查询失败显示可重试错误；刷新已成功加载的快照失败时保留代祷列表，不把失败渲染成空队列。

审核、批准、隐藏、归档和删除是互斥命令。命令必须携带发起时的代祷请求 ID 和表单快照；异步结果只能更新仍然打开的同一条记录，不能重新打开已关闭抽屉、覆盖后来选择的记录或关闭后来打开的记录。查询错误留在列表，命令错误留在审核抽屉。

## Backend Service Boundary

后端负责默认私密、可见性、审核状态、身份权限、敏感数据保护和审计。

访客提交代祷与其他匿名写入共用一套限流（按安装 ID 和 IP，见
[../operations.md](../operations.md)），超过时返回
`429 anonymous_write_rate_limit_exceeded`；会友提交不受它限制。

祷告开关 `features.prayerEnabled` 关闭时，prayer service 先问 settings 模块的
`FeatureSwitches`，拒绝访客和会友的新代祷请求（`POST /v1/prayer-requests`，
目前唯一的会友/访客代祷写入），返回 `409 feature_disabled`，不写入任何记录。
读取（含公开代祷墙）和后台审核、批准、隐藏、归档、删除不受开关影响。开关每次
请求都重新读取，管理员改动后下一个请求就生效。规则见
[../api.md](../api.md) 3.10。

提交按 `clientRequestId` 幂等（限流和开关检查仍在最前）。后端把它和所请求字段（标题、正文、
可见性、小组、提交者姓名和邮箱）的哈希存在代祷行上，唯一约束为
`UNIQUE NULLS NOT DISTINCT (author_user_id, client_request_id)`：会友各自一个范围，
访客没有账号，共用一个范围（UUID v4 无法猜到）。创建事务内先取这个 id 的 advisory
lock，再按提交者和 id 查找已有代祷，两个同时到达的相同请求只建一条代祷、一条审计。同一
提交者以同一 ID 和内容重发得到第一次的答复：所送内容、那条代祷的 ID 和创建时间，状态仍
为 `pending`，不显示之后的审核，不再写入或审计。同一 ID 内容不同返回
`409 idempotency_conflict`（`nextAction: refresh`），不指出已有代祷，也不改动任何
记录；另一会友或访客的同一 ID 属于另一范围，查不到这条代祷。

批准是一个原子 moderation intent：后台可以同时提交最终 `visibility`、
`groupId`、审核备注和 `notifyApp`。后端先在同一次 canonical 更新中写入最终
审核状态与范围，再根据更新后的记录判断通知 audience；不能先批准旧范围、再由
前端补写可见性。

Postgres 对同一代祷请求的 moderation 使用行锁事务，避免两名管理员的 partial
update 互相覆盖。状态、可见性、group scope 或审核备注任一变化，都必须更新
`moderatedAt` 和 `moderatedByAdminUserId`。

代祷改动的审计行由 prayer service 构建（`prayer_audit.ts`），repository 在改动的
同一事务内写入：会友提交、审核、批准、隐藏、归档和删除。审计写入失败时改动一起回滚，
请求返回可重试的 500；重试只改动一次、只审计一次。路由不审计改动，只在返回后台列表
前写列表查看的审计。

## Side Effects

- `public` 代祷通知可投递给公开受众，`members` 代祷通知只投递给会友。
- `private` 和 `group` 在没有解析出明确收件人前不得退化为全体会友广播。
- 审计提交、审核、批准、隐藏、归档和删除，审计行与改动在同一事务内提交。
- 要求推送且可广播的批准，在批准事务内写入通知（notification outbox）：各语言的
  通知消息、会友 inbox 条目和 `queued` 的推送 delivery task 与批准、审计行一起提交或
  回滚，provider 调用不进入事务。审计失败而回滚的批准不留下任何通知；重试只排一次、
  发送一次。delivery dedupe key `prayer_update_published:{id}:{locale}` 让重复批准
  不再排队或发送。
- 批准的审计行记录通知意图（`requested`、`type`，不可广播时记录 `reason` 和
  `visibility`），不记录投递结果；投递结果在 notification delivery task 和日志中。
- 提交后路由立即发送排队的任务。发送失败只记日志，不回滚批准；发送失败或提交后进程
  中断时任务保持 `queued`，在宽限期（1 分钟）后由 retry scheduler 领取并只发送一次。

## Lifecycle And Recovery

提交后状态为 `pending`，可见性默认私密。审核动作可改变状态但保留历史。归档不物理删除审计。
审计只记录状态、可见性、长度和存在性等必要元数据，不记录正文、审核备注、提交者姓名或管理员搜索原文。

列表刷新失败保留最后一次成功快照。管理员切换或关闭审核对象后，旧命令仍可在后端完成并刷新列表，但旧结果和错误不得写入当前抽屉。

## Error Model

- `feature_disabled`：祷告开关已关闭，提交被拒绝；App 刷新公开设置，提交入口消失。
- `idempotency_conflict`：这个提交 ID 已用不同内容送出；App 提示关闭表单重新打开，并
  重新读取代祷列表。
- `prayer_request_not_found`
- `prayer_visibility_denied`
- `prayer_invalid_visibility`
- `prayer_moderation_required`

## Main Logic Chain

会友提交代祷 -> 后端保存 pending/private -> 同工审核 -> 后端更新状态和可见性 -> App 刷新我的代祷或可见列表。

## Failure Chains

- 无权限用户不能查看私密代祷。
- 审核失败不公开内容。
- 状态冲突返回当前 canonical state。
- 空 moderation intent 被 contract 拒绝，不得只改 `updatedAt` 制造假变更。
- 祷告开关关闭后，旧设置的 App 仍可能显示提交入口：后端拒绝提交，App 显示
  "此功能目前已关闭"并刷新设置，入口消失，不作为意外错误上报。

## Verification Checklist

- 默认可见性为私密。
- 同一提交 ID 重发得到第一次的答复，只有一条代祷和一条提交审计；内容不同返回 409；会友
  之间、会友与访客之间的范围互不相通；两个同时到达的相同请求只建一条（路由测试和
  Postgres 集成测试）。App 重试沿用提交 ID，成功后或重新打开表单换新的（App 测试）。
- 祷告开关关闭时访客和会友提交都被拒绝且不写入，读取和后台审核照常（路由测试、
  Postgres 集成测试和 App 测试）。
- 公开或会友可见前必须审核。
- 私密内容不进入普通缓存。
- 审核、隐藏、归档都有审计。
- 每个代祷改动的审计写入失败时改动回滚并返回可重试的 500，重试只产生一次改动、一条
  审计和一次批准通知（in-memory 路由测试和 Postgres 集成测试）。
- 批准通知在批准事务内排队：提交后发送失败或未执行时，retry scheduler 在宽限期后只
  发送一次（`notification_outbox` in-memory 路由测试和 Postgres 集成测试）。
- 审计和通知 payload 不包含祷告正文、审核备注、提交者姓名或搜索原文。
- 私密和小组代祷不会创建面向全体会友的通知任务。
- 筛选不逐字符触发请求；筛选快照、清空和刷新由代祷列表查询 owner 执行。
- 查询失败和审核命令失败分别在列表与抽屉内恢复。
- 同一审核抽屉不能并发提交多个状态命令。
- 延迟返回的审核或删除结果不能覆盖、打开或关闭另一条代祷请求。

## Related Docs

- [../domains/privacy.md](../domains/privacy.md)
- [../domains/content_visibility.md](../domains/content_visibility.md)
- [../domains/member_identity.md](../domains/member_identity.md)
