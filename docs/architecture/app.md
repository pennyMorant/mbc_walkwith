# App Architecture

状态：移动 App 端架构规则

本文档说明 MBC WalkWith App 端的责任边界。App 是会友体验入口，但不是所有业务真相的 owner。

阅读前先看：

- [../core/README.md](../core/README.md)
- [../core/contracts.md](../core/contracts.md)
- [../core/feature_integration.md](../core/feature_integration.md)
- [../surfaces/mobile_app.md](../surfaces/mobile_app.md)

## 1. App Role

App 负责：

- 展示读经、讲道、生活、活动、代祷、奉献、年度证明和个人设置。
- 收集用户输入并发起 typed intent。
- 管理页面临时状态。
- 管理本地阅读体验。
- 管理圣经 TTS 和讲道播放的设备端生命周期。
- 缓存公开或低敏内容。
- 展示后端返回的可信状态和错误恢复动作。

App 不负责：

- 决定活动报名是否最终成功。
- 决定奉献支付是否最终成功。
- 计算 Stripe 手续费、净额、payout、争议。
- 生成年度证明的可信内容。
- 决定讲道、生活内容、代祷是否可见。
- 直接连接 Postgres、Stripe、对象存储私有桶、AI provider 或通知 provider。

## 2. App Layers

推荐方向：

```text
screen/widget
  -> controller/provider
  -> repository
  -> API client / local data source / platform service
  -> backend contract or device capability
```

职责：

- screen/widget：渲染状态、收集输入、展示 loading/empty/error。
- controller/provider：把 UI intent 转成 feature action，协调 repository。
- repository：App 端 feature 数据访问 owner，隐藏 remote/local/mock 来源。
- API client：HTTP transport、auth header、错误映射。
- local data source：本地缓存、偏好、离线数据。
- platform service：TTS、音频播放、系统分享、通知 token 等设备能力。本地通知能力在 `core/platform/local_notifications.dart`（`LocalNotifications`）：App 启动时初始化本地通知插件（不依赖 Firebase），拥有点击事件流和冷启动的启动通知；读经计划提醒和 App 打开时显示的推送只排程或显示，不再初始化插件。所有被点开的通知（本地通知、冷启动通知、从系统通知栏打开的推送、通知中心里的条目）都经过 `notifications/application/notification_opener.dart`，按 App 自己的路由表（`notifications/domain/notification_route.dart`）只打开允许的页面：App 在后台时点开的（提醒、系统通知栏的推送）其余回到第一个 tab（`open`），App 内的点击（App 打开时显示的推送、通知中心里的条目）只打开指名的页面，否则停在原处（`openNamed`）；打开方式只有一条规则（`app/app_location_opening.dart`）：tab 用 go（shell 不能被 push 第二次），同时关闭盖在 shell 上的底部弹窗和对话框（它们在根 navigator 上、随 shell 页面保留，否则一个 tab 打开的弹窗会留在另一个 tab 上），其他页面 push 到当前页面之上，返回时回到原处（包括原来开着的弹窗）；要打开的正是当前页面时不再叠一份；路由器对没有匹配的地址同样回到第一个 tab。通知权限只有一个 owner（`notifications/application/notification_permission_controller.dart`）：推送注册和读经计划提醒监听它，Mine 设置、通知中心和提醒卡片都通过它请求权限或跳转系统设置，不各自保存权限状态。

UI 不直接调用 HTTP client、secure storage、TTS engine、audio engine 或分享插件，除非这是极小的纯展示工具且没有业务状态。

