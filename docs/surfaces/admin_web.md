# Admin Web Surface

状态：管理 Web 表达层边界

## Purpose

管理 Web 是教会同工和管理员的工作台，负责内容、活动、签到、小组、课程、服事排班、讲道、代祷、关怀、奉献、专项基金、年度证明、通知、统计和审计的操作表达。三阶段已增加新人跟进、读经计划和讲道讨论包的第一版管理入口，但页面仍只提交 intent，最终状态由后端 service 决定。

## Can Do

- 登录和显示管理员会话。
- 展示列表、详情、统计和任务状态。
- 提交创建、编辑、发布、下架、导出、重试等 intent。
- 上传文件到后端授权路径。
- 展示后端返回的错误、证据和下一步。

## Must Not Do

- 直接连接 Postgres。
- 直接调用 Stripe secret API。
- 直接访问对象存储私有桶。
- 直接调用 AI、通知、转录或外部 provider。
- 自己判断最终财务、报名、发布或审核状态。
- 自己判断小组成员、课程报名、服事排班、关怀隐私或通知投递最终状态。
- 只靠隐藏按钮实现权限。

## Required Pattern

```text
page/dialog/table
-> feature API helper
-> shared admin API client
-> backend admin API
-> backend service
```

## Current Route Map

真实路由定义在 `apps/admin_web/src/router.ts`。每个受保护页面必须声明
`AdminPermission`，菜单隐藏不能替代 route guard 和后端权限判断。

| Route | Page | Permission | API helper |
| --- | --- | --- | --- |
| `/login` | `LoginPage` | `auth-layout` | `core/api/auth.ts` |
| `/access-denied` | `AccessDeniedPage` | authenticated fallback | none |
| `/` | `DashboardPage` | `dashboard:read` | `core/api/dashboard.ts` |
| `/sermons` | `SermonsPage` | `sermons:read` | `core/api/sermons.ts` |
| `/bible-knowledge` | `BibleKnowledgePage` | `bible_knowledge:read` | `core/api/bible_knowledge.ts` |
| `/bible-notes` | `BibleNotesPage` | `bible_notes:read` | `core/api/bible_verse_notes.ts` |
| `/reading-plans` | `ReadingPlansPage` | `reading_plans:read` | `core/api/reading_plans.ts` |
| `/life-posts` | `LifePostsPage` | `life_posts:read` | `core/api/life_posts.ts` |
| `/worship` | `WorshipPage` | `worship:read` | `core/api/worship.ts` |
| `/prayer` | `PrayerPage` | `prayer:read` | `core/api/prayer_requests.ts` |
| `/giving` | `GivingPage` | `giving:read` | `core/api/giving.ts` |
| `/groups` | `GroupsPage` | `groups:read` | `core/api/groups.ts` |
| `/courses` | `CoursesPage` | `courses:read` | `core/api/courses.ts` |
| `/serving` | `ServingPage` | `serving:read` | `core/api/serving.ts` |
| `/member-approvals` | `MemberApprovalsPage` | `members:approve` | `core/api/members.ts` |
| `/members` | `MembersPage` | `users:read` | `core/api/members.ts` |
| `/directory` | `ChurchDirectoryPage` | `directory:read` | `core/api/church_directory.ts` |
| `/newcomers` | `NewcomersPage` | `newcomers:read` | `core/api/newcomers.ts` |
| `/care` | `CarePage` | `care:read` | `core/api/care.ts` |
| `/users` | `UsersPage` | `users:read` | `core/api/admin_users.ts` |
| `/ai` | `AiManagementPage` | `ai:read` | `core/api/ai.ts` |
| `/audit` | `AuditLogsPage` | `audit:read` | `core/api/audit_logs.ts` |
| `/media` | `MediaPage` | `media:read` | `core/api/media.ts` |
| `/notifications` | `NotificationsPage` | `notifications:read` | `core/api/notifications.ts` |
| `/settings` | `SettingsPage` | `settings:read` | `core/api/settings.ts` |

Bible Notes moderation filters through the shared filter bar (below),
preserves already loaded notes when a background refresh fails, and targets
hide/restore commands by the selected note's backend-owned id. The Admin Web
does not infer authorship, restore deleted notes, or duplicate moderation rules.

Care management filters through the shared filter bar like every list. The
page owns assignee and follow-up queries, mutation permissions, and
selection context guards; its drawer is presentation-only. Assignee loading,
follow-up history loading, request updates, and new follow-up commands expose
independent recovery states so one failure cannot hide unrelated care data or
write a late result into a newly selected request.

Life posts 的活动报名卡片负责现场签到二维码的生成、轮换和打印；二维码凭证走
`life_posts.ts` API helper，报名名单和导出需要 `life_posts:update`，最终签到状态仍以后端
`event_registrations` 为准。名单使用后端 `total/limit/offset` 分页；只有
`life_posts:read` 的只读账号不发起隐私名单请求。操作区必须表达 loading、empty、error、
确认和成功状态，CSV 直接下载为文件。

