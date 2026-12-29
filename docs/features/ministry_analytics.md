# Ministry Analytics

状态：可信实时聚合、角色过滤和 stale snapshot 恢复第一版已接入；趋势和导出待后续阶段

## Feature Goal

让管理员在 Dashboard 查看待处理事项、内容状态、活动参与、奉献概览和聚合运营数据。

## Non-Goals

- 不展示普通用户个人敏感明细。
- 不替代财务对账 source of truth。
- 不把统计缓存作为业务最终状态。

## Owners

- Product owner：教会管理员。
- Backend owner：analytics service。
- Surface owners：Admin Dashboard。

## Source Of Truth

指标来自各 feature 的 canonical repository。analytics snapshot 是派生数据，可重算。

## State Model

- API snapshot：`fresh`、`stale`
- Admin query：`pending`、`success`、`error`
- alert：`open`、`acknowledged`、`resolved`

## Capability Contracts

- `data_export` 用于统计导出。

## App Surface Boundary

移动 App 不展示后台运营看板。

## Admin Web Surface Boundary

后台 Dashboard 第一版展示：

- 讲道草稿、发布和审核队列。
- 生活内容和未取消的活动报名人数。
- 代祷审核队列。
- 当前年度奉献金额和成功笔数。
- 按权限过滤的今日待办、指标和最近更新内容。
- 待办仅显示非零的讲道审核、生活内容审核和代祷审核。
- 最近更新只投影讲道和教会生活的标题、类型、语言、状态及更新时间，
  不读取正文或会友敏感资料。语言写在标题下方，状态用各自页面的文字。
- 快捷操作（新建讲道、添加会友、审核代祷，按权限显示）使用同一种中性样式，不重复
  页头唯一的主操作“新建生活内容”；新建类操作直接打开对应页面的新建抽屉。
- fresh/stale 快照状态、最近成功时间和最近刷新尝试时间。

趋势和统计导出后续接入。

## Backend Service Boundary

`MinistryAnalyticsService` 负责：

- 从 sermon、life、prayer 和 giving service 读取精确聚合值。
- 通过 sermon 和 life feature owner 的 `listRecentlyUpdated` 查询构建最近更新，
  Dashboard 不直接访问其 repository 或数据库表。
- 在调用 repository 前按管理员角色权限过滤数据源。
- 按角色保存当前进程内最后一次成功快照。
- 刷新失败时返回同角色 stale snapshot；不存在成功快照时返回结构化失败。
- 聚合失败写结构化 warning 日志，但不记录祷告、奉献或个人明细。
- 奉献年度必须按 `church.timezone` 计算，不能按 VPS/UTC 日历年推算。

各 feature repository 拥有自己的精确 count/summary 查询。Route 只验证
`dashboard:read` 并把管理员角色交给 service。持久化定时快照、趋势和导出后续接入。

## Side Effects

- 实时统计快照生成。
- 当前进程内按角色保存最后成功快照。

统计导出和导出审计尚未接入。

## Lifecycle And Recovery

打开 Dashboard 或点击刷新会实时重建快照。刷新失败时保留同一角色最后一次成功
快照，并显示 stale、最近成功时间和最近尝试时间。进程重启后没有历史快照；此时
聚合失败必须返回 `analytics_build_failed`，不能伪造全零成功。

Admin Web 刷新请求失败但已有成功数据时，必须保留当前快照并同时显示错误，不能因 transport 错误把整张看板隐藏。
刷新错误必须在快照区域提供独立重试，不得替换待办、指标或最近内容。stale
快照同时显示上次成功生成时间与本次刷新尝试时间，帮助管理员区分数据年龄和故障时间。
所有计数与时间按后台当前 locale 格式化。
看板先显示今日待办（后端 `actionItems`），再显示运营概览：后端 `metrics` 去掉已在今日
待办出现的项和值为 0 的项，全部去掉时不显示该区域。
有 `worship:manage` 的同工，在下一次主日崇拜开始前三天起还没有直播链接时，待办第一项是贴链接
（规则见 [Worship Live](worship_live.md)）。
下次联系日期是教会时区今天或更早的新朋友（`newcomers:manage`）和关怀请求（`care:manage`，只计该角色
能看的隐私等级）各列一项，只有数量，没有姓名或内容。

## Error Model

- `analytics_build_failed`
- `admin_permission_denied`

`analytics_export_failed` 留给后续统计导出阶段。

## Main Logic Chain

管理员打开 Dashboard -> 后端验证 `dashboard:read` -> analytics service 按角色过滤
可读数据源 -> canonical repository 执行精确 count/summary 和明确的最近更新查询 -> service
生成 fresh snapshot -> Admin 按 locale 格式化指标、待办和状态 -> 管理员从有权限的入口
drill-down 到具体 feature 页面。

## Failure Chains

- 聚合失败且已有同角色快照时展示 stale 和最近刷新尝试。
- 聚合失败且没有成功快照时返回可重试的 `analytics_build_failed`。
- 缺少业务权限时不调用对应 service，也不返回该指标或运营提示。
- finance 角色只读取和显示 giving 指标。

## Verification Checklist

- 指标为聚合数据，不泄露个人敏感内容。
- 指标使用精确 count/summary，不通过 `limit: 100` 列表长度推算。
- 财务指标与 giving source of truth 一致。
- stale 状态可见。
- route、service 和 repository owner 分离。
- Admin 四种语言都有指标和 stale 状态文案。
- 待办和最近更新均按角色过滤，且不泄露正文或个人资料。
- 后续导出必须增加权限和审计后才能启用。

## Related Docs

- [../domains/analytics_metrics.md](../domains/analytics_metrics.md)
- [../domains/privacy.md](../domains/privacy.md)
- [../domains/giving_finance.md](../domains/giving_finance.md)
- [../capabilities/data_export.md](../capabilities/data_export.md)
