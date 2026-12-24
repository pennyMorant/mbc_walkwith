# Event Registration

状态：二阶段第一版已接入，报名、取消、资料更新、签到和后台名单导出基础闭环已接入

## Feature Goal

让会友在 App 里查看活动、报名、取消、查看状态；让管理员在管理 Web 里创建活动、设置名额、查看名单、签到和导出。

## Non-Goals

- 不是活动详情页面文档。
- 不是报名按钮文档。
- 不是单个报名 API 文档。
- 不处理奉献付款。

## Owners

- Feature owner：backend `LifeEventRegistrationService`。
- App surface：Life / event detail。
- Admin surface：event management pages。
- Source of truth owner：backend database through event repository。

## Source Of Truth

后端拥有：

- 活动定义。
- 活动可见性。
- 活动容量。
- 报名状态。
- 取消状态。
- 签到状态。

App 和管理 Web 只能读取 canonical state 或提交 intent。

## State Model

活动状态：

- `draft`
- `needs_review`
- `published`
- `archived`

报名是否开放不是独立状态，而由 `published`、`registrationEnabled`、可见性和
`registrationDeadline` 共同决定。

报名状态：

- `confirmed`
- `cancelled`
- `checked_in`
- `absent`

当前 v1 不启用 waitlist。缺席使用 `absent`，不计入 active 容量；签到使用
`checked_in` 并带 `checkedInAt`、`checkInMethod` 和可选后台操作者。
现场二维码签到写入 `onsite_qr`；后台手动补签写入 `admin_manual`。

数据库契约：

- 每个会友在同一个活动下只能有一个 active 报名。
- Active 报名状态是 `confirmed` 和 `checked_in`。
- `cancelled` 不计入容量，也不阻止会友重新报名。
- `absent` 不计入容量，也不阻止会友重新报名。

## Capability Contracts

使用：

- notification delivery：目前不使用。报名确认、活动提醒和取消通知尚未实现（未来）：
  推送类型（`packages/api_contracts/src/push.ts` 的 `notificationTypeSchema`）没有报名
  相关类型，报名、修改、取消和签到都不发送通知。
- audit log：管理员创建、修改、导出、签到调整。
- object storage：未来活动附件或图片。

## App Surface Boundary

App 可以：

- 展示活动列表和详情。
- 展示自己的报名状态。
- 展示自己的报名列表（“我的报名”），只读取后端的会友报名列表（见下文）。
- 提交报名 intent。
- 提交取消 intent。
- 提交自助签到 intent（repository 已提供 `checkInEventRegistration`；当前页面只用现场
  二维码签到，见 `docs/sdk/life_registration.md`）。
- 展示后端返回的错误和下一步。

App 不可以：

- 自行判断最终报名成功。
- 把自己计算的剩余名额当作最终结果：App 只为显示和决定按钮镜像后端的名额规则
  （见下文），名额以后端答复为准。
- 自行进入候补。
- 自行写入最终签到状态。

App 只缓存后端返回的 canonical 报名摘要。会员专属状态按会员 ID 保留在进程内，
不得写入未按账号分区的通用生活内容 SQLite 缓存；该缓存只保存人人相同的报名设置
（是否开启、容量、截止时间、是否允许取消、人数上限），不保存报名摘要；未知状态或不一致计数必须作为
契约错误暴露，不能降级成“未报名”。

“我的报名”读取 `GET /v1/me/event-registrations`，不读取全部生活帖子再在 App 里筛选。
后端只列出当前会友 active（`confirmed`、`checked_in`）的报名，且帖子已发布、可见性
为 `public` 或 `members`；`cancelled`、`absent` 的报名和已隐藏、草稿或归档的活动不列出，
其他会友的报名永远不会出现。每项是会友看到的帖子（按请求的内容语言翻译，带已读状态和
这份报名的摘要），按活动开始时间从新到旧，没有开始时间的按报名时间；游标分页
（`limit` 1–100，默认 50），App 连续读完所有页。这份列表没有离线副本：没有答复时页面
显示错误和重试，不显示“没有报名”；重新读取失败时保留会友自己已显示的列表；换账号后
不显示上一位会友的列表；游客看到登录提示，不读取。

后端始终是报名规则的权威。App 只为显示镜像 `LifeEventRegistrationService` 的规则，
决定显示哪些按钮：规则写在 App domain（`life/domain/life_post.dart` 的
`LifePost` / `EventRegistrationSummary` getter），widget 只渲染结果：

- 报名和修改：帖子已发布、可见性为 `public` 或 `members`、开启报名，且截止时间
  未到（后端 `deadline <= now` 即截止；App 只能用设备时钟比较）。