Surface rule:

- Route pages are loaded with dynamic imports so authentication, the shell,
  and the active workspace do not pull every Feature into the initial bundle.
  Stable framework, Vuetify, and content-tool dependencies use separate vendor
  chunks; route permissions and backend authorization remain unchanged.
- `router.beforeEach` enforces authentication and redirects users without page
  permission to the first allowed admin route. Authenticated accounts with no
  readable workspace land on `/access-denied` instead of an aborted navigation;
  the backend remains authoritative for every protected request.
- Admin Web can be deployed at `/` on its own domain or at `/admin/` on a
  one-IP test server. `VITE_ADMIN_BASE_PATH` is the single frontend source of
  truth for the router history base and Vite asset base.
- Feature pages call `core/api/*` helpers and may only keep local form, drawer,
  selection, snackbar, and table state.
- Standard feature headers use the shared Core page-header layout for title,
  subtitle, and responsive action placement. The owning Feature still supplies
  localized copy, permission checks, loading state, and action handlers.
- The shared shell owns the calm Material 3 surface hierarchy, constrained
  wide-screen workspace, responsive navigation, active-route presentation,
  and global card, table, dialog, and menu treatment. Feature pages must not
  recreate shell chrome or override these foundations with page-local themes.
- Operational cards with a title, supporting description, and trailing count
  or actions use the shared panel-header layout. Features continue to own the
  labels, status values, permissions, loading state, and emitted intents.
- Shared data-state, retry-alert, mobile-record, catalog-filter, and responsive
  drawer components own operational loading, empty, recovery, compact-list,
  filter, and drawer-surface presentation. Feature pages retain query,
  retry, selection, permission, and mutation ownership.
- Every operational desktop table must expose the same canonical collection as
  a compact mobile projection. New table work uses `AdminResponsiveTable` for
  breakpoint ownership, `AdminMobileRecord` for a whole-record detail intent,
  and `AdminMobileDataRow` when the record contains inline controls. These Core
  components own presentation only; filters, permissions, formatters, commands,
  and status meaning stay in the Feature.
- A desktop row whose whole surface opens a record uses
  `AdminTableActionRow`, including Enter, Space, and focus-visible behavior.
  Rows containing independent controls remain ordinary non-clickable rows so
  nested buttons keep their own semantics.
- Mutation feedback is scoped to the targeted record whenever the command has
  a stable resource id. A workspace may disable sibling commands while one
  write is active, but only the target row or button may display loading.
- Admin tables consume backend-safe DTO projections. Provider object keys,
  private storage paths, signed URLs, and other infrastructure identifiers are
  never rendered as document state. The backend projects user-facing readiness
  and exposes authorized download actions through dedicated endpoints.
- Every list filters through `AdminFilterBar` with a `useAdminFilters` state.
  The composable turns the editable form into the applied snapshot the query
  keys on: a select applies when chosen, search and other typed fields apply
  once typing pauses (300 ms), and Clear filters puts the defaults back in one
  step. The bar shows the search field, wraps the other controls beside it,
  folds them behind one Filters button with a count on phones, and shows Clear
  filters only while a filter is set. Features own the form, the snapshot
  (trimming, defaults), option lists and the query; a filter that names a
  group or sermon uses the shared name pickers (`core/query/use_admin_name_options.ts`),
  shown only when the account can read that list. There is no Apply button.
- A field or filter that names a person is a picker, never a typed id.
  `core/ui/AdminMemberPicker.vue` searches members by name or email once
  typing pauses (`usePersonNameOptions`), holds the member id the request
  sends, and names a saved id with one lookup (`usePersonName`); with
  `source="sermons"` it picks sermons by title. It is offered only with
  `users:read` (members) or `sermons:read` (sermons); without it the
  page hides the picker or, with `explain-when-hidden`, says the access is
  needed. Admin accounts (an assignee) come from `useAdminAccountNameOptions`
  under `users:read`. Lists that hold people only by id name them with
  `usePersonNames` (one cached lookup per person) and otherwise show the kind
  of person and a short id ("Member 1516f3de"). It is used by reading
  plan assignments, the newcomer's linked
  member, the annual statement generator and the audit "Done by" filter.
  Settings is on the same bar; the old filter toolbar and its Apply and Clear
  actions are gone. Editors still save explicitly.
- Texts live in `core/i18n/*_messages.ts`, one file per page or subject with
  the four languages side by side, listed in `messages.ts`. A key is in one
  file only, so one page's word never replaces another's; a word that reads
  differently on two pages gets two keys. The browser downloads one language:
  `locale_messages_plugin.ts` makes a file of each, `locale_messages.ts` loads
  the one in use, and there is no fallback to English, so
  `tests/admin_messages.test.ts` asks for all four. Texts are written for
  co-workers: no backend, API or JSON.
