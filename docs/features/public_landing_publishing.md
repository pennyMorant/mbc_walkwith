# Public Landing Publishing

状态：R2 媒体与照片展示闭环

## 1. Feature Goal

让教会同工通过后端配置维护官网介绍、聚会日程、牧者与同工资料和公开入口，同时让官网自动展示已经由教会审核发布的近期活动。

## 2. Non-Goals

- 官网不成为讲道、报名、会员或奉献业务工作台。
- 官网不复制活动记录，也不决定活动发布、名额或报名状态。
- 源码默认值不承载部署方的真实地址、电话、人员或聚会时间。

## 3. Owners

- Feature owner：`public_landing` 后端聚合模块。
- 配置 owner：Settings service 的 `public_landing` category。
- 活动 owner：`church_life_publishing` 的 Life post service。
- Surface owner：Admin Settings 与 Public Web。

## 4. Source Of Truth

- 身份、宗旨、聚会说明与聚会时间、固定日程、人员介绍、照片墙、社交与 App 入口：`app_settings` 的 `public_landing` 分类。
- 教会地址、地图链接、电话和邮箱：`church` 分类的 `church.address`、`church.mapUrl`、
  `church.contactPhone`、`church.contactEmail`，与 App“关于教会”卡片共用；Landing 设置不保存副本。
- 近期活动：公开、已发布、尚未结束且 `type=event` 的 Life post。
- 文件本体：Cloudflare R2；媒体元数据：`media_assets`。Landing 设置只保存媒体 ID。
- Public Web 不保存第二份内容或活动列表。

## 5. State Model

配置区块按 locale 独立保存并通过 schema 校验。日程或人员的目标语言列表为空时，保留目标语言区块文案并回退简体中文源列表。近期活动只有 Life feature 的草稿、审核、发布、下架和归档状态；Landing 只读取 `published + public` 投影。

## 6. Capability Contracts

- 图片复用统一 Object Storage capability；生产文件只写 Cloudflare R2。
- 图片 URL 由媒体 ID 在后端解析，只能来自管理员批准且未受限的公开资源。
- 内容多语言投影复用 content localization contract。

## 7. App Surface Boundary

移动 App 不读取 Landing 配置，也不依赖 Landing 的活动投影。

## 8. Admin Web Surface Boundary

Settings 页面为页脚入口、Hero、主日聚会、固定日程、人员介绍、照片墙和近期活动区块提供结构化编辑器。所有行动入口共享同一个字段组件，统一维护标题、说明、目标、类型（页面区块或网页链接）、打开方式、图标和排序。Hero、主日聚会、人物和照片墙通过统一媒体选择器上传或复用 R2 图片，不手填 object key。Hero 的行动按钮、主日聚会时间和展示顺序同样由结构化控件维护，保存时仍一次提交完整 setting。活动继续在 Life 内容页面创建、审核和发布，不在 Settings 中重复录入。

Settings 页面顶部的“还缺的教会信息”列出官网和 App 仍缺的内容：各语言的聚会时间、地址、
地图链接、电话或邮箱、教会简介、隐私政策和使用条款链接。每一项都有按钮，直接打开对应设置的
编辑器。是否填写完整由后端 `GET /v1/admin/settings/completeness` 判断（`docs/api.md`
3.10），页面只负责分组和显示。

## 9. Backend Service Boundary

`GET /v1/public/landing?locale=...` 聚合 locale 对应的 Landing 配置，从 Life service 读取近期活动，并通过 Media service 把媒体 ID 解析为安全公开 URL。聚合层只生成公开只读投影，不改变活动或媒体状态。

聚合层同时读取教会资料，在排序后的 Landing 内容上放入地图链接（`service.actions`，
聚会时间旁）、地址（`contact.address`）以及电话、邮箱联系链接（`contact.links`，已保存的
社交链接之前），每个事实只出现在一个字段里，标签使用请求语言
（`public_landing_church_facts.ts`）。Settings 写入时校验地图链接为 `http(s)`、电话只含
数字和常见分隔符、邮箱格式正确；Landing 设置中的行动只能是页面区块（`#id`）或 `http(s)`
网页链接。

