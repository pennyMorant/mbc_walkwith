# Audit Log

状态：审计日志领域规则

## Purpose

定义高风险动作如何记录，支持追踪、恢复、复核和责任边界。

## Source Of Truth

后端 audit log repository 是审计 source of truth。前端不能伪造或补写最终审计。

## Required Fields

- actor id。
- actor role。
- action。
- resource type。
- resource id。
- before/after 或关键 metadata。
- provider event id。
- request correlation id。
- timestamp。

## Required Events

- 管理员登录失败和权限拒绝。
- 发布、下架、归档、删除内容。
- 上传和替换讲道资源。
- 审核代祷。
- 财务查看、导出、生成证明。
- 退款、争议、对账状态变更。
- 群发通知。
- 管理员手动调整报名和签到。

## Rules

- 审计日志不能包含 raw card data。
- 敏感正文只记录引用和必要 metadata。
- 列表和导出的审计只记录筛选条件、是否有搜索和搜索文字的长度，不记录搜索文字（常是姓名
  或邮箱），也不记录读到的金额或汇总。奉献改动的审计行保留追责需要的金额。
- 读取审计要求 `audit:read`；涉及钱和人的记录（奉献、关怀、代祷、会员、后台账号、新朋友、报名、
  小组成员、排班等），其审计行的 before/after 还要求能读取该类记录的权限，否则返回
  `null`，行本身（谁、何时、什么动作、哪条记录）仍可见。规则按 resource type 只在
  `backend/src/modules/audit/audit_detail_access.ts` 定义一次，由 `AuditService.list`
  应用；每个 resource type 都在那里登记，没有登记的类型不向任何人显示 before/after。
- 审计失败时，高风险业务动作应失败或进入需复核状态。
- 后台列表按 `createdAt DESC, id DESC` 稳定排序，并使用后端签发的复合游标翻页；
  前端不能只按时间生成游标，也不能把当前已加载页面当作完整历史。
- `createdAt` 精确到毫秒（Postgres `timestamptz(3)`），与 API 序列化和游标携带的时间
  一致，翻页不会跳过同一毫秒内的行。默认值是每行写入时的 `clock_timestamp()`，同一事务
  写的多行不共用事务开始时间；时间相同的行按 `id` 排序。
- 筛选和分页均由 repository 执行。前端只提交筛选 intent，并显示后端返回的记录。

## Transaction Rule

- 改动和它的审计行在同一事务内提交。service 拥有审计快照（构建 audit row），
  repository 用绑定到该事务的审计写入器写入：Postgres 用
  `new PostgresAuditRepository(tx)`，in-memory repository 用
  `backend/src/modules/audit/deferred_audit_writer.ts` 的 `withDeferredAudit`（改动成功
  后才写审计，用 `recordAll` 一次写入它的全部审计行，要么全部写入要么一行不写；写入失败
  时撤销改动）。路由不审计改动。
- 审计写入失败时改动一起回滚，请求返回可重试的 500；重试做出改动并只审计一次，不会
  因为“改动已经在了”而漏掉真实动作，也不会把改动做两次。
- 读取、列表和导出的审计（如名单查看、CSV 导出）由路由在返回答复前写入；审计写入失败
  时请求失败，不返回数据。
- 已按此规则：活动报名（会友 intent，管理员线下报名、修改报名和签到码）、
  后台奉献基金创建和修改、年度奉献证明生成。
  Stripe webhook 驱动的奉献改动不写审计行，它们的记录是同一事务内标记为 processed 的
  provider event。
- 已按此规则：会员（管理员创建、修改和状态变更，会友自助资料更新，外部身份首次创建或
  关联 `member.identity.*`：审计行与身份、首次登录新建的会员一起提交）。
- 已按此规则：关怀（会友提交请求，管理员更新请求、创建跟进；完成跟进推动请求状态时，
  跟进行和状态变更行一起写入）。
- 已按此规则：新朋友（访客提交表单 `newcomer.submit`，管理员修改资料、创建跟进；完成
  跟进推动新朋友状态时，跟进行和状态变更行 `newcomer.update` 一起写入）。
- 已按此规则：读经计划（计划创建和修改、日程 upsert、Admin 个人分配；对方已有进行中
  assignment 时返回原 assignment，没有改动，也不写审计）、讲道讨论指引（创建、修改和
  状态变更、隐藏回应）、Bible 知识条目（创建、修改、删除）、经文心得（隐藏、恢复）。
  Bible 知识资源导入脚本没有操作管理员，不写审计。