- 人数上限：不超过帖子的 `registrationMaxPartySize`，也不超过
  `capacity - registeredCount + 自己的 active 人数`（后端的容量校验）。
  会友现有人数已超过这个上限（超额报名或管理员调低上限）时，表单说明现有人数并
  要求会友自己重新选择人数后才能保存；App 从不替会友缩小人数。活动重新读取后，
  会友自己选的人数若不再被接受，表单清空人数并提示选择更少的人数，会友重新选择前
  不能报名或保存，App 不拿已保存的人数或 1 顶替；会友没动过的人数跟随活动：新报名
  的 1 在满额活动重新有名额时可以直接报名，已保存的人数重新放得下时（有人取消），
  说明消失，可以直接保存。
- 修改和取消只对 `confirmed` 报名开放；已签到的报名不能由会友修改或取消。取消
  不受截止时间限制，但需要帖子允许取消。
- 没有报名摘要（离线时来自内容缓存的帖子）时，App 不编造名额或报名状态，而是
  显示“离线时无法查看名额和你的报名状态”，不提供报名操作。

即使 App 显示可操作，后端仍可能拒绝（名额刚被占满、设备时钟偏差）；这时显示后端
错误并按 `nextAction: refresh` 重新读取。哪些拒绝需要重新读取由后端决定，App 不另加特例：
会友的 `event_party_size_invalid` 是 `refresh`，因为校验用的人数上限可能在页面加载后被调低；
管理员录入的人数超过上限仍是 `review_request`。
报名、修改或取消没有得到答复（`network_request_failed`）或遇到网关、服务器失败
（`retryable`）时，请求可能已经生效，App 重新读取这个活动的详情，会友再次提交前先
看到真实状态；仍然离线时详情显示会友上次看到的这份。列表（包括“我的报名”）这时不
重新读取，保持原样，等下一次后端答复的操作或会友重新打开：“我的报名”没有离线副本，
离线重新读取只会把会友的报名列表换成错误页。报名、修改、取消或签到的答复 App 读不懂
（`FormatException`，契约错误，照常上报）时，改动也可能已经提交，同样只重新读取详情；
报名、修改和取消提示未能确认改动、请先查看活动上的报名状态再决定是否重试
（`eventRegistrationUnconfirmed`），不说“未能完成”；扫码签到提示未能确认签到、请打开
活动查看，而不是让会友再扫一次。
`registration_already_exists` 告诉会友已经报名、没有改动；重新读取后会友仍可修改时提示
改人数或备注请用“保存修改”，已签到或已截止时不提这个做不到的操作。这次重新读取由报名
action 完成，拒绝连同重新读取的活动一起交给页面（`EventRegistrationAlreadyExists`），
页面不自己读取活动来选择提示。重新读取的活动不会
覆盖会友刚填写、还没保存的人数和备注（人数仍按上文的上限规则）；只有会友自己的操作成功
后，表单才换成后端保存的内容。操作成功后活动重新读取期间，页面仍显示旧的一份，表单保持
这次保存的内容，不退回旧的人数和备注。

## Admin Web Surface Boundary

管理 Web 可以：

- 创建和编辑活动。
- 设置活动状态、容量、可见性。
- 查看报名名单；报名状态和签到方式显示本地化文字，签到时间按管理员语言显示。
- 手动调整报名状态。
- 做签到和导出。
- 通过后端总数驱动的分页浏览完整名单，显示 loading、empty、error 和成功状态。
- 将 CSV 响应下载为后端指定文件名，不在操作页面长期展开敏感名单正文。

管理 Web 不可以绕过后端直接改数据库。
只有 `life_posts:update` 才能读取或操作报名名单；仅有 `life_posts:read` 的账号不得发起
包含姓名、邮箱、备注和签到事实的名单请求。

报名创建、编辑、状态调整、签到码和导出在点击时冻结活动 ID 与命令 payload，页面不能把
可变 dialog 直接交给异步 mutation。线下报名表单带一个提交 ID（`clientRequestId`）：失败
或没有答复后再次保存沿用它，表单成功后或重新打开时才换新的，所以重试不会多建一份报名；
拒绝的 `nextAction` 为 `refresh` 时（名额已满、这次提交已建过报名）重新读取名单。响应只可关闭或修改仍指向同一活动的 workspace；切换
活动后的旧响应只能刷新 canonical query。名单首次加载错误、保留旧数据时的刷新错误和命令
错误必须独立呈现，命令错误不得替换名单或显示为可重试的查询失败。

## Backend Service Boundary

Event service 负责：