- A field that keeps another record's id offers it by name: `AdminContentPicker`
  (courses, reading plans, sermons), `AdminMemberPicker`
  (people, sermons); lists name it with `AdminContentName` and
  `AdminPersonName`. No page asks for an id or shows one in its text
  (`tests/content_names.test.ts`), except payment references and the audit
  drawer's technical part.
- An audit entry opens on what changed, a field to a row in words
  (`features/audit/audit_changes.ts`); ids and the raw record are folded below.
- Vuetify's own words follow the page's language (`plugins/vuetify.ts`).
- Icons are bundled one by one (`plugins/icons.ts`); a name typed for the
  landing page that is not among them loads the icon font.
- Every word a page looks up with `t("...")` exists in all four languages, and
  Traditional Chinese never shows a Simplified word;
  `tests/admin_copy_coverage.test.ts` reads the whole of `src` and fails
  otherwise.
- A list or drawer names the codes the API returns (statuses, types,
  visibility, sources) through its feature's presenter and message file
  (`sermonLabel.*`, `lifeLabel.*`, `bibleKnowledgeLabel.*`, `bibleNoteLabel.*`,
  `mediaLabel.*`, `givingLabel.*`, `memberLabel.*`, `adminUserLabel.*`,
  `groupLabel.*`, `prayerLabel.*`, `careLabel.*`, `newcomerLabel.*`,
  `notificationLabel.*`,
  `readingPlanLabel.*`, `servingLabel.*`, `courseLabel.*`, `visibilityLabel.*`,
  `resourceLabel.*`, `auditLabel.*`, `aiLabel.*`);
  they share the lookup in
  `core/i18n/code_labels.ts`. A code without a name shows as written, except
  record types and audit actions the backend may add, which read as a
  sentence-case phrase (`codeLabelOrPhrase`). Each feature keeps its own
  prefix, so "pending" reads 待审核 for a prayer and 待到岗 for a serving
  check-in. Members show their group by name and their App language by
  language name (简体中文, English). People, system and ministry pages no
  longer pass a code to `t()`; `tests/admin_code_label_usage.test.ts` keeps
  them off it.
- A page has one create action, its header's filled "New ..." button, which
  opens the create form in a drawer (`AdminResponsiveDrawer`); a create form is
  not a panel resident on the page. `?create=1`
  (`core/navigation/use_admin_create_deep_link.ts`) opens a page's create
  drawer and is then dropped from the address, so another page's "New ..."
  (the dashboard) lands on the form. Members, Sermons and Life posts read it.
- A list says how many rows it shows with `AdminShownCount` ("50 shown", and
  "more below" when the list has another page). The list APIs return a page at
  a time and no totals, so pages never tally loaded rows into status cards or
  charts that read like church-wide totals. "Load more" reads as loading while
  the list refreshes, because reading a further page would cancel the refresh
  and keep the old rows. A refresh or further page that fails keeps the loaded
  rows and shows a retry above them; only a failed first read takes the list's
  place.
- Every drawer and editor form follows one rule while it saves:
  - Its fields are disabled while its own save runs, so nothing typed can be
    lost. An editor sends one save at a time.
  - The answer belongs to the record, not to the drawer it was sent from. When
    that record is open as the answer arrives, its form shows the saved record,
    also if it was closed and opened again meanwhile. Edits the form took since
    the save was sent stay (`refill(name, fill, sent)` of
    `core/ui/use_drawer_dirty_guard.ts`, with `values(name)` as they were
    sent). It is applied again after the list reloaded, because a record can be
    opened from the old row until then.
  - A drawer the admin closed while its save ran stays closed, and an answer
    never replaces another record or a newer empty form.
  - A failure shows beside the form while that record is on screen. After its
    drawer was closed, another record was opened or the page was left, the
    shared toast tells it (`core/ui/use_command_failure.ts`). A record opened
    again starts without the error of an earlier save.
- An open form and the revision it is saved with belong together. A list reload
  or a command beside the form (an event registration) may refresh figures
  shown next to it, but never the revision alone: another admin's edit is then
  refused as a conflict instead of being overwritten. A newer revision comes
  only with a `refill` of the form, and a read that is older than the open
  record is ignored.
