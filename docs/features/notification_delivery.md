# Notification Delivery Feature

状态：三阶段已接入，通知 audience、访客 public push、周报、祷告更新和 Admin 单任务操作已落地

## Feature Goal

让 App 尊重系统通知权限，让访客接收公开通知，让后台按业务事件发送通知、记录投递状态并支持失败重试或取消。

当前已接入 push 设备 token、访客公开 token、会员通知偏好、通知 audience、讲道发布、生活发布、周报发布、祷告更新、dedupe key、投递状态、retry 查询入口、单任务 retry/cancel 和 provider evidence。App 只展示系统通知权限入口和通知中心，不再提供 App 内自定义类别开关；通知类别和关闭入口交给 Android/iOS 原生系统设置。App 通知中心支持登录后同步后端 inbox，未登录或后端失败时保留本地 FCM inbox 兜底。

## Non-Goals

- 不把通知当作业务状态 source of truth。
- 不在 push payload 放私密正文。
- 不绕过会员通知偏好。
- 不给访客创建服务端会员 inbox。

## Owners

- Product owner：运营/系统管理员。
- Backend owner：notification service；process-local scheduler。
- Surface owners：App Mine，Admin System。

## Source Of Truth

系统通知权限以 Android/iOS 原生系统设置为准。设备 token、通知 audience、通知 message、会友 inbox item、通知任务、投递状态、重试次数、provider evidence 和后台投递偏好键以后端 notification repository 为准。

## State Model

- preference：`enabled`、`disabled`
- job：`queued`、`sent`、`failed`、`retrying`、`cancelled`
- token：`active`、`expired`、`revoked`
- audience：`public`、`members`、`member_specific`

## Capability Contracts

- `notification_delivery` 用于 provider 投递。
- `scheduled_notification` 用于延迟和定时提醒。

## App Surface Boundary

App 展示系统通知权限、设备注册结果和通知中心。系统通知权限由独立的原生权限 adapter 查询和申请，不依赖 Firebase 初始化、FCM token 或会员登录。通知权限在 App 内只有一个 owner（`NotificationPermissionController`）：App 启动时不询问，每次安装只主动询问一次：会友打开读经计划提醒或活动报名成功后；Mine 偏好、通知中心里的同一个通知权限 Switch 和读经计划提醒卡片都走同一个动作——App 还没问过时弹系统授权框，问过之后跳转原生系统通知设置；关闭动作跳转原生系统通知设置。推送注册和读经计划提醒都跟随这个 owner，在任何页面或系统设置里打开通知后立即注册推送、排程已开启的提醒。Firebase 可用且系统权限允许时，App 才继续注册 FCM token；Firebase 不可用只关闭远程推送，不得禁用系统权限、本地通知或媒体播放通知。未登录 App 可以注册访客设备 token，但只能接收 `public` audience 的 push；登录会员注册会员 token，并通过会员 inbox API 同步服务端通知。App 不决定通知任务是否发送，也不自建通知类别开关。

设备注册上报的语言是 App 内容语言（App 当前显示的语言，不是系统原始 locale），后端按它发送对应语言的推送。内容没有该语言的译文时，正文用原文，后端自己写的字（“新讲道”“教会生活”“每周周报”和整条代祷更新）仍用该语言。讲道通知的标题是讲道题目，正文只有经文出处（没有出处时是讲员），不放摘要。所有通知点按都经过 `NotificationOpener`，只打开允许由通知打开的页面（各 tab、讲道、Life 帖子、通知中心和我的读经计划）：系统通知栏里的推送和读经计划提醒（App 在后台）打开其指定页面，没有可打开的页面时打开第一个 tab（`open`）；在 App 内点按（App 打开时显示的推送横幅或通知中心条目）只打开指定且可打开的页面，否则停留在当前页面（`openNamed`）。点按会员推送（系统通知栏，含冷启动，或 App 打开时显示的横幅）时，`NotificationOpener` 通过 `PushTapReads` 用推送里的 `inboxItemId` 调用 `PATCH /v1/member/notifications/:notificationId/read` 把该会员的后端 inbox 条目标记为已读：等会话恢复后，只在推送的 `recipientAccount` 是当前登录会员时才标记，访客推送不带条目，其他账户的推送不标记任何条目。标记是尽力而为：无论成功与否都打开页面；失败只上报一次（`reportUnlessExpected`），没有得到应答的标记（无响应、超时、服务器错误）按账户保存在设备上（`PushTapReadQueue`，最多 30 天），App 重启后仍在，在该会员下一次 inbox 同步前重发。后端确认后通知中心立即显示为已读，不等同步，也覆盖标记前已开始的同步结果。

登录会员清空通知中心时，App 必须调用后端原子归档全部接口，不能只遍历当前加载页。远端 mutation 或刷新失败时保留已同步的远端投影并呈现错误；只有尚未取得远端 inbox 时才使用本地 FCM inbox 兜底；会员的兜底列表只读——会员的已读和清空状态以后端为准，本地副本没有后端 id，所以标记已读、全部已读和清空在后端 inbox 恢复前都不可用（点开通知仍会打开对应页面）。访客的本地 inbox 随时可以修改。