- 校验登录和会员资格。
- 列出会友自己的 active 报名（“我的报名”），只限会友可读的已发布帖子。
- 判断活动是否开放。
- 判断是否重复报名。
- 判断名额。
- 对同一活动串行化所有可能增加 active 容量的报名创建、人数修改和后台状态调整，再写入报名状态。
- 管理员修改报名只校验这次改动的内容：人数改变时才校验人数上限，报名占用的名额增加时
  才校验容量。所以超过后来调低的上限或容量的报名仍可签到、标记缺席、取消或减少人数。
- 对同一活动串行化报名取消、会友签到、二维码签到和签到码轮换，避免状态竞态或多个有效码。
- 记录管理员手动调整审计。

持久化契约：

- `EventRegistrationRepository.withEventRegistrationLock` 必须向回调提供同一事务内的
  scoped store 和审计写入器（audit writer）。
- 名额读取与报名写入、状态调整与容量校验必须只通过该 scoped store，不能在持锁期间回到
  root repository 做自动提交读写。
- 签到码与自助签到由 `LifeEventAttendanceService` 管理，但复用同一事务边界和报名事实表。
- 会友 intent 和管理员改动（线下报名、修改报名、签到码生成或轮换）的审计行由 service
  在锁内通过该审计写入器写入，与报名改动一起提交或一起回滚；路由不再审计这些改动。
  in-memory repository 在操作成功结束时才写入审计，写入失败同样恢复改动
  （`backend/src/modules/audit/deferred_audit_writer.ts`）。
- 会友报名、修改、取消和签到（二维码或自助）的答复都在锁内构建：报名摘要用该 intent
  提交的报名（取消后为无），帖子是锁内读取、intent 据以校验的那一份，所以答复总是显示
  这次改动，不会是 `data: null`（App 把 `data: null` 当作改动失败，把不显示已签到的
  签到答复当作契约错误）。提交后紧接着发生的改动（管理员撤销签到、隐藏或下线帖子）是
  下一个状态，App 下次读取时看到；帖子已隐藏时下次读取得到 404。

## Side Effects

- Postgres 写入。
- 审计日志。
- 名单导出文件。

审计边界：

- 会友报名、修改报名、取消报名和签到成功后记录 member intent 审计，审计行和改动在同一
  事务内提交（见持久化契约）。审计写入失败时改动也回滚，请求返回可重试的 500；重试
  重新做出改动并写一次审计，不会因为“改动已经在了”而漏掉审计。以下重复 intent
  不改变报名，后端照常返回当前状态但不写审计：相同的再次报名、人数和备注都不变的
  修改、没有 active 报名时的取消、已签到后的再次签到（二维码或自助；二维码即使已被
  轮换或已过期，也返回签到状态）。
- 管理员创建线下报名、修改报名（状态、人数、备注、手动签到）和生成或轮换签到码记录
  admin 审计，审计行同样由 service 在报名锁内写入，与改动在同一事务内提交：审计写入
  失败时改动回滚，请求返回可重试的 500，重试只做一次改动、写一次审计（不会多建一份
  线下报名，也不会再轮换一次签到码）。请求签到码而已有有效码时不改动，照常记录这次
  请求。
- 管理员查看名单和导出名单是读取，由路由在答复前写审计；审计写入失败时请求返回 500，
  不返回名单。
- 管理员创建线下报名是幂等的（见 Lifecycle And Recovery）：答复丢失后重试同一次提交
  返回已建的报名，不再写入或审计。
- 审计只记录必要业务快照，不把完整备注或邮箱正文作为默认审计内容。
- 管理员名单搜索审计只记录是否使用搜索和分页范围，不复制可能包含姓名或邮箱的搜索词。

## Lifecycle And Recovery

报名操作必须幂等。重复提交同一报名 intent 时，返回当前 canonical state：

- 会友已有 active 报名时，人数和备注（去掉首尾空白后）都相同的再次报名直接返回这份
  报名，不再检查是否开放、截止时间、人数上限或名额，所以丢失响应后的重试在截止后也
  成功，也不再写报名审计。人数或备注不同的再次报名不是同一个 intent：后端不改动现有
  报名，返回 409 `registration_already_exists`（`state_conflict`，
  `nextAction: refresh`）；人数和备注只能通过会友修改报名操作改变。
- 会友修改报名时，人数和备注（去掉首尾空白后）都与现有 `confirmed` 报名相同的修改
  直接返回这份报名，同样不再检查是否开放、截止时间、人数上限或名额，所以丢失响应后的
  重试在截止后也成功；不写入报名，也不写修改审计。人数或备注不同的修改照常检查，截止后
  仍被拒绝。
- 会友没有 active 报名时，再次取消返回当前状态（未报名），不报
  `registration_not_found`，也不再写取消审计。