Public Landing 提供 Feature-owned media usage provider，从通过 schema 校验的 canonical
Settings 中解析 Hero、聚会、人员和照片墙媒体引用；Media 模块不读取原始 setting payload。
同一个结构化引用解析器也供 Settings 写入校验使用。Landing 设置的 key、schema、媒体引用和
默认内容归 Settings 模块（`backend/src/modules/settings/public_landing/`），public 模块只读取
它们；依赖方向只能是 public → settings。更新 Landing 配置时，所有非空媒体 ID
必须先通过 Media reference validator；失败时整次设置更新拒绝，旧配置继续生效。

所有重复展示项统一使用 `sort` 作为展示优先级，包括 action、宗旨支柱、聚会事实、固定日程、人员、App highlight 和近期活动。`sort` 为非负整数，默认 `0`，数值越大越靠前；相同值保留后台配置中的原始顺序。近期活动的 `sort` 直接来自 Life `public_posts.sort`，官网不复制活动排序状态。

## 10. Side Effects

配置更新写入 `app_settings` 并进入既有 Settings 审计链。活动发布副作用仍归 Life feature。

## 11. Lifecycle And Recovery

- 缺少可选日程、人员或活动时，官网隐藏对应区块。
- 配置不符合 contract 时拒绝更新，不发布部分损坏数据。
- API 不可用时官网显示错误状态，不回退到前端硬编码业务内容。

## 12. Error Model

- 无效配置：`setting_value_invalid`。
- 不可公开引用的媒体：`media_reference_invalid`。
- Landing 读取失败：Public Web 显示可恢复错误状态。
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
- Admin 可结构化维护 Hero 与主日聚会的文案、媒体、行动按钮和聚会时间，无需编辑原始 JSON。
- 地址、地图、电话和邮箱只在教会资料中填写；四种 locale 的官网与 App 读取同一值。
- Landing 设置拒绝保存地图、电话、邮箱类型的行动和非 `#id`、非 `http(s)` 链接。
- 新安装时 Settings 顶部列出全部缺失项；填写某种语言的聚会时间、地址或电话/邮箱后，对应项消失，
  按钮打开的正是需要填写的设置。
- Hero 和页脚行动入口复用同一结构化编辑契约；官网固定顶部导航的链接和按钮由 `planLanding` 按已显示的区块决定，Settings 不提供导航、品牌或顶部按钮配置。
- 只有公开、已发布、未结束的 event 被聚合。
- 活动按 `sort` 高值优先；相同优先级按开始时间升序、再按稳定 ID 排序，并受 `maxItems` 限制。
- 活动时间固定使用 `church.timezone`，不随访客设备时区改变。
- 日程和人员缺少目标语言条目时回退源语言条目。
- 人物和照片墙只输出可公开访问的媒体；缺失或受限资源不进入照片墙。
- Hero、聚会、人物和照片墙不能写入不存在、私有、待授权或受限的媒体 ID。
- 活动封面上传走统一 Media service，不再创建 VPS 本地图片。
- Public Web 在空数据时不显示空区块；指向被隐藏区块的按钮不显示，同一目的地只有一个按钮。
- 首屏给出聚会时间、地址和地图链接、一个“我是新朋友”按钮以及电话或邮箱；390 宽时都在第一屏。
- 默认文案四种语言都不含“入口”“TTS”等内部用语，kicker 不重复标题。
- 桌面和移动布局无溢出。

## 16. Related Docs

- [church_life_publishing.md](church_life_publishing.md)
- [../surfaces/public_web.md](../surfaces/public_web.md)
- [../surfaces/admin_web.md](../surfaces/admin_web.md)
- [../sdk/public_web.md](../sdk/public_web.md)