后端在每台设备的 push data 中写入接收账户 `recipientAccount`（访客注册为 `guest`，会员注册为 `member:<userId>`，与 App 的本地账户键格式一致），写在业务 data 之后，业务键不能覆盖。会员设备的 push data 还写入该会员这条事件的后端 inbox 条目 id `inboxItemId`（访客推送从不带，业务 data 中的同名键被丢弃）：后端在发送任何推送前写好所有语言的 inbox 消息和会员条目，每次投递（含重试）按会员在该事件所有语言消息中查找其条目，因为会员的条目在其 inbox 语言的消息里，可能与设备推送语言不同。本地 FCM inbox 按设备推送注册的归属账户保存：每条前台或点开的推送（包括冷启动的初始消息）只有在 `recipientAccount` 等于当前注册归属时才保存，并记在该账户下；没有 `recipientAccount` 的推送不保存，不兼容旧 payload。会员推送留在系统通知栏、登出或切换账户后才点开时，仍跳转到对应页面，但不进入新账户的通知中心。推送控制器在访客或会员注册成功后保存归属；会话一旦确定为另一个账户就立即清除归属（不等排队的注册执行，通知权限关闭、不再注册时也清除），登出撤销会员设备时也清除；没有已确认归属时到达的推送不保存，所以会话过期或撤销之后、新注册完成之前到达的推送不会被保存。例外：会话变化时已在进行的会员注册可能在会话变化之后才完成，把该会员重新确认为归属，直到下一次注册；这段时间到达的该会员推送记在该会员名下，不会展示给访客或其他会员，通知中心下次确定账户或会话切换到其他账户时删除。会话恢复失败后再次恢复成功（访客或会员）时重新注册设备并删除其他会员的本地推送。访客只看到访客推送；会员会话确定后删除其他会员的本地推送，会员登出后其本地推送随之删除；会话仍在加载时不展示任何账户的收件箱。推送平台服务和通知中心共用同一个本地 inbox repository：新推送入库后访客列表和未读数立即刷新，会员重新同步后端 inbox，同步进行中到达的推送只排队一次后续同步，不并发同步。旧的设备级存储键直接删除，不迁移。

## Admin Web Surface Boundary

后台展示通知任务、audience、偏好键、失败原因、payload、provider evidence，并提供到期失败任务批量重试、单任务重试和 queued/retrying 任务取消。列表以通知标题为主并显示类型名称（`notifications.type.*`），状态、audience 和偏好键按 `notificationLabel.*` 显示文字，不显示原始代码。

通知目录以筛选快照和后端复合游标分页为准。投递状态和通知类型（按名称选择）选中即改变查询；翻页由 query cache 管理，不能在 query function 内累加页面副作用。已有投递加载成功后，后台刷新失败必须保留现有结果并显示可重试提示。单任务 retry/cancel 使用不可变 task id 和编辑上下文，迟到结果不得关闭或覆盖管理员随后打开的另一任务；取消任务必须二次确认，任何状态转换仍由后端裁决。

## Backend Service Boundary

后端负责偏好、token、audience、任务创建、dedupe、投递、retry 查询入口、Admin 投递列表、手动重试到期任务、单任务 retry/cancel、进程内 retry scheduler 和 provider evidence。

后端通知中心 source of truth：

- `notification_messages`：业务通知 canonical message，`dedupeKey` 唯一，并记录 audience。
- `member_notification_items`：会友收件箱 item，`messageId + userId` 唯一。
- `notification_delivery_tasks.messageId`：投递任务可关联 canonical message，并记录 audience、preference key 和指定 recipient user IDs。
- delivery task 在首次创建时保存目标设备 ID 快照和待重试设备 ID；这些字段是后端内部状态，Admin/App 不得据此重建 audience。
- 每次实际发送前必须原子取得带过期时间的 delivery lease。业务事件、scheduler 和 Admin retry 不能同时投递同一任务。

Audience 规则：

- `public`：发送给公开访客设备和启用对应偏好的会员设备；只给符合偏好的会员创建 inbox item。
- `members`：只发送给启用对应偏好的 active member；创建会员 inbox item。
- `member_specific`：预留给指定会员通知；必须携带 recipient user IDs。

已接入的业务触发：

- `sermon_published`：audience 为 `public`，使用 `sermonPublished` 偏好，dedupe key 为 `sermon_published:{sermonId}`。
- `life_post_published`：仅在 Admin 发布请求显式 `notifyApp: true` 时触发，public 内容使用 `public`，members 内容使用 `members`，偏好键为 `lifePostPublished`，dedupe key 为 `life_post_published:{postId}`。
- `weekly_bulletin_published`：Life post 类型为 `weekly_bulletin` 或 `sunday` 时触发，public/members audience 跟随内容可见性，偏好键为 `weeklyBulletin`，dedupe key 为 `weekly_bulletin_published:{postId}`。
- `prayer_update_published`：Admin 审核祷告事项并显式 `notifyApp: true` 时触发，audience 为 `members`，偏好键为 `prayerUpdates`，payload 只能放通用标题、正文和路由，不放祷告正文。

