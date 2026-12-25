# Reading Plan

状态：个人计划、公开模板发现/加入、模板分配、进度、执行历史和 App 本地每日提醒已接入；个人创建、后端提醒、批量受众分配、完成率导出和结构修订尚未接入

## Feature Goal

让每位用户拥有并执行自己的每日读经计划，使用本地经文、TTS 和个人进度稳定读经。后台维护的计划只作为可复用模板或推荐来源；用户加入后产生的个人 assignment 才是 App 中的计划实例，并可被成长路径、小组或课程引用。

## Non-Goals

- 不保存圣经正文。
- 不替代本地 Bible reader。
- 不替代公开经文心得 feature。
- 不把 AI 解释当作教会教义。
- 不要求用户登录才能读公开计划，但跨设备进度需要会员身份或受控 external user id。

## Owners

- Product owner：牧养和读经计划同工。
- Backend owner：reading plan service。
- Surface owners：App Study/Mine，Admin Content/Ministry。
- Source of truth owner：backend reading plan repository。

## Source Of Truth

计划模板和每日经文引用以后端 reading plan repository 为准。用户的个人计划实例、提醒偏好、完成状态和计划级进度以个人 assignment 为准；未加入的模板不能作为用户首页内容。

经文正文仍归 App 本地 Bible 数据；本地笔记和公开经文心得分别归 Study local store 与 `bible_verse_notes`。

## State Model

Plan：

- `draft`
- `published`
- `paused`
- `archived`

允许迁移：

```text
new -> draft
draft -> draft | published | archived
published -> published | paused | archived
paused -> paused | draft | published | archived
archived -> archived | draft
```

Assignment：

- `not_started`
- `active`
- `completed`
- `paused`
- `abandoned`

每次加入计划形成一个独立 attempt。同一用户和计划同时最多只有一个
`not_started`、`active` 或 `paused` assignment；`completed` 和 `abandoned`
是不可变历史，重新开始会创建 attempt number 递增的新 assignment。

Day progress：

- `available`
- `completed`
- `missed`

## Capability Contracts

- `tts_playback` 用于 App 本地经文朗读。
- `notification_delivery`、`scheduled_notification` 和 `data_export` 属于
  后续能力；当前 Reading Plan feature 未调用通知、定时任务或导出 provider。
- 每日读经提醒是 App 设备上的本地通知（`flutter_local_notifications`），
  不经过后端，也不使用 `scheduled_notification`。

## App Surface Boundary

App 可以：

- 在 Study 首页的读经计划格子（`study_reading_plan_tile.dart`，读
  `studyReadingPlansProvider`）只展示当前用户 `not_started` 或 `active` 的
  个人 assignment 及其进度。后端 `active` scope 也包含 `paused`，暂停的计划
  只留在“我的 > 读经计划”。
- 没有进行中的个人 assignment 时，格子只给出“找计划”入口（打开“我的 > 读经
  计划”），不请求 published plan 模板，避免把教会模板误呈现为用户任务。
- assignment 或其对应 plan 请求/契约失败时，保留可重试错误状态，不能伪装成空任务；
  Study 格子显示加载失败和重试，重试在会话恢复失败时先重新恢复会话。
- 展示今日读经。
- 在“我的 > 读经计划”分别展示进行中和历史记录，并读取历史详情。
- 在“我的 > 读经计划”的独立发现入口读取当前身份可见的 published 模板，过滤已有 open assignment 的计划，并通过 canonical self-assignment endpoint 主动加入。
- 模板发现入口必须读取后端当前支持的完整 published catalog；空目录仍可下拉刷新，不能把首次空响应缓存成整个 App 会话的最终状态。
- 对已完成或已放弃的计划发起重新开始，创建新的个人 assignment。
- 历史列表必须消费后端 `nextCursor`，不能只展示首屏记录；只有后端详情明确
  `canRestart` 时才显示重新开始操作。`nextCursor` 指向本页最后一条计划（未结束
  在前，再按结束时间、更新时间和 id 倒序），不是偏移量，App 原样回传。
- 根据后端经文引用从本地 Bible 数据读取正文。
- 调用 TTS 朗读本地经文。打开或朗读计划当天的经文不移动会友自己的“继续阅读”
  进度，计划进度只由每日打卡记录（规则见 `docs/sdk/bible.md`）。
- 提交个人计划的每日完成 intent。请求发不出去时，把这次打卡存入按账户分区
  （访客一份，每个会员一份）的本地队列，并在 App 启动、切换账户、回到前台、
  打开或下拉刷新“我的 > 读经计划”时用该账户的身份重发。访客和会员行为相同。
