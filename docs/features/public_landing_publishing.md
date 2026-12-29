# Public Landing Publishing

状态：R2 媒体与照片展示闭环

## 1. Feature Goal

让教会同工在后台维护官网上会变动的内容（聚会时间、固定日程、同工、照片、联系方式），官网自动显示它们和已发布的近期活动。教会名字、宗旨、欢迎词、各区块标题等文字写在官网自己的代码里，后端不保存。

## 2. Non-Goals

- 官网不成为讲道、报名、会员或奉献业务工作台。
- 官网不复制活动记录，也不决定活动发布、名额或报名状态。
- 后端不保存官网文案，也不决定官网有哪些区块和按钮。

## 3. Owners

- Feature owner：`public_landing` 后端聚合模块。
- 配置 owner：Settings service 的 `public_landing` category。
- 活动 owner：`church_life_publishing` 的 Life post service。
- Surface owner：Admin Settings 与 Public Web。

## 4. Source Of Truth

- 官网文案（四种语言）：官网仓库的代码。
- 首屏图片、聚会时间、固定日程、人员介绍、照片、首页显示几个活动：`app_settings` 的 `public_landing` 分类。
- 教会地址、地图链接、电话和邮箱：`church` 分类，与 App“关于教会”卡片共用；Landing 设置不保存副本。
- 社交账号 `social.*` 和商店链接 `app.*StoreUrl`、`app.googlePlayUrl`：各语言共用。
- 近期活动：公开、已发布、尚未结束且 `type=event` 的 Life post。
- 文件本体：Cloudflare R2；媒体元数据：`media_assets`。Landing 设置只保存媒体 ID。

## 5. State Model

聚会时间、固定日程、人员和照片按 locale 独立保存；首屏图片和活动数量各语言共用。目标语言没有填的列表或图片回退简体中文；聚会时间不回退，每种语言都要填。近期活动只有 Life feature 的草稿、审核、发布、下架和归档状态；Landing 只读取 `published + public` 投影。

## 6. Capability Contracts

- 图片复用统一 Object Storage capability；生产文件只写 Cloudflare R2。
- 图片 URL 由媒体 ID 在后端解析，只能来自管理员批准且未受限的公开资源。
- 内容多语言投影复用 content localization contract。

## 7. App Surface Boundary

移动 App 不读取 Landing 配置，也不依赖 Landing 的活动投影。

## 8. Admin Web Surface Boundary

Settings 页面为首屏图片、聚会时间、固定日程、人员介绍、照片墙和活动数量提供结构化编辑器。图片通过统一媒体选择器上传或复用 R2 图片，不手填 object key。活动继续在 Life 内容页面创建、审核和发布，不在 Settings 中重复录入。

Settings 页面顶部的“还缺的教会信息”列出官网和 App 仍缺的内容：各语言的聚会时间、地址、
地图链接、电话或邮箱、教会简介、隐私政策和使用条款链接。每一项都有按钮，直接打开对应设置的
编辑器。是否填写完整由后端 `GET /v1/admin/settings/completeness` 判断（`docs/api.md`
3.10），页面只负责分组和显示。

## 9. Backend Service Boundary

`GET /v1/public/landing?locale=...` 聚合 locale 对应的 Landing 配置，从 Life service 读取近期活动，并通过 Media service 把媒体 ID 解析为安全公开 URL。聚合层只生成公开只读投影，不改变活动或媒体状态。

聚合层同时读取教会资料，放入地图链接（`service.actions`）、地址（`contact.address`）以及电话、
邮箱链接（`contact.links`），每个事实只出现在一个字段里，标签使用请求语言
（`public_landing_church_facts.ts`）。Settings 写入时校验地图链接为 `http(s)`、电话只含
数字和常见分隔符、邮箱格式正确。

Public Landing 提供 Feature-owned media usage provider，从通过 schema 校验的 canonical
Settings 中解析 Hero、聚会、人员和照片墙媒体引用；Media 模块不读取原始 setting payload。
同一个结构化引用解析器也供 Settings 写入校验使用。Landing 设置的 key、schema、媒体引用和
默认内容归 Settings 模块（`backend/src/modules/settings/public_landing/`），public 模块只读取
它们；依赖方向只能是 public → settings。更新 Landing 配置时，所有非空媒体 ID
必须先通过 Media reference validator；失败时整次设置更新拒绝，旧配置继续生效。

所有重复展示项统一使用 `sort` 作为展示优先级，包括聚会时间、固定日程、人员、照片和近期活动。`sort` 为非负整数，默认 `0`，数值越大越靠前；相同值保留后台配置中的原始顺序。近期活动的 `sort` 直接来自 Life `public_posts.sort`，官网不复制活动排序状态。

## 10. Side Effects

配置更新写入 `app_settings` 并进入既有 Settings 审计链。活动发布副作用仍归 Life feature。

## 11. Lifecycle And Recovery

- 缺少可选日程、人员或活动时，官网隐藏对应区块。
- 配置不符合 contract 时拒绝更新，不发布部分损坏数据。
- API 不可用时官网照样显示自己的文字，稍后再取一次数据。

## 12. Error Model

- 无效配置：`setting_value_invalid`。
- 不可公开引用的媒体：`media_reference_invalid`。
- Landing 读取失败：官网只显示自己的文字，并自动重试。
- 活动读取失败：整个聚合请求失败，避免显示来源不明的旧活动。

## 13. Main Logic Chain

```text
管理员维护 Landing 配置 / 发布活动
-> Settings 或 Life service 保存 canonical state
-> Media service 将图片写入 R2 并保存媒体元数据
-> GET /v1/public/landing 按 locale 读取配置
-> 聚合公开、已发布、尚未结束的 event
-> 应用已有翻译投影
-> Public Web 渲染对应区块
```

## 14. Failure Chains

- 无效 JSON -> 后端 schema 拒绝 -> Admin 显示错误 -> 旧配置继续生效。
- 活动未公开或未发布 -> 不进入 Landing 响应。
- 活动结束或下架 -> 下一次请求不再返回。

## 15. Verification Checklist

- 四种 locale 均返回完整 Landing contract。
- Settings 可校验 schedule、people 和 events 配置。
- Admin 可结构化维护图片、聚会时间、日程、人员和照片，无需编辑原始 JSON；设置里没有官网文案。
- 地址、地图、电话和邮箱只在教会资料中填写；四种 locale 的官网与 App 读取同一值。
- 新安装时 Settings 顶部列出全部缺失项；填写某种语言的聚会时间、地址或电话/邮箱后，对应项消失，
  按钮打开的正是需要填写的设置。
- 只有公开、已发布、未结束的 event 被聚合。
- 活动按 `sort` 高值优先；相同优先级按开始时间升序、再按稳定 ID 排序，并受 `maxItems` 限制。
- 活动时间固定使用 `church.timezone`，不随访客设备时区改变。
- 日程和人员缺少目标语言条目时回退源语言条目。
- 人物和照片墙只输出可公开访问的媒体；缺失或受限资源不进入照片墙。
- Hero、聚会、人物和照片墙不能写入不存在、私有、待授权或受限的媒体 ID。
- 活动封面上传走统一 Media service，不再创建 VPS 本地图片。

## 16. Related Docs

- [church_life_publishing.md](church_life_publishing.md)
- [../surfaces/public_web.md](../surfaces/public_web.md)
- [../surfaces/admin_web.md](../surfaces/admin_web.md)