- Nobody types a record's id: a group's material picks its course, reading
  plan or sermon by name, verse notes are filtered by book and
  chapter, and a sermon's reference picks book, chapter and verse
  (`core/i18n/bible_books.ts`, the names of the App's Bible texts).
  A verse is picked by book, chapter and verse with `AdminVersePicker`: for
  sermon references and for the names a Bible entry has in a single verse.
- An open drawer keeps its record when the filtered list no longer holds it.
- A reading plan is one form: the first and last chapter and the number of days
  lay out its days, and each day can be changed in place. It is saved, or
  published, once with all its days.
- The serving page opens on its lists; New assignment (the page's one filled
  action), team, role, availability and arrival each open a dialog
  (`use_serving_dialogs.ts`), which closes on save and shows its own error.
- The serving forms ask before typed text is lost, like every editor; a team,
  role or arrival record the page chose itself is no unsaved change.
- An admin who edits their own account is signed out only when the backend
  refuses the session, not when it cannot be reached.
- A typed translation is an unsaved change of the page that shows the
  translation card: the page holds the drafts, asks before they are lost, and
  gives every record a card of its own. A translation request keeps the record
  and revision it was started for, also when another record is opened.
- Destructive and state-changing confirmation prompts use the shared Admin
  confirmation dialog for responsive layout, visual tone, and pending-state
  protection. Features retain permission checks, confirmation copy, target
  identity, and the command emitted after confirmation.
  A button that deletes, archives, hides or cancels asks through
  `useConfirmAction` and `AdminConfirmAction`, names the record, and says
  whether it can be undone (`core/i18n/confirm_messages.ts`).
- Editor and utility dialogs use the shared Admin dialog header for semantic
  titles, optional supporting identity, visual context, responsive wrapping,
  and an accessible close command. Features retain close guards, form state,
  validation, permissions, and mutation ownership.
- Editor and utility dialogs use the shared Admin dialog action layout for
  responsive primary, cancel, and optional leading actions. Features provide
  localized labels, pending and disabled state, and the commands emitted by
  each action; the shared layout does not decide what a command means.
- Detail and editor drawers use the shared Admin drawer header for title,
  supporting identity, status metadata, responsive wrapping, and an accessible
  close command. Features retain the canonical selected record, close guards,
  permissions, and command lifecycle.
- Repeated summary metrics use the shared responsive metric grid. Features must
  supply already calculated and localized labels, values, icons, semantic
  tones and an optional link; the shared component does not query data or
  derive business meaning. Its values are backend totals (giving summary and
  reconciliation, AI usage, dashboard metrics). On phones it lays out two
  compact columns.
- The giving page reads top to bottom: a caption saying what the totals count
  (succeeded gifts in the year, and whether the transaction filters narrow
  them), the backend totals, transactions, reconciliation (which also counts
  refunded gifts and says so on its first figure), funds beside the
  category report, statements beside the generator, then payment provider
  events, described as "payment provider notifications" rather than webhooks.
  Each card has its own filter bar; years are year selects. The gift, fund
  and provider notification drawers and the statement generator use their
  own `givingDrawer.*` and `givingStatement.*` copy in all four languages;
  the generator picks its member by name and, left empty, covers every donor. Statuses,
  the provider and the built-in categories show localized names
  (`givingLabel.*` in `core/i18n/giving_messages.ts`); a category a church
  typed itself shows as entered. At 1280 with the navigation open the page has
  no horizontal scroll: the transactions table drops its payment column when
  its card is narrower, and the reference stays in the transaction drawer.
- Dashboard leads with today's work (the backend's action items), then the
  totals: the backend's metrics without one today's work lists and without
  zeros, hidden when none is left. Recently updated and the quick actions keep
  their own heights; without quick actions the list takes the full width. The header's New
  life post is the page's one filled action; the quick actions (New sermon,
  Add member, by permission) share one quiet outlined style and
  do not repeat it. New life post and New sermon open their page's create
  drawer.
- The metric grid puts a card's label beside its icon and gives the value the
  card's full width, so an amount is not broken mid-number.
- Dashboard keeps the last analytics snapshot visible when a transport refresh
  fails and owns the retry intent. A stale snapshot exposes both its last
  successful generation time and latest refresh attempt; presentation components
  do not infer metrics, permissions, or navigation targets.
- Admin Web UI supports English, Spanish, Simplified Chinese, and Traditional
  Chinese. First load follows the browser/system locale; a manual locale choice
  is persisted in local storage.
- The shell groups permission-filtered routes into Dashboard, Content, Ministry,
  Giving, People, and System workspaces. Its command search uses the same shared
  navigation registry and the role-filtered `/v1/admin/search` projection, so hidden
  routes or unauthorized resources cannot reappear through search. Desktop keeps
  search in the app bar; compact layouts reuse the same component and query inside
  the navigation drawer instead of maintaining a second mobile search flow. Remote
  results, loading, and errors belong to the applied debounced query snapshot and
  remain hidden while the current input differs; clearing search invalidates that
  visible remote projection immediately.
- Feature detail and editor drawers use the shared responsive drawer shell. Each
  feature may choose its desktop width, while the shell caps the surface at the
  mobile viewport width and retains Vuetify's temporary-drawer behavior.