- 已按此规则：代祷（会友提交、审核、批准、隐藏、归档和删除）。
- 已按此规则：讲道（草稿、编辑、本地 package 导入、送审、退稿、标记失败、发布、归档、
  删除、音频上传和移除、音频清理重试）。
- 已按此规则：Life 内容（创建、编辑、发布、送审、退回草稿、归档、下架和删除，
  `life_post.*`）。发布行记录通知意图（`notification.requested`，请求时还有 `type`：
  `life_post_published` 或 `weekly_bulletin_published`），不记录投递结果。
- 已按此规则：后台账号（`admin.user.create`、`admin.user.update`（含停用）、
  `admin.user.reset_password`、本人修改密码 `admin.user.change_password`；resource type
  `admin_user`）。快照只有姓名、角色和状态，不含邮箱、密码或密码哈希。开发启动时自动
  创建的 owner 没有 actor。没有实际变化的保存不写审计。
- 已按此规则：门训（旅程创建和修改、阶段、任务、指派、任务进度，`discipleship.*`；
  进度行和它推导的指派状态在同一事务内，锁住指派行）。
- 已按此规则：小组（创建、修改、申请、撤回、审核、成员状态、材料、出席）、课程（创建、
  修改、课次、报名和后台修改报名）、服事（团队、角色、排班、可用时间、签到，会友确认和
  请假）。小组成员关系变更时，会员资料的 `fellowshipGroupId` 投影也在同一事务内更新。
- 已按此规则：媒体（上传 `media.upload`、修改和授权变更 `media.update`、清理重试
  `media.cleanup.retry`，以及生活动态图片上传 `life_post.upload_image`）。对象存储操作在事务
  外：上传或迁移的事务回滚时删除新对象，旧对象在提交后删除。自动清理重试不写审计。
- 已按此规则：后台设置（`setting.update`，首次修改时 `before` 是默认值）。
- 已按此规则：后台保存的译文（`content_localization.update`，`source` 是 `admin`（手工）
  或 `ai`（自动翻译），只记录字段名，不记录译文；写入事务会锁定源内容并再次核对 revision，源内容已变更时返回
  `409 content_localization_source_changed`）。
- 已按此规则：AI provider、policy 和 budget 配置（`ai.provider.update`、
  `ai.policy.update`、`ai.budget.update`，不记录密钥）。每次使用都读取已保存的配置，所有 API 进程同时生效。
  AI provider 调用记录（测试、草稿、学习、翻译）是外部调用日志，不是改动，仍由调用方逐次写入。
- 已按此规则：单个通知投递的取消和重试（`notification.delivery.cancel`、
  `notification.delivery.retry_one`）。推送在事务外先发送，投递结果和审计行一起提交；
  provider 报错的尝试只记录在投递任务上，不写审计行。例外：批量重试到期投递
  （`notification.delivery.retry_due`）的每个投递各自提交，路由在整批结束后写一行汇总，
  因为已发出的推送不能回滚。
- 发布类改动（讲道发布、代祷批准、Life 发布）请求的通知在同一事务内排队
  （notification outbox），审计失败回滚改动时排队的通知一起回滚。
- 后台创建在改动已提交、答复丢失后重试：以下创建要求请求体带 `clientRequestId`
  （一次表单提交一个 UUID），同一 id 同一请求返回第一次创建的记录，不再写入、不再写
  审计；同一 id 不同请求返回 `409 idempotency_conflict`（见
  `docs/api_standards.md` 第 12 节）：线下报名、后台新建会友、年度奉献收据生成、关怀
  跟进、讲道手动草稿、生活动态、Life 图片和媒体图片（id 在 query 中，同一请求包括同一文件内容）、
  读经计划、讲道讨论指引、课程和课时、门训旅程/阶段/任务/指派、小组和小组材料、新朋友
  跟进、服事角色/团队/指派/可排班时间。会友和访客的提交同样要求 `clientRequestId`：代祷请求（会友和
  访客）、会友关怀请求、会友可排班时间、新朋友表单（访客）、经文心得和讲道讨论回应（会友和访客）；代祷、新朋友、
  经文心得和讨论回应的重复提交得到第一次的答复，见各 feature 文档。
- 按自然键写入、重试不会重复，因此不带 `clientRequestId` 的后台创建：小组出席（upsert）、读经计划的日程（按计划和天数 upsert）和指派（按计划和会友）。
  由唯一值挡住重试的：Bible 知识条目（id、locale、译本）、奉献基金（code）和后台管理员（email），重试得到冲突错误，而不
  是第一次的结果。

## Used By

- sermon publishing。
- event registration。
- giving flow。
- annual statement。
- prayer。
- admin web。