- 从计划进入经文心得、AI 查经或讲道关联。
- 在“我的 > 读经计划”开关每日读经提醒并选择时间。提醒是设备偏好，不按账户
  区分；App 在设备时区里排程，每天同一钟点重复，跨夏令时不变（Android 例外：
  所选时间落在春季跳过的那一小时里时，从切换当天起每天晚一小时，直到下次
  重新排程）；App 启动、每次回到前台和设备语言改变时对已开启的提醒重新排程，
  取当时的时区和语言（不必冷启动）。规则和文件见 `docs/sdk/reading_plans.md`。

Study 首页不展示未加入的公开模板。模板发现和主动加入只存在于“我的 > 读经计划”的独立入口，不得重新混入首页；个人创建仍属于后续产品面。

App 不可以：

- 从后端接收圣经正文作为 canonical text。
- 自己判断跨设备完成状态。
- 把本地临时进度当成后端 source of truth。
- 将畸形 plan、day、assignment、progress 或 envelope 静默转换为空列表、
  默认状态或未加入状态。
- 把后端已最终拒绝的打卡继续显示为“本地已完成、等待同步”，或无限重试。

未登录和 external installation identity 的公开列表都只能返回 `public` 计划；
只有有效会员会话可以在列表中看到 `members` 计划。

## Admin Web Surface Boundary

Admin Web 可以：

- 创建计划、计划天数和经文范围。
- 发布、暂停、归档计划。
- 给具体 member 或 external user 创建个人分配。
- 查看个人分配和每日进度。

Admin Web 不编辑圣经正文。

后台分配只允许 `published` 计划；`members` 可见计划只能分配给会员身份，不能分配给 external user id。
`sourceType/sourceId` 当前只是个人分配的来源归因，不会自动展开小组、课程或
成长路径成员；批量受众分配仍待独立链路。
member assignment 必须引用真实存在的 member；external assignment 继续使用
App installation 的受控 external user id。

计划目录和个人分配筛选通过共享筛选栏生效：选择项选中即查询，搜索和文本条件在停止输入后查询，不逐字符请求后端；查询只读取已生效的筛选快照
。个人分配给会友时用共享会友选择器按姓名或邮箱选择（需要 `users:read`，否则说明需要权限）；给未登录 App 的使用者时填写其 App 安装 ID。分配列表按姓名显示会友。计划目录、日程和个人分配各自区分首次加载失败与后台刷新失败；已有数据
刷新失败时继续显示上次成功结果，并提供当前区域的重试入口。

Admin controller 在提交计划、日程或个人分配前冻结目标 `planId` 和 payload。异步
结果只能更新仍指向同一计划的编辑上下文，不能因管理员切换计划而覆盖新工作区。
三类命令错误分别归属计划编辑、日程编辑和个人分配区域；命令执行期间锁定对应输入，
展示组件只渲染状态和发出 intent，不持有 transport、权限或业务状态机。
结构锁使用不带展示筛选的 assignment presence 查询；个人分配列表的筛选结果不能
作为“计划从未产生 assignment”的证据。

## Backend Service Boundary

后端负责：

- 计划和每日经文引用校验。
- 分配和进度状态机。
- 权限、可见性和审计。
- 给 App 返回 bookId、chapter、verse range 等引用，不返回经文正文。
- 强制新计划从 draft 开始；发布前必须具有连续的
  `1..durationDays` 日程。
- published/archived 内容和日程不可原地修改；日程只能在 draft/paused
  编辑，且 `dayNumber` 不得超过 durationDays。
- 首个 assignment 创建后锁定 days、durationDays、visibility 和 locale，避免
  已有进度分母、guest 权限或本地译本语义漂移；暂停后仍可修正标题和说明。
- 只有 published plan 且 assignment 非 paused/completed/abandoned 时可写每日进度。
- assignment 创建时保存计划标题和总天数快照；快照只服务历史展示，计划模板仍是当前内容唯一事实来源。
- 完成或放弃时写入 `endedAt`；历史查询按结束时间倒序分页。
- assignment 状态切换和进度写入必须在 repository 事务内重验当前状态，不能让
  并发暂停、放弃或完成请求覆盖不可变历史。

## Side Effects

- 当前：计划创建/更新、日程 upsert 和 Admin 个人分配审计；App 本地每日读经
  提醒（设备通知，不经过后端）。
- 规划：计划发布通知、后端每日提醒和完成率导出。

## Lifecycle And Recovery

计划草稿可编辑，配齐所有日程后才能发布。已发布计划必须先暂停才能编辑；
归档计划必须先恢复 draft。当前尚无带 correction evidence 的结构修订模型，
因此首个 assignment 后也不能覆盖日程或改变 duration/visibility/locale。