- People workspaces render member, newcomer, and care result arrays as desktop
  tables and compact mobile records. Both projections emit the same page-owned
  detail intent and share Core loading, error, retry, and empty presentation.
  Their pages retain query retry, selection, permission, and mutation ownership.
  Member filters use the shared filter bar and a group name picker; member
  detail failures remain retryable in the drawer, and late responses from
  a previously selected or closed member cannot replace the current editor.
  The detail editor covers the canonical contact, church-journey, emergency-contact,
  identity, locale, group, and notification fields exposed by the member contract.
  Save commands freeze the target member and normalized profile payload when the
  administrator submits, while refresh failures preserve the last loaded directory.
- System workspaces apply the same rule to notification deliveries, admin users,
  and audit logs. Operational commands and sensitive detail remain page-owned;
  responsive result components only present records and emit detail intents.
- Co-workers may register on `/register` while the setting
  `admin.registrationOpen` is on; the sign-in page links there only then. The
  account waits first in the Admin users list, and the dashboard names it. An
  owner opens it, compares the registration number with the one the person was
  shown, chooses the role and approves, or rejects it.
- Admin user creation and editing use presentation-only forms while the page owns
  permissions, API commands, canonical session refresh, and stale-response guards.
  Password confirmation is UI validation only; the backend remains authoritative
  for roles and account status. Resetting the current account password ends the
  current browser session, while changing its role reloads permissions from the
  backend before the shell continues.
- Notification deliveries lead with their title and name their type
  (`notifications.type.*`), status, audience and member setting
  (`notificationLabel.*`). Notification delivery filters (status, and the notification type chosen by
  name) apply when chosen and use the backend cursor through an infinite query. The page owns
  retry/cancel commands, command context, permission checks, and recovery feedback;
  filter and detail components only render state and emit intents. Background
  refresh failures preserve already loaded delivery records.
- The audit list starts with changes only; "All, with views" adds the lists and
  records that were only looked at (`scope`, [API](../api.md)).