## Side Effects

- 推送通知投递。
- provider token 更新。
- 失败重试。

## Lifecycle And Recovery

发布类业务事件（讲道发布、代祷批准推送、Life 和周报发布推送）在改动的同一事务内写入通知（notification outbox，`notification_outbox.ts`）：各语言的 canonical message、会友 inbox item 和 `queued` 的 delivery task，下一次尝试时间为写入后 1 分钟（宽限期）。改动或它的审计回滚时这些行一起回滚。提交后路由调用 `NotificationService.deliverQueued` 按 dedupe key 领取并立即投递，保存结果；这一步失败只记日志。发送失败或从未执行（进程在提交后中断）的任务保持 `queued`，宽限期过后由 `NotificationService.retryDueDeliveries` 当作到期任务领取。投递失败进入 `retrying`，同样由 `retryDueDeliveries` 到期重试；Admin 可手动重试单任务或到期任务，也可取消 queued/retrying 任务。进程内 scheduler 默认开启（`NOTIFICATION_RETRY_SCHEDULER_ENABLED`），按 env 间隔调用 `retryDueDeliveries`。token invalid 时标记 revoked 并停止投递。

任务 lease 在进程崩溃后可过期恢复；持有有效 lease 的任务不能被另一 retry 或 cancel 抢占。部分设备成功时只保留失败设备 ID 进入下一次重试，已经成功的设备不得重复接收。批量 retry 必须隔离单任务 provider 异常并继续处理同批其他任务。任务列表使用 `createdAt + id` 复合游标，时间戳相同时也不能丢项。

未配置 push provider 时，有有效目标设备的任务必须记录 `notification_provider_unavailable` 并进入可见失败/重试状态，不能标记为已发送；没有目标设备的任务可以正常完成，因为没有待发送收件人。

## Error Model

- `notification_preference_disabled`
- `notification_token_missing`
- `notification_delivery_failed`
- `notification_payload_invalid`
- `notification_task_not_found`
- `notification_task_transition_not_allowed`

## Main Logic Chain

业务 service 产生通知 intent -> repository 在改动事务内按 audience 和会员偏好创建 canonical message 与会友 inbox item、查询具备有效 token 的目标设备、创建 `queued` 通知任务并关联 `messageId` -> 改动、审计和通知一起提交 -> 路由提交后领取排队任务并调用 provider -> 保存 delivery status 和 provider evidence -> 失败任务进入 retrying；未领取的 `queued` 任务在宽限期后由 scheduler 领取。

发布通知失败不得回滚讲道、代祷或 Life post 的发布状态；发布审计只记录是否请求推送（`notification.requested`，Life 还记录 `type`），投递结果在 delivery task 和日志中。

## Failure Chains

- 偏好关闭时不创建投递任务。
- provider 失败进入 retrying，不改变原业务状态。
- Admin 单任务重试的推送已发出、但结果和审计行写入失败时，请求返回可重试的 500，任务进入 `failed`（`notification_delivery_unrecorded`），只保留未送达的设备；scheduler 不会自动重发，Admin 再次重试会补记结果，已送达的设备不再收到推送。
- 自动发送（提交后发送和 scheduler）的推送已发出、但结果写入失败时，任务进入 `retrying`，同样只保留未送达的设备；scheduler 下次运行补记结果，已送达的设备不再收到推送。如果连失败也写不进数据库（例如进程退出或数据库不可用），任务在 lease 过期后带着全部设备重新发送，这时可能重复。
- payload 含私密正文时拒绝发送。
- 访客只接收 public push，不创建服务端 inbox item。
- 会员登出后，会员期间收到的本地推送不出现在访客通知中心。
- 祷告通知只能携带通用文案，不携带祷告正文。
- 重复业务事件命中 dedupe key，不重复投递已完成任务。
- 并发重复业务事件只能原子创建一个任务并由一个 sender 取得 lease。
- 部分成功只能重试失败设备，不能再次发送给成功设备。
- 已取消的 dedupe task 不会被重复业务事件重新投递，只能通过新的业务 intent 或显式重建任务恢复。

## Verification Checklist

- 通知任务有 dedupe key。
- 偏好关闭后不发送。
- token 失效可恢复。
- provider 失败会记录 retry 状态和 evidence。
- delivery lease 可阻止并发业务触发、scheduler 和 Admin retry 重复发送，过期后可恢复。
- 部分成功、同时间戳分页和并发设备 token upsert 有回归测试。
- 群发和高风险通知有审计。

## Related Docs

- [member_profile.md](member_profile.md)
- [../domains/notification_preference.md](../domains/notification_preference.md)
- [../capabilities/notification_delivery.md](../capabilities/notification_delivery.md)
- [../capabilities/scheduled_notification.md](../capabilities/scheduled_notification.md)