## Error Model

- `reading_plan_not_found`
- `reading_plan_day_not_found`
- `reading_plan_reference_invalid`
- `reading_plan_assignment_not_found`
- `reading_plan_assignment_closed`
- `reading_plan_transition_invalid`
- `reading_plan_permission_denied`
- `reading_plan_publish_incomplete`
- `reading_plan_day_out_of_range`
- `reading_plan_structure_locked`
- `reading_plan_progress_closed`
- `reading_plan_assignment_user_not_found`
- `idempotency_conflict`（同一 `clientRequestId` 已创建另一个计划）

## Main Logic Chain

管理员创建可复用 draft 模板 -> 配置完整每日经文引用 -> 后端校验后发布 ->
用户主动加入或 Admin 为具体用户分配 -> 后端创建个人 assignment attempt -> Study 只展示
该用户进行中的 assignment -> App 用本地 Bible 数据展示正文和 TTS -> 用户完成
当天 -> 后端记录个人 progress -> 完成后形成不可变历史 -> Mine 可查看历史或重新开始。

## Failure Chains

- 经文引用不在本地支持译本范围内时，App 展示引用错误状态并不上报完成。
- 未登录用户可阅读公开计划，但跨设备进度需要 external user id 或登录。
- 会员 token 过期、撤销或会员停用后，加入计划、状态和每日进度写入返回 `401`，
  不按同一安装的 external user id 执行；读取请求按访客返回。
- 重复完成同一天必须幂等。
- 同一 plan/user 存在进行中 assignment 时，重复或并发 self-assign 返回同一个 canonical assignment。
- 完成或放弃后再次 self-assign 创建递增 attempt，不能复用或改写历史。
- 新建计划要求 `clientRequestId`：答复丢失后用同一 id 重试，返回第一次创建的计划（当前状态），
  不再写入或审计；同一 id 不同计划返回 `409 idempotency_conflict`。Admin 表单重试时保留 id，
  重置后换新 id；id 被拒绝时保留所填内容并换新 id。更新计划不带 id。
- Admin 不能为不存在的 member ID 创建 assignment。
- 缺少任一天或存在越界 dayNumber 时不能发布。
- published/archived 内容不能原地修改，必须按状态机退出锁定状态。
- 首个 assignment 后，影响进度和权限语义的计划结构不能修改。
- plan 暂停/归档或 assignment paused/abandoned 时拒绝进度写入。
- 本地队列里的打卡被后端最终拒绝（assignment、plan 或 day 不存在，校验失败，
  无权限，或状态冲突如暂停、完成、放弃、归档）时移出队列：App 刷新 assignment
  列表让这一天显示后端状态，并给该账户留一条只提示一次的通知；通知保存在
  application 层，直到“我的 > 读经计划”页面展示后清除，不会展示给其他账户，
  账户仍在加载时也不展示。无响应、408、429、5xx、标记 retryable、认证失效和
  `reading_plan_user_required` 只是暂时失败，打卡保留在队列。
- 记录最后一天会把 assignment 变成 `completed`，之后对它的任何进度写入都是
  `409 reading_plan_progress_closed`（evidence 带 `assignmentStatus`）。完成的
  assignment 每一天都已完成，所以“标记完成”的打卡收到这个 409 且
  `assignmentStatus` 为 `completed` 时，App 当作后端已有这一天：移出队列、刷新
  assignment，不提示；当场完成时按完成处理。重发来自响应在后端保存后丢失，或
  两次发送重叠。暂停、放弃的 assignment 和未发布的计划仍是最终拒绝。
- 同一账户同时只运行一次队列发送：回到前台和打开“我的 > 读经计划”同时触发
  时，后来的调用加入正在进行的那一次，不重复发送。
- 会员 token 失效后，队列里该会员的打卡收到 `401`（后端不再按访客执行写入，
  所以不会变成访客的 `404` 而被当作最终拒绝丢弃）：App 让会员退出登录，打卡
  留在该会员账户的队列里，访客身份不会发送它；会员重新登录后再同步。
- 当场完成某天时若后端最终拒绝，不进入队列：刷新 assignment 后提示操作失败。
- 打卡入口有两个：计划详情和读经器上的计划横幅（`ReadingPlanDayBanner`，归
  reading_plans，读经器只放置它）。两者都经 `checkInReadingPlanDay`：后端已记录
  时不提示（这一天直接显示已完成）；进入离线队列时提示“已暂存到本地”；失败时
  显示 `readingPlanActionErrorMessage` 的文案，App 自身的失败以
  `completing a reading plan day` 上报一次。