- 管理员创建线下报名时，请求带必填的 `clientRequestId`（UUID），代表这一次表单提交。
  后端把它连同所填内容（姓名、邮箱、人数、备注，去掉首尾空白后）的哈希存在报名上，
  同一活动内唯一，并在报名锁内、任何活动检查之前查找：同一个 id 和相同内容（答复丢失
  后的重试、重复点击）返回它当初建的报名（现在的样子，管理员之后改过也一样），不再检查
  是否开放、人数上限或名额，不写入也不审计，所以这份报名占满名额后重试仍然成功；同一个
  id 但内容不同返回 409 `idempotency_conflict`（`state_conflict`，`nextAction: refresh`），
  不改动已建的报名。比较的是当初请求的哈希而不是报名现在的内容。并发的同一次提交由
  活动锁串行，第二个找到第一个建的报名；唯一索引保证同一活动不会有两行同一个 id。
  管理 Web 每次提交使用一个 id，重试保留，成功后或重新打开表单时换新的；收到
  `idempotency_conflict` 时保留所填内容、换新 id 并重新加载报名列表，核对后可以再次提交。

需要恢复：

- 网络失败后 App 刷新活动详情。
- 管理员调整后 App 下次读取 canonical state。
- 管理员名单使用后端 `limit + offset` 分页并返回总数；CSV 导出不复用分页结果，
  必须读取该活动的全部报名记录。

## Error Model

稳定错误（`backend/src/modules/life/event_registration_errors.ts`）：

- `event_not_found`
- `event_not_open`
- `event_capacity_full`
- `event_party_size_invalid`：会友报名或修改为 `nextAction: refresh`，管理员录入为
  `review_request`。
- `registration_not_found`
- `registration_already_exists`：会友已有 active 报名，再次报名的人数或备注与它不同；
  或管理员要恢复一份已取消或缺席的报名，而该会友已另有 active 报名（`nextAction: refresh`）。
- `idempotency_conflict`：管理员线下报名的 `clientRequestId` 已用于内容不同的一次提交
  （`nextAction: refresh`）。
- `check_in_not_allowed`：已签到的报名不能由会友修改或取消；会友签到在签到窗口外时
  `evidence.reason` 为 `before_window` 或 `after_window`。

会员登录缺失或失效返回 category `authentication_required`，code 为
`member_auth_required`、`member_session_invalid` 或 `member_account_inactive`。
人数和备注相同的重复报名不是错误：后端返回会友现有的 active 报名。重复取消也不是
错误：后端返回当前活动状态。

## Main Logic Chain

```text
tap register
-> App sends registration intent
-> backend validates member and event
-> event service reads event and registration source of truth
-> service applies capacity and duplicate rules
-> repository writes registration and its member audit in one transaction
-> App refreshes event detail
-> UI shows confirmed state or a structured capacity/registration error
```

## Failure Chains

必须验证：

- 未登录。
- 活动关闭。
- 活动已隐藏或不再对会员可见。
- 名额已满。
- 重复报名。
- 网络失败后刷新。
- 管理员手动取消。
- 签到权限不足。
- App 详情接口收到 404 或 `event_not_found` 后不能回退展示旧缓存：详情页和详情弹层
  说明这则内容已无法查看，只提供“返回”，不提供无效的“重试”。离线且没有可显示的缓存时
  仍是加载失败，可以重试。

## Verification Checklist

- App 不计算最终容量。
- “我的报名”只来自后端会友报名列表，App 不按帖子筛选报名；离线时显示错误和重试。
- 管理 Web 不直接写数据库。
- 后端报名写入幂等，管理员线下报名按 `clientRequestId` 幂等。
- 会友报名/修改/取消和管理员创建/调整/签到有审计。
- 失败错误有 next action。
- App 按稳定错误码显示本地化报名/签到提示，登录缺失或失效按 category
  `authentication_required` 提示登录；无响应、非后端错误体或 `retryable` 失败提示重试；
  `validation_failed` 显示表单自己的提示，并上报一次（只含错误码、请求 ID 和字段名，
  不含会友填写的内容）；其他后端错误显示后端 message
  （`ApiError.userMessage`）；App 自身错误只显示通用提示，不显示异常文本。
- 备注发送前按契约检查：去掉首尾空白后最多 500 个 UTF-16 单位（zod 的计法，表情符号
  占两个以上）；超出时不发送，提示会友缩短。

## Related Docs

- [../core/feature_integration.md](../core/feature_integration.md)
- [../domains/member_identity.md](../domains/member_identity.md)
- [../domains/content_visibility.md](../domains/content_visibility.md)
- [../capabilities/notification_delivery.md](../capabilities/notification_delivery.md)
- [../surfaces/mobile_app.md](../surfaces/mobile_app.md)
- [../surfaces/admin_web.md](../surfaces/admin_web.md)