- Audit entries read as what was done, to which kind of record, by whom: the
  action by its verb (`auditLabel.verb.<last part>`, "Updated", "Viewed the
  list") or a whole-code name where the middle part matters, the record type
  by name (`resourceLabel.*`), and the actor by admin account name when the
  account has `users:read` (in the drawer a member actor is named by one
  lookup). Audit entries carry only the actor's id, so others see "Account
  1516f3de" and the drawer says only the id was recorded. The record id stays
  in the drawer. Filters: action and record type are pickers (the action is
  sent as `.<verb>`, which the API matches as part of the code; the type
  exactly), the record id is typed and applies once typing pauses, and "Done
  by" is the member picker with admin accounts listed first. The list consumes
  the backend `createdAt + id` cursor through an infinite query. The results
  and detail drawer are presentation-only; background refresh failures
  preserve already loaded audit records and the page never reconstructs audit
  history.
- System result projections use the shared Admin data-state presentation for
  loading, error, retry, and empty feedback. The shared component owns no query,
  permission, or transport state; each page connects retry to its own query.
- Bible note moderation preserves the same
  responsive and query-state rule. Its page keeps filters, moderation
  permissions, retries, and mutation feedback separate from list errors. Bible
  note hide/restore commands freeze the selected backend note id and moderation
  reason; stale results cannot replace a later selection or reopen a closed
  drawer. Background refresh failures preserve even a previously loaded empty
  snapshot and expose a scoped retry.
- The Life post editor delegates details, publish readiness, and notification
  fields to presentation-only components. `LifePostsPage` and its controller
  retain permission checks, translation requests, AI application, and all
  create, update, review, publish, archive, and delete mutations.
- Settings uses presentation-only group and editor components. The page retains
  query ownership, permissions, value parsing, locale side effects, and the
  canonical update mutation for both ordinary and public-landing settings.
  Its search and category apply as they change, it shows how many settings
  are shown, and a background refresh failure preserves already loaded
  settings. Editor results
  are accepted only for the active setting context; editor parsing and update
  errors remain scoped to the editor drawer. The feature switch help text
  says that turning prayer or giving off also makes the API refuse their new
  writes (`docs/api.md` 3.10); the API stores only `true` or `false` there.
- The Settings page opens with "Missing church information"
  (`SettingsCompletenessPanel`). It has one row per fact the public site or the
  App still lacks: the service time, address, map link, phone or email, About
  text, and privacy and terms links. Each row has a button that opens the
  setting's editor; the service time has one button per missing language.
  The backend decides what counts as complete (`docs/api.md` 3.10); the panel
  only groups and labels the items.
- Every setting name, description and category title is in the admin locale.
  Labels are looked up by setting key, and website sections are named by
  section and language ("首屏 · 英文"). The backend label shows only for a key
  the admin has no copy for.
- Reading Plans keeps filters, plan results, and base fields in focused
  presentation components. Its page controller owns queries, mutations,
  permission checks, content locks, laying out the days, and assignment eligibility;
  the route page only composes those projections. Plan and assignment filters
  use the shared filter bar, refresh failures preserve loaded data,
  and plan and assignment commands carry frozen plan context so late results
  cannot overwrite a newly selected workspace.
- Bible Knowledge delegates entity fields and section editing to a
  presentation-only editor. The page retains CRUD, permissions, section
  normalization, verse-alias JSON parsing, and canonical request payloads.
- Shared Admin date helpers format API timestamps with the active interface
  locale and preserve invalid source values for diagnosis. Desktop and mobile
  projections must not render raw ISO timestamps or browser-default dates.
  Mobile projections never widen content visibility or duplicate moderation state;
  they invoke the same page-owned detail or hide command used by desktop views.
- Admin authentication changes clear the shared query cache before another session
  or permission scope can render role-scoped results. The cache identity includes
  the administrator id, role, and normalized permissions, not the access token: a
  renewed token of the same account keeps every mounted query attached and running,
  while signing out or another account clears everything. Concurrent expired requests
  share one Core-owned refresh operation so refresh-token rotation cannot incorrectly
  end the session. Tabs share the refresh cookie: a tab uses the session another tab
  has already stored, and when the backend answers `admin_refresh_token_superseded` it
  waits briefly for that session instead of signing out.
  Successful refreshes atomically synchronize the validated token, user, and
  permissions snapshot into the canonical auth store before the shell continues;
  partial or malformed persisted sessions are discarded as a whole. Refreshes and
  cross-tab session changes re-run the current route through the canonical guard,
  so revoked permissions cannot leave an unauthorized workspace mounted.
  Search and recent-content links identify a record
  with `?open=<resourceId>`; the destination Feature owns the resource loader,
  selected record, and localized error copy. The shared Core lifecycle owns
  cancellation, guarded retry, and loading/error presentation.
  Clearing or replacing that query invalidates the previous detail request, and
  an unmounted page cannot apply a late resource result.
- Admin login keeps local email validation, password visibility, pending state, and
  safe internal redirects in the auth surface. Password changes use the dedicated
  auth dialog, require matching confirmation, clear transient state whenever it is
  closed, and return to login after the Backend accepts the change.
- The public `app.defaultLocale` setting can be `system`, `en`, `es`,
  `zh-Hans`, or `zh-Hant`. `system` means client surfaces should follow the
  device or browser locale.

## Feature Connections

- AI content assist：讲道、生活内容和发布通知编辑器只提交受控 draft intent；
  AI 管理工作台以响应式摘要和使用记录展示 token 用量，时间遵循后台当前语言，
  不展示完整 prompt、正文或 API Key，也不在 UI 内计算费用。
  Provider 编辑器只允许对已持久化记录执行连接测试；切换记录会清除旧测试结果，
  保存时冻结编辑会话和规范化 payload；空 API Key 表示保留后端现有密钥。保存后仍以
  Backend 返回的 Provider 为准，但迟到结果不得清空或覆盖管理员随后编辑的另一条配置。
  管理数据加载使用共享可重试状态；Provider、策略、预算和连接测试错误保持为
  各自区域的操作级反馈，不会以零指标或空面板掩盖查询失败。已有 overview 刷新失败时
  保留快照；后台刷新及其他区域命令不得重灌或覆盖尚未保存的 Provider、策略或 Token 限额表单。
  模型策略以每项 capability 的响应式卡片编辑，Token 限额独立呈现；组件只发出
  保存 intent，权限、mutation、缓存失效和最终校验仍由页面及 Backend 持有。
  可编辑结果必须由管理员明确应用或丢弃，切换对象、task、locale 或源内容后旧结果
  失效。正式保存、审核和发布仍归原 feature，Admin Web 不直连 provider。
- Sermon publishing：页头唯一的主操作“新建讲道”在抽屉中打开创建表单（标题、讲员、日期、系列、主题、主要经文、摘要、讲章文件或文稿、审核备注；文稿来源由系统记录，不让管理员填写），讲道库占满页面宽度。取消会清空草稿，关闭抽屉保留已填内容；创建成功后，只有创建抽屉仍打开且期间未打开别的讲道时才转到新讲道的详情抽屉。状态、音频状态、清理状态与原因、文稿来源都显示为文字（`sermonLabel.*`），讲道日期按管理员语言显示同一天。创建草稿、上传、审核、发布，并查看或重试后端拥有的音频对象清理任务；管理 Web 不读取私有对象路径，也不把重试结果当成本地讲道状态。元数据、状态和音频写命令按 canonical revision 串行，错误只投影到匹配的讲道上下文。本地文稿读取使用 generation guard，切换讲道、重置或重新选文件后，旧读取结果不能写入当前编辑器。
- Sermon discovery：通过后端 facets 复用已发布讲员、系列和主题目录；可按主题精确筛选讲道，并在新建或编辑讲道时维护主题。页面不保存第二份主题目录。
  讲道目录在桌面表格和移动端紧凑记录中消费同一查询结果，并发出同一个详情打开 intent。
- Bible knowledge：Content 工作区维护人物、地点和读经辅助资料，不编辑本地圣经
  正文。类型、状态和译本显示为文字（`bibleKnowledgeLabel.*`），列表不在名称下显示
  稳定 ID（编辑器里仍可见）。目录筛选选择即应用、搜索停顿后应用；查询失败不显示为空目录，已有结果
  刷新失败时保留数据并可局部重试。更新和删除始终使用已选实体自身的 locale 与
  translation key，不能使用尚未应用的筛选草稿定位记录。创建、更新和删除提交冻结
  的编辑上下文；管理员在请求期间切换实体或语言目录时，旧响应不得覆盖或关闭新的
  编辑器。
- Church life publishing：创建生活内容、审核、发布、撤回和归档；底部的按钮与讲道共用 `AdminPublishActions`。发布队列在 1280 宽度
  下只有五列：标题（下方一行写可见范围，优先级高于普通时一并写出）、类型、时间、状态、
  报名（已报/名额，未开启时写“未开启”）。时间按管理员语言显示开始与结束，同一天只写
  一次日期；没有开始时间时显示时间说明（原 Meta 字段，App 卡片在没有开始时间时显示
  它），都没有则写“未定时间”。最后更新时间在抽屉副标题里与类型一起显示。类型、状态、
  可见范围、图标、报名状态和签到方式都显示为文字（`lifeLabel.*`）；手机记录让时间与
  说明换行而不截断。内容目录筛选使用草稿和已应用查询快照；选择即应用，搜索在停顿后
  应用，清除和重试是独立 intent。首次查询失败显示可恢复
  状态，已有目录刷新失败时保留 canonical 列表，且不与编辑、发布、媒体或报名命令
  错误合并。
  内容目录在桌面表格和移动端紧凑记录中消费同一安全投影；移动端不会建立第二份状态、
  可见性、权重或报名摘要。
- Event registration：创建活动、查看名单、报名管理和导出。
- Event attendance：扫码签到、手动补签、出席状态、缺席和导出。
- Group ministry：Groups 页面左侧选择/编辑小组，右侧工作台分成员（上面是等待
  审核的申请）、出席和材料；页面经 `groups.ts` 与 `group_activity.ts` helper 提交 intent，并在
  mutation 后刷新 canonical 小组和子资源。左侧目录使用共享查询状态表达，页面
  保留筛选、重试和选择 owner；筛选走共享筛选栏（选择即应用，搜索停顿后应用），刷新失败
  保留已有列表和选择，子资源与 mutation 错误不会替换目录状态。
  材料的远程筛选同样走共享筛选栏；申请、成员、材料和出席分别拥有
  初始错误、刷新警告、区域重试与命令错误。页面 controller 在 action 边界冻结小组
  id、子资源 id 和 payload，迟到结果刷新 canonical cache 但不覆盖当前小组或表单。
  成员和材料在桌面表格与移动端数据行中消费同一 canonical 数组；状态下拉框
  继续发出原有 Feature command intent，移动投影不维护第二份状态或权限判断。
- Group ministry v2：Admin 已接入成员状态、材料分配和出席记录；小组长 App
  工作台、关怀提醒和小组通知仍归 group ministry feature 后续阶段。
- Course learning：Courses 页面维护课程、课次、报名名单和学习进度；mutation 后必须
  刷新 canonical 课程及子资源。左侧课程目录使用共享 loading、empty、error 和 retry
  表达，页面保留查询 owner；筛选走共享筛选栏，刷新失败保留已有列表和选择。
  已有课程从右侧工作区进入编辑；课程、课次、报名命令错误按区域表达。报名筛选同样
  选择即应用，课程保存和课次创建使用冻结 intent；迟到结果刷新缓存但不能覆盖请求期间新增
  的表单输入。资料和逐课次出勤后续接入。
- Serving schedule：Serving 页面通过 canonical member picker 维护团队、岗位和排班，
  并在同一工作区查看、筛选和写入可用时间与到岗状态；页面不提交成员姓名/邮箱
  快照，也不自己决定冲突和签到时间。
  筛选走共享筛选栏；首次加载失败由区域数据状态处理，已有数据的刷新失败
  保留列表并提供区域重试。新建的命令错误显示在各自的对话框里，状态更新的错误显示在列表上方，状态
  更新在发起时冻结资源 ID 和目标状态。
- Serving schedule v2：完整换班替补状态机、缺口摘要、导出和提醒 dedupe 继续归
  Serving 页面，不新增独立 feature；这些链路接入前不显示假的本地操作。团队岗位、
  排班、可用时间和到岗使用独立可恢复查询状态，区域失败不渲染成空表；命令错误与
  查询错误分开反馈。
- Newcomer follow-up：People 工作区管理新朋友队列、负责人、跟进记录、邀请和转会员 intent；列表走共享筛选栏，列表和详情刷新失败均保留最后一次成功数据并在各自上下文恢复。
- Reading plan：Content/Ministry 工作区维护读经计划和每日经文引用，不编辑圣经正文。
  计划目录、日程和个人分配使用独立可重试查询状态；查询失败不显示为空结果，保存
  与分配命令错误由各自工作区单独反馈。目录和分配筛选走共享筛选栏；后台
  刷新失败保留上次成功结果。页面 controller 冻结计划、日程和分配命令的目标计划
  与 payload，延迟结果不能覆盖管理员后来选择的计划。
- Sermon discussion questions：讲道编辑页的“讨论题”部分，和讲道一起保存、发布。
- Prayer moderation：待审核、批准、隐藏、归档和隐私可见性。
- Prayer moderation workspace：列表、摘要和审核抽屉只通过
  `prayer_requests.ts` helper 提交 intent；普通保存只修改 visibility、group
  scope 和审核备注，状态由 Approve/Hide/Archive 明确动作改变。Approve 原子提交
  当前审核表单和通知 intent，删除敏感内容前必须二次确认。列表筛选走共享
  筛选栏，刷新失败保留已有敏感内容。审核命令互斥并携带发起时的
  request id；延迟结果不能重新打开、覆盖或关闭管理员后来选择的记录。
- Giving flow：查看交易、费用、退款、争议、payout、对账。交易、年度证明、
  Provider 事件、基金和对账筛选走共享筛选栏，选择即应用、输入停顿后应用；
  交易导出必须使用当前已应用快照，不能读取尚未应用的输入值。
  首次查询失败使用可重试错误状态，已有财务记录刷新失败时保留记录并局部提示；
  下载、导出、生成和保存等命令错误不得替换对应查询结果。
- Giving funds：维护奉献用途、专项基金、目标和统计。
- Annual statement：生成、重生成、下载、导出、审计。
- Member profile：会员资料、角色、状态、设备 token 和导出。
- Pastoral care：Care 页面展示关怀队列，一次保存负责人、状态、隐私等级、下次联系日期、内部备注和这次联系的记录；最终权限、状态和审计以后端为准。
- Notification delivery：通知任务、失败重试、取消和审计。
- Ministry analytics：Dashboard 展示后端按角色过滤的今日待办、精确聚合指标、
  最近更新内容、fresh/stale 快照和 drill-down；Admin 只负责本地化和
  格式化，不自行推算指标或跨 Feature 合并列表。最近更新在桌面使用表格，在窄屏
  使用同一数据源的紧凑信息行，二者必须打开同一条 Feature 深链。首次查询失败使用
  可重试状态；已有快照时刷新失败仍保留上次数据并显示告警，不能退化为空看板。
  趋势和统计导出尚未接入。
- Public landing settings：Settings 页面维护官网身份、首屏与页脚按钮、“下一步”链接、
  聚会时间、固定日程、公开人员介绍、社交媒体和 App 下载入口；教会地址、地图链接、
  电话和邮箱只在“教会资料”中填写一次，App 和官网共用；
  近期活动由 Life 中已发布的公开活动动态投影，不在 Settings 重复维护。公开官网只
  读取后端聚合后的 `/v1/public/landing?locale=...`。简体中文保留基础 key，例如
  `publicLanding.contact`；其他语言使用 locale key，例如
  `publicLanding.es.contact` 和 `publicLanding.zh-Hant.contact`。
  固定日程、公开人员和活动区文案使用结构化表单；其他低频配置保留高级 JSON
  编辑器。两种编辑方式都通过同一 Settings API 保存，并由后端契约最终校验。
  重复展示项统一编辑 `sort` 优先级，默认 `0`，数值越大越靠前；固定日程和人员
  直接显示数值字段，其他高级配置在受契约校验的 JSON 编辑器中维护。
- Media management：Media 页面使用 `media:read` 展示统一图片库和对象清理任务；
  `media:manage` 可上传、编辑无障碍/版权/焦点元数据，并撤销或恢复发布授权。页面不显示
  storage key，不直连 R2，也不在引用关系尚未规范化时提供物理删除。筛选草稿与已应用
  查询分离，页面 controller 统一持有上传、编辑、usage 查询和清理重试；卡片只表达 UI
  意图。首次加载、刷新和命令错误分别呈现，刷新失败保留已有投影，过期命令结果不得影响
  后来打开的图片上下文。桌面表格与移动端紧凑列表消费同一安全投影。

## Verification

- Provider secrets 不进入前端 bundle。
- 所有高风险动作经后端权限判断。
- 高风险动作有审计。
- 页面刷新 canonical state，不用本地状态假装成功。