- 每个页面（学习页概览、计划详情和历史、我的读经计划、我的页面、读经器横幅）
  显示的完成天数都是后端已完成的天加上当前账户队列里等待发送的天，来自同一个
  application 层 selector；队列每次写入都通知，所以排队、发送成功或被拒绝后各
  页面同时更新。读经器路由不带“已完成”快照；assignment 仍在加载时不能打卡。
- 加入计划或改变状态被后端以 `nextAction: refresh` 拒绝（如
  `reading_plan_assignment_transition_invalid`）时刷新 assignment 列表。提示不说
  “请再试一次”：`reading_plan_progress_closed` 提示计划现在不能打卡，
  `nextAction: refresh` 提示计划已有变化并已显示最新状态；其他后端拒绝显示
  `userMessage`。
- 只有 `ApiError`（后端的回答或没发到后端的请求）决定打卡是否入队。2xx 响应不
  符合契约（如 `FormatException`）或 App 自身失败时：当场完成不存为“离线已保存”，
  刷新 assignment（后端可能已保存）并提示操作失败，页面用
  `reportUnlessExpected` 上报；队列发送时打卡留在队列，每次失败都上报。
- 计划归档后不再接受新分配，已有进度保留。
- App 收到畸形响应时进入可重试错误态；assignment 未加载成功前不得暴露
  开始计划、阅读当天或完成当天操作。
- 读经器横幅需要的列表（进行中的 assignment；计划已离开进行中列表时还有历史）
  加载失败时，横幅显示“读经计划加载失败”和重试，不显示打卡；刷新失败但保留了
  旧列表时也一样（最后一天打卡后，保留的旧历史里没有刚完成的计划）。重试与计划
  详情相同：会话恢复失败时先重新恢复会话，再重新加载进行中和历史列表。Riverpod
  正在自动重试时仍显示加载中。
- 公开模板首次返回空列表后，管理员新发布的计划必须可由用户主动刷新取得。

## Verification Checklist

- 后端不保存圣经正文。
- App 根据引用读取本地经文。
- 计划进度跨设备以后端为准。
- 新计划只能从 draft 开始，完整日程是发布前置条件。
- 日程范围和 published/archived 内容锁由 Backend 强制。
- assignment 后结构锁和 progress 可写状态由 Backend 强制。
- member target 存在性和 assignment 并发幂等由 Backend repository/service 强制。
- App DTO 和 envelope parser 拒绝缺失、错误类型、未知枚举和畸形嵌套项；
  Study、详情和 Mine sibling surface 不把解析失败当作空数据或未加入。
- 计划引用可作为 discipleship task reference，但当前不自动创建 Reading Plan assignment。
- App 验证空模板目录刷新、open assignment 过滤和 self-assignment intent 到 repository 的完整链路。
- App 验证离线打卡队列：最终拒绝移出队列、刷新 assignment 并只提示一次，暂时
  失败保留在队列，混合批次分别处理，访客和会员结果一致。
- 计划创建/更新、日程 upsert 和 Admin 个人分配有审计。
- Admin 筛选在选择或停止输入后改变查询，不逐字符请求；后台刷新失败保留上次成功数据。
- Admin 计划、日程和分配命令冻结目标上下文，延迟结果不能覆盖后来选择的计划。
- 每日提醒（真机手动检查，单元测试覆盖不到系统闹钟）：Android 上开启提醒并
  设为几分钟后，App 在后台或被划掉时都在所选时间到达（非精确闹钟，可能晚几
  分钟）；重启手机后不打开 App，第二天同一时间仍到达；iOS 上同样按所选时间
  到达；App 留在后台时把手机时区改到另一个时区，再回到 App（不冷启动），提醒
  按新时区的同一钟点到达；App 留在后台时把系统语言改成另一种支持的语言，再
  回到 App，下一次提醒的文案是新语言；把设备日期调到夏令时切换前一天，切换后
  的提醒仍在所选钟点到达（选跳过的那一小时以外的时间，如美国的 02:00–02:59
  以外）；Android 状态栏里提醒的小图标是单色的 App 图标轮廓，不是实心色块，
  release 包里也一样。

## Related Docs

- [../domains/reading_plan.md](../domains/reading_plan.md)
- [../domains/bible_content.md](../domains/bible_content.md)
- [../domains/member_identity.md](../domains/member_identity.md)
- [bible_tts.md](bible_tts.md)
- [bible_verse_notes.md](bible_verse_notes.md)
- [ai_bible_study.md](ai_bible_study.md)
- [discipleship_journey.md](discipleship_journey.md)
- [notification_delivery.md](notification_delivery.md)