导航层级：四个 tab 是 `app_router.dart` 里 `StatefulShellRoute` 的分支，各有自己的 navigator，位于底部导航栏之上；其他页面都在根 navigator 上，盖住导航栏。底部弹窗一律用 `showAppBottomSheet`（`shared/widgets/app_bottom_sheet_scaffold.dart`）在根 navigator 上打开：从 tab 打开时也盖住导航栏，弹窗开着时不能切换 tab（`bun run check:mobile-sheets` 检查，规则见 [UI design system](../ui_design_system.md#9-shared-components) §9）。弹窗的 `context` 在根 navigator 下：先关闭弹窗，再打开下一页或显示 SnackBar（选章和读经计划弹窗用打开它们的页面的 `context` 打开阅读页）。

Feature actions（`features/<feature>/application/*_actions.dart`）：

- 会改变服务端或本地状态的用户动作（报名、奉献结账、小组申请、课程报名、服事回复、代祷/关怀提交、阅读计划打卡、经文标注与教会笔记、讲道讨论回复）由 feature action 执行：调用 repository，然后用 action 自己的 `Ref` 刷新受影响的 provider。
- 页面只保留自己的 pending、校验和提示状态，不在 `await` 之后用 `WidgetRef` 调用 `invalidate`。页面在请求完成前关闭时，`WidgetRef` 已失效，缓存会停留在旧状态。
- 下拉刷新统一用 `AppRefreshIndicator`（`shared/widgets/`），不直接用 `RefreshIndicator`（`check:sdk-boundaries` 检查）。`RefreshIndicator` 不处理 `onRefresh` 返回 future 的错误，刷新失败（例如离线）会变成未捕获错误并按致命错误上报；`AppRefreshIndicator` 停下指示器，失败由被刷新的 provider 状态在页面上显示：没有内容时显示错误界面；已有内容时保留内容，不换成错误（见下面的显示规则），并弹出一条 SnackBar（“暂时无法刷新，显示的是上次加载的内容”），会员才不会把保留的旧内容当成刚刷新的。提示只跟会员自己的下拉：每次下拉最多一条，提示还在时再拉不叠加；App 自己发起的刷新（语言改变、换账户、provider 自动重试）不经过 `onRefresh`，不提示。页面用必填的 `showsContent` 说明是否显示被刷新的内容（`shown`/`memberStateFor` 有值；只包住内容的指示器传 `true`，访客的占位值不算）；失败后的下一帧才判断，那时页面已换成错误界面、指示器已移走的，不提示。失败仍经 `reportUnlessExpected` 上报：后端回答和网络失败不报，`ProviderFailureReporter` 已报过的 provider 失败是同一个错误对象，不重复报，只有刷新动作本身坏了才多一条报告。
- 页面在 `await`（请求、弹窗、下拉刷新）之后还要用 `ref` 或 `setState` 时，先检查 `mounted`；需要的 provider 对象在 `await` 之前取好。等待期间页面可能已经关闭，这时再用 `WidgetRef` 会抛错。
- 同一个动作有多个入口（列表卡片和详情页）时，共用同一个 action，保证刷新范围一致。
- 会员会话只由 `memberSessionProvider`（`MemberSessionNotifier`）改变；见 `docs/sdk/auth.md`。
- 身份在 `core/identity/`：会员会话（`memberSessionProvider`，会话唯一 owner）、当前会员凭据（`currentMemberProvider`）、当前身份（`currentIdentityProvider`：账户分区键、设备外部用户 ID 和可选会员会话）、账户分区键（`localAccountKeyProvider`）和设备外部用户 ID。会员数据 provider 和 action 只从这里解析“当前用户是谁”：会话恢复完成前不请求，不把加载中当作游客；只有 token 或会员变化（登录、登出、切换账户、会话过期）才重新请求，修改资料不会。会话恢复失败是错误，不是游客。各 feature 不从 `member_auth` 取身份，也不依赖它；唯一例外是 `mine` 组合页：资料页通过 `member_auth` 的登出协调（`MemberSignOutCoordinator`）登出（`development_guidelines.md` §3.2 的跨 feature 边，`check:mobile-imports` 检查）。`member_auth` 只负责登录、注册、第三方登录页面和登出协调。
- data 层不接受 `WidgetRef`。需要 member 或 guest 身份的动作在 action 里解析身份后显式传给 repository：在用户操作时等待 `currentMemberProvider`（仅会员动作用 `requireCurrentMember`，游客时抛出 `MemberSignInRequired`），不在页面构建时读会话再传进 action。页面只用 `currentMemberProvider` 决定显示游客还是会员控件。
- 结果只给当前弹窗展示、不影响任何共享缓存的一次性请求（AI 问答）可以留在页面里，但仍经由 repository。这些例外和阅读页的设备偏好列在 `tools/scripts/mobile_presentation_data_reads.mjs` 里；其他页面直接读 repository provider 会让 `bun run check:sdk-boundaries` 失败。新朋友登记不是例外：它走 `NewcomerActions.submit`（`newcomers/application/`），由 action 解析身份并按后端规则校验表单。

长寿命控制器（`features/<feature>/application/`）：

- 讲道播放会话（`sermons/application/player/`）和圣经朗读会话（`bible/application/tts/`）是 application 层控制器，不放在 data 或 presentation。音频引擎、TTS 引擎、缓存文件和偏好存储留在 data 层。
- 控制器在 dispose 时仍可能保存最后状态（播放位置、滚动位置）。这条保存路径不能经过 `ref`：provider 在创建时取得 repository 并跟随替换，页面在 `initState` 里取得 repository。
- 需要平台目录或插件实例的 data 对象（`SharedPreferences`、媒体会话、讲道音频缓存、应用支持目录 `applicationSupportDirectoryProvider`）在 `main.dart` 启动时创建并通过 override 注入，provider 没有默认实现，不在首次读取时才调用插件。圣经内容包和讲道音频缓存都放在这个支持目录下。例外：本地数据库由 drift 的 `LazyDatabase` 在首次查询时取文档目录，年度捐献收据在每次导出时取临时目录，这两处是按操作取目录。
- 阅读器偏好（学习辅助开关、朗读语速、每章滚动位置）由 `ReaderSettingsRepository` 拥有，属于设备，不按账号隔离。
- 播放归属开始播放的账户：讲道音频源加载时登录的账户。播放期间的每次本地读写、最近播放、向服务端上报和拉取进度都写明这个账户，不在执行时重新取当前账户；当前身份已是别的账户时不上报也不拉取，账户切换后才到达的服务端进度丢弃。讲道播放中账户切换（登出、换人登录、令牌失效）时，会话先去掉播放的归属账户、停止播放状态，再暂停引擎，把位置存回原账户，然后卸载音频源；没有归属账户时引擎再报的位置既不显示也不保存，下次播放从新账户自己的位置恢复。圣经朗读同样归属开始朗读的账户：每节经文按开始朗读时已确定的账户记录阅读进度（账户加载中或会话恢复失败时不记录），另一个账户确定后朗读停止。

状态持有者：

- Riverpod 的 `Notifier`、`AsyncNotifier`、`StreamNotifier` 放在 `features/<feature>/application/`；全 App 共用的放在 `core/`（会员会话、字号）或 `theme/`（主题）。feature 的 `data/` 只做存储、API 和平台访问，在那里声明 Notifier 会让 `bun run check:sdk-boundaries` 失败。
- 页面 watch 的读 provider（`FutureProvider` 等，例如 `lifePostListProvider`、`activeReadingPlanAssignmentsProvider`、`memberGivingOverviewProvider`）同样放在 `features/<feature>/application/`，每个资源一个文件（`*_providers.dart`，只有一个时 `*_provider.dart`），经 repository provider 取数据；`data/` 只声明 repository、data source 和平台服务的 provider。页面和 widget 只 import `application/` 和 `domain/`，不 import `data/`；例外是 `tools/scripts/mobile_presentation_data_reads.mjs` 里的一次性 AI 弹窗和阅读页的设备偏好。其他页面 import `data/` 会让 `bun run check:mobile-imports` 失败，名单里没有页面再用的条目会产生警告。
- 例：读经计划提醒的设置模型在 `reading_plans/domain/`，偏好键在 `reading_plans/data/reading_plan_reminder_repository.dart`，本地通知排程在 `reading_plans/data/reading_plan_reminder_service.dart`（设备时区由 `core/platform/device_time_zone.dart` 读取），状态、通知文案和排程协调在 `reading_plans/application/reading_plan_reminder_controller.dart`（App 启动、回到前台和设备语言改变时由 `WalkWithApp` 重新排程，文案经 `core/platform/platform_localizations.dart` 按 App 当前语言取得）；最近播放的讲道（按账户）在 `sermons/application/recent_played_sermon_provider.dart`，读写仍经过 `SermonProgressRepository`。
- provider 全部手写，不用 Riverpod 代码生成；`build_runner` 只生成 Drift 数据库（`core/database/app_database.g.dart`）。

Provider 生命周期（family）：

- 默认 `autoDispose`：按 id 或请求参数取数据的 family（小组、课程、服事、生活文章详情，按周或按月的生活列表，读经计划详情和天数，阅读进度，章节标注，讲道行的离线下载状态）在最后一个监听者离开后释放，内存里不为每个打开过的 id 各留一份。会员数据的 family 依赖 `currentMemberProvider`、`currentIdentityProvider` 或 `localAccountKeyProvider`，账户切换时随之重建或释放。
- 页面按同一条规则显示 provider 的状态：有内容就显示内容（重新加载、刷新、自动重试和刷新失败之后都保留），没有内容时只有最终失败才显示错误，其余显示加载中；第一次加载自动重试期间仍是加载中，不是错误卡片。公共内容（讲道列表和详情、讨论指引、推荐讲道）读 `shown`（`core/providers/shown_content.dart`），不手写 `switch` 或 `.value`。
- 属于当前使用者的数据（会员或访客自己的小组、课程、服事、代祷、关怀、生活文章、读经计划、阅读进度、讲道播放位置，列表和详情页都一样）带上加载时的账户：provider 返回 `MemberScoped<T>`（`core/identity/member_scoped_value.dart`，用 `loadForCurrentMember` 加载），读经计划 provider 用读取时的 `CurrentIdentity.accountKey` 标记；页面用 `memberStateFor(localAccountKeyProvider 的状态)` 取显示状态，单个值用 `memberValueFor`。Riverpod 在重新加载和失败之后保留上一个值，但分不清是同一账户的刷新还是换了账户；只有标记等于已确定的当前账户的值才算内容。所以同一账户（含访客）刷新失败仍显示自己的旧值，换人登录后上一个账户的值不显示，账户加载中或会话恢复失败时谁的值都不显示。不对带标记的值用 `whenData` 或 `.value`，先取显示状态再映射。
- 加载失败的 provider 由 `ProviderFailureReporter`（`core/diagnostics/provider_failure_reporting.dart`，同样在 `main.dart` 的 `ProviderScope` 安装）上报：后端应答、网络失败、需要登录属于预期，不上报；同一个错误对象只报一次，所以会话恢复失败不会被每个依赖它的页面再报一遍。
- 失败的 provider 按 `appProviderRetry`（`core/providers/provider_retry.dart`，在 `main.dart` 的 `ProviderScope` 设置）重试：只有可能第二次就成功的请求（无响应、超时、429、5xx、后端标记可重试）快速重试两次，其余失败立即显示，由页面的重试按钮处理。Riverpod 默认对任何 `Exception` 重试 10 次约 40 秒，重试期间状态是加载中，页面会一直转圈。会话恢复（`memberSessionProvider`）完全不自动重试：App 回到前台和各重试按钮会重新恢复。
- `autoDispose` 的异步 provider 在第一个 `await` 之前取完所有 `ref.watch`。没有监听者的一次性 `ref.read(xProvider(id).future)`，或下拉刷新途中页面关闭，都可能让 provider 在加载中被释放；这时 `await` 之后再用 `ref` 会抛 `UnmountedRefException`，依赖先取好则照常返回结果。
- 短缓存：圣经书卷（`bibleBookProvider`）和章节经文（`bibleChapterVersesProvider`，含希伯来文对照）调用 `ref.keepAliveFor(bibleReaderCacheWindow)`（`core/providers/provider_cache_window.dart`），最后一个监听者离开后再保留 5 分钟，前后翻章和只读不监听的相邻章节预取不必重新打开内容包。监听者回来时停止计时；没有监听者时 invalidate 立即释放。页面被其他路由盖住或所在 tab 不活动时，flutter_riverpod 暂停它的监听：暂停的监听者不论暂停多久都保留缓存，它离开时（恢复后或直接移除）才重新开始计时。其他 family 需要短缓存时用同一个 helper，并在声明处写明时长的理由。
- `keepAlive` 只留给键空间小且有界、不按会员区分的数据，声明处写明原因：`bibleBooksProvider`（每个译本一份书卷列表，来自本地内容包）、`biblePeopleProvider` 和 `biblePlacesProvider`（每个译本一份公开参考数据；释放后每次进阅读页都要重新请求 API）。
- 测试读 `autoDispose` provider 时像 UI 一样先 `container.listen` 再读；只 `read` 不监听的值会在下一轮调度时释放。

## 3. App Source Of Truth

App 内可拥有的 source of truth：

- 阅读主题、字体、语言、圣经版本偏好。
- 最近阅读章节和本地阅读进度、私人笔记、高亮、书签、讲道本地播放位置和最近播放的讲道：按账户分区保存（访客一份，每个会员一份），换人登录后互不可见。
- 公共圣经文本的本地数据包或缓存。
- 圣经 TTS 当前状态：idle、loading、speaking、paused、error。
- 讲道播放器当前状态：playing、paused、position、speed、buffering。
- 公共讲道、公告、活动列表的缓存视图。
- 已下载 PDF 的临时文件句柄和分享状态。

后端拥有的 source of truth，App 只能读取或请求变更：

- 会员身份和权限。
- 活动报名、取消、签到。
- 奉献交易、退款、争议、费用、payout、对账。
- 年度证明生成状态和下载授权。
- 讲道、生活内容、代祷的审核和发布状态。
- 通知订阅的服务端记录。

## 4. Study And Bible TTS

读经是 App 的核心体验。

架构规则：

- 无版权或已授权圣经文本可以作为本地阅读数据。
- App 可以本地搜索、跳转、朗读、记录阅读进度。
- TTS 是“读文字圣经”，不是播放音频圣经。
- TTS lifecycle 由 App TTS service/controller 拥有。
- UI 只显示朗读状态、控制播放、展示错误和恢复动作。
- 如果未来接入学习解释或 AI，App 只调用后端接口，不直接调用 AI provider。

TTS 链路：

```text
chapter/verse selection
-> speak intent
-> text lookup
-> TTS service lifecycle
-> speaking state update
-> UI controls and progress
-> stop/pause/recover/error feedback
```

## 5. Sermons

讲道模块展示教会管理员发布的音频、文案、大纲、经文引用和相关资源。

App 可以：

- 展示讲道列表和详情。
- 播放管理员上传或后端授权的音频。
- 保存本地播放进度。
- 按经文跳回读经。
- 缓存公开讲道元数据和文案。

App 不可以：

- 决定讲道是否发布。
- 直接上传或修改讲道资源。
- 直接访问私有对象存储。
- 使用转录、AI 或对象存储 provider 密钥。

播放 lifecycle owner 是 App player service/controller。资源可见性和签名下载 URL owner 是后端。

## 6. Life, Events, And Registration

生活模块包含公告、周报、活动和报名入口。

App 负责展示：

- 公开生活内容。
- 会友可见内容。
- 活动详情、报名状态、取消入口、签到信息。

后端负责判断：

- 内容可见性。
- 活动是否开放。
- 是否需要登录。
- 是否重复报名。
- 是否还有名额。
- 是否允许修改、取消或签到。

v1 没有候补（waitlist）：名额满时后端拒绝报名。

App 只为显示镜像这些规则（`life/domain/life_post.dart` 的报名 getter），决定显示
哪些按钮；widget 不自己计算截止、名额或可否取消。没有报名摘要时（离线内容缓存）
显示“离线时无法查看报名状态”，不编造名额。详见
[../features/event_registration.md](../features/event_registration.md)。

报名链路：

```text
tap register
-> App sends registration intent
-> backend validates member/event/capacity/rules
-> backend writes registration state
-> App refreshes canonical event detail
-> UI shows confirmed/full/closed/error
```

## 7. Prayer

代祷默认高隐私。

App 可以：

- 提交代祷请求。
- 显示自己的请求。
- 显示后端允许当前会员看到的请求。
- 展示审核状态和可见性说明。

App 不可以：

- 自行扩大可见范围。
- 长期缓存私密代祷正文。
- 在本地判断小组或会友权限。

## 8. Giving And Annual Statements

奉献是高敏感度财务链路。

App 可以：

- 发起奉献意图。
- 打开 Stripe Checkout 或后端指定支付流程。
- 展示后端返回的交易历史。
- 请求年度证明。
- 下载、预览、分享后端授权的 PDF。

App 不可以：

- 处理原始卡号。
- 把支付成功页当成最终交易状态。
- 计算手续费或净额。
- 生成可信年度证明。
- 把年度证明长期放进普通缓存。

奉献链路：

```text
tap give
-> App creates checkout session through backend
-> Stripe handles payment
-> backend webhook confirms final state
-> App refreshes giving history
-> UI shows confirmed/pending/failed/refunded
```

PDF 分享链路：

```text
tap annual statement
-> App requests statement from backend
-> backend verifies member and statement status
-> backend returns signed download
-> App downloads temporary file
-> App invokes system share/open
-> temporary file is cleaned by app policy
```

## 9. App Error Model

App 错误要能区分：

- network。
- auth/session。
- permission。
- validation。
- server state conflict。
- payment pending/failure。
- media unavailable。
- TTS unsupported/interrupted。
- local cache/storage。

UI 文案应该来自结构化错误，而不是随手拼字符串。错误需要给出下一步：重试、登录、刷新、联系管理员、稍后查看、重新下载。

启动配置与错误上报：

- `main.dart` 先用 `AppConfig.fromEnvironment()`（规则在纯函数 `AppConfig.resolve`）解析 `--dart-define`，再 override `appConfigProvider`。debug 构建缺省 `API_BASE_URL` 时用 `http://localhost:3020/v1`；release 和 profile 构建必须传 https 的 `API_BASE_URL`，否则启动即抛出 `AppConfigException`。`USE_MOCK_REMOTE_DATA=true` 只在 debug 构建生效，release 和 profile 构建带上它同样启动即抛出 `AppConfigException`。
- 会员调试绕过 `DEBUG_MEMBER_AUTH_BYPASS` 默认关闭，只在 debug 构建显式传 `true` 时生效；不传时 debug 构建同样以访客身份启动，可以直接验证访客链路。
- `core/diagnostics/`：`installAppErrorHandlers` 把 `FlutterError.onError` 和 `PlatformDispatcher.onError` 接到 `AppErrorReporter`（`appErrorReporterProvider`，`main.dart` 注入同一个实例），原有 handler 和控制台输出保留。默认 `LocalAppErrorReporter` 在内存保留最近 20 条报告，debug 构建同时 `debugPrint`；还没有接入第三方崩溃平台。
- 捕获后无法就地处理的错误交给 `AppErrorReporter`，不要 `catch (_)` 静默吞掉。报告文本经过 `describeErrorForReport`/`redactForReport`，去掉邮箱、令牌、密钥、URL 查询串和 JSON/map 内容，不含会员个人资料。
- 每个 `catch` 属于三类之一（细则见 `docs/sdk/errors.md`）：预期且已处理的，捕获最窄的类型并在注释里写明理由；意外但可恢复的，保留回退并上报，repository/service 通过构造函数拿到 reporter，application 代码在第一个 `await` 前读取 `appErrorReporterProvider`；属于缺陷的，让错误进入功能已有的错误界面。
- 对任何失败都显示同一条提示的界面，用 `reportUnlessExpected`（`core/diagnostics/unexpected_error_reporting.dart`）上报意外错误：`ApiError` 和 `MemberSignInRequired` 已经由界面说明，不上报。上报的 `context` 只写操作名，不写邮箱、姓名、令牌或笔记内容。
- 内置圣经内容包 manifest 缺失或损坏时，`ContentPackManager` 上报一次，之后的查询都抛出说明原因的 `ContentPackException`，不再吞掉原因、只剩“没有可用译本”。App 只读取 manifest 里的包 id、种类、版本、名称和缩写、语言、文字方向、范围、`referenceOnly` 能力、内置资源路径；内容包只随 App 内置发布，没有下载路径，没有内置资源的包安装时直接失败；manifest 里的 SHA-256 等字段由打包工具写入，App 不校验。

## 10. App Verification

涉及 App 改动时至少验证：

- `flutter analyze`
- 目标 `flutter test`
- 手动走通改动链路的 happy path 和 failure path

高风险 App 链路还要检查：

- UI 是否越权承担业务规则。
- repository/API client 边界是否被绕过。
- 敏感内容是否进入普通缓存。
- TTS/player 生命周期是否可停止、恢复、清理。
- PDF、音频、通知 token 是否有清楚的 owner。

## 11. Related Feature Docs

- [../features/bible_tts.md](../features/bible_tts.md)
- [../features/sermon_publishing.md](../features/sermon_publishing.md)
- [../features/event_registration.md](../features/event_registration.md)
- [../features/giving_flow.md](../features/giving_flow.md)
- [../features/annual_statement.md](../features/annual_statement.md)
