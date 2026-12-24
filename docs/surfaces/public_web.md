# Public Web Surface

状态：第一版落地

`apps/public_web/` 是公开官网 landing surface。它服务访客、新朋友、会友和教会理事会的对外展示场景，不承载后台工作台，也不拥有业务 source of truth。

## 1. Surface Goal

公开官网要快速回答：

- 这是什么教会。
- 教会宗旨是什么。
- 本周什么时候、在哪里聚会。
- 新朋友如何开始。
- 公开入口、App 下载、地图和联系入口在哪里。
- 如何联系教会。

首页叙事中心：

```text
造就门徒，差派工人，领人归主
```

## 2. Ownership

Public Web owns:

- 公开 landing 页面布局。
- 首屏、导航、动效、响应式体验。
- 官网资源读取、loading 和错误展示。
- 访客行动入口，例如聚会、新朋友、App、地图和联系。

Public Web does not own:

- 讲道发布审核。
- 讲道列表、讲道详情、讲道播放和讲道文稿展示。
- 活动报名容量、截止、取消和签到规则。
- 奉献付款确认。
- 会员身份、代祷隐私、通知投递。
- 后台管理员权限。

## 3. Data Sources

第一版使用：

- `GET /v1/public/landing?locale=...` 读取官网身份、首屏、宗旨、聚会信息、教会入口、App 引导、联系信息和 CTA action。
- 同一聚合响应读取固定日程、公开人员介绍、R2 照片墙，并投影公开、已发布、尚未结束的近期活动。
- `public_landing` 分类下的 `app_settings` 是官网文案、图片和页面链接的后端 source of truth。
- 教会地址、地图链接、电话和邮箱只在“教会资料”（`church.address`、`church.mapUrl`、
  `church.contactPhone`、`church.contactEmail`）中填写一次，App 的“关于教会”卡片读取同一组设置。
  Landing 响应据此生成地图链接（`service.actions`）、地址（`contact.address`）以及电话、
  邮箱联系链接（`contact.links` 前部），每个事实只出现在一个字段里；Landing 设置不再保存
  这些事实，后端拒绝在 Landing 设置中保存地图、电话或邮箱类型的行动。
- 主日聚会时间是按语言填写的文案，只保存在 `publicLanding.<locale>.service.facts`；
  固定日程只列一周中的其他聚会，不重复主日时间。
- 所有重复展示资源使用统一 `sort` 字段，由后端按数值降序聚合；官网只按返回顺序渲染，不在组件内重复排序。
- 管理员通过管理 Web 的 Settings 页面维护官网文案、聚会时间、新朋友入口、固定日程、人员、照片、社交媒体和 App 下载入口。
- 官网不调用 `GET /v1/sermons` 作为内容列表。
- 官网不直接调用 `GET /v1/life/posts`；Landing 后端聚合层只读取 canonical Life event 投影。
- 官网不展开 App 内业务模块清单，只保留公开介绍和入口。
- 首次请求期间显示使用静态品牌标识的轻量加载状态；静态标识只负责品牌识别，
  不提供业务内容。加载背景中的媒体版位仅是无障碍隐藏的视觉骨架，不伪造活动、人物
  或照片数据。
- API 不可用时显示当前语言的可恢复错误状态和重试操作，不用本地硬编码内容
  冒充业务记录。
- 首次加载和错误状态仍提供四语切换入口；没有已加载内容时，中央错误状态是唯一错误
  反馈，避免与语言入口重复显示相同失败。

聚会时间、固定日程、人员介绍、地址、社媒、App 下载链接等资源保持 `GET /v1/public/landing?locale=...`
作为 public web 聚合入口，由后端从 settings 组合返回，不在 public Web
写死业务规则；Public Web 不自行拼接 `tel:`、`mailto:` 或地图链接。

近期活动不是 Landing setting。活动仍由 Life feature 创建、审核和发布；聚合层只返回
`type=event`、`visibility=public`、`status=published` 且尚未结束的记录。

开源源码默认不包含真实聚会时间、地址、电话、地图、社交媒体、App 下载地址或
外部宣传图片。全新部署必须由管理员在 Settings 中填写；未配置时 API 返回空列表或
空字符串，Public Web 使用无外部图片的稳定布局，不伪造联系方式。

语言规则：

- 支持 English、Español、简体中文和繁體中文。
- 首次进入跟随浏览器/系统语言；用户手动选择后保存在浏览器本地。
- 简体中文使用基础 setting key，例如 `publicLanding.hero`。
- 其他语言使用 locale setting key，例如 `publicLanding.en.hero`、
  `publicLanding.es.hero` 和 `publicLanding.zh-Hant.hero`。
- Public Web 只负责选择 locale 和展示后端返回内容，不在前端维护另一份翻译资源真相。
- 页面右上角提供独立的语言入口，不依赖持久 AppBar；它随首屏滚走，不悬浮遮挡下方文字。
  切换语言期间保留当前内容，新语言加载失败时显示可重试提示，不用空白页替换已成功加载的内容。
- 页面加载后提供四语“跳到主要内容”入口；自定义行动链接、入口卡片、
  照片墙和页脚链接必须保留清楚的键盘焦点状态。
- 图片使用后端媒体投影中的公开 URL；生产 URL 直接指向 R2 自定义媒体域名，Public Web
  不拼接 bucket、object key 或签名规则。
- 主日、活动、人员和照片墙复用同一图片失败占位；照片墙允许访客在只读查看器中
  打开大图、前后切换和使用键盘方向键，但仍只读取后端返回的公开媒体 URL。
- 浏览器标签页标题、当前语言、描述、favicon、canonical、Open Graph、Twitter Card 和
  Church JSON-LD 跟随后端返回的 identity、Hero 公开媒体与 locale；`index.html` 只提供
  首屏加载前的静态品牌默认值。Hero 没有图片时分享图回退公开 logo，不拼接私有媒体路径。

## 4. Routing And Deployment

开发入口：

```sh
bun run dev:public
```

构建入口：

```sh
bun run build:public
```

prebuilt 包包含：

```text
apps/public_web/dist
```

VPS 测试环境没有域名时，可以显式把 `public_origin` 配成同一个 IP host：

- `/` 服务 public landing。
- `/admin/` 服务 Admin Web，后台构建时必须传
  `VITE_ADMIN_BASE_PATH=/admin/`。
- `/v1` 代理 Backend API。

正式环境示例：

- `www.example.org` 服务 public landing。
- `control.example.org` 服务 Admin Web。
- `api.example.org` 或同站 `/v1` 服务 Backend API。

Backend CORS 必须同时配置两个独立来源：

- `ADMIN_WEB_ORIGIN`：管理 Web 来源。
- `PUBLIC_WEB_ORIGIN`：公开官网来源。

两个变量都支持逗号分隔的多个明确 origin；不能用通配符代替生产白名单。

## 5. Motion Rules

Public Web 可以使用 JS 动画库，但动效必须服务信息路径。

第一版使用 `motion-v`：

- 没有开场动画：页面加载后直接显示首屏，不让访客等待，也不需要按会话记住是否播放过。
- 首屏元素以不到一秒的错落淡入出现，不遮挡、不阻止点击；宗旨 pill 的一次性光扫在一秒内开始。
- 首屏宗旨视觉只展示三枚 pill，不重复展示完整宗旨文字；完整宗旨可作为语义文本保留给辅助技术。
- 主要 CTA、次要 CTA 和页脚行动使用 pill 或圆润胶囊形态；普通内容卡片不跟随变成胶囊。
- Landing 不依赖持久顶部 AppBar；首屏通过一个主要按钮和“时间与地点”信息条承接主要动作，不再有重复 Hero 按钮的快捷入口。
- Hero 下方 body 区域延续深绿光场、玻璃材质、圆润入口和柔和高光；不能突然回到普通白底官网卡片风格。
- 首屏文字和“时间与地点”信息条分层进入。
- 第一次来访、宗旨三段、“下一步”和 App 引导滚动进入。
- 按钮和卡片只做轻微 hover / press 反馈。
- 手机端减少复杂动效。
- 手机端使命卡和 App 预览应随真实内容收缩，不能沿用桌面固定展示高度制造大段空白；
  桌面端仍可保留稳定的视觉构图高度。
- Public Web 根层使用 `motion-v` 的 `MotionConfig reducedMotion=user`，统一约束 Hero、
  滚动入场和照片墙等 JS 位移/缩放；CSS media query 同时关闭非 motion-v 动画和过渡。

必须支持：

- `prefers-reduced-motion`。
- 不因动画阻塞首屏阅读。
- 不用动效表达业务状态，业务状态必须来自 API。

## 6. First Screen And Sections

访客多用手机，最先想知道什么时候、在哪里、怎么开始：

- 首屏依次是 logo（只出现一次，无装饰叠在上面）、kicker（与标题相同时不显示）、教会名称、
  宗旨三枚 pill、简介、一个主要按钮（“我是新朋友”，指向第一次来访区块），以及“时间与地点”
  信息条：聚会时间、地址和查看地图、电话和邮箱。390 宽时这些都在第一屏内。
- 第一次来访区块（`#service`）紧跟首屏，只放欢迎文案和照片；聚会时间不在页面上重复。
- 没有内容的区块不渲染：没有条目的固定日程、近期活动、照片墙和人员，没有 pillar 的宗旨，
  没有按钮的“下一步”。指向被隐藏区块的按钮不显示；同一目的地只保留一个按钮。
  这些规则由 `planLanding`（`src/core/landing_sections.ts`）统一决定，组件不各自判断。
- 页脚显示教会名称、宗旨、地址、社交媒体等其他链接、版权和“回到顶部”；电话和邮箱已在首屏，
  不在页脚重复。
- 按钮文字按原样大小写（sentence case），不全部大写。
- 宗旨卡片等高并排，不做阶梯错位；“下一步”卡片按实际数量居中排列，不留空位。

## 7. Related Docs

- [../product_vision_zh.md](../product_vision_zh.md)
- [../architecture.md](../architecture.md)
- [mobile_app.md](mobile_app.md)
- [admin_web.md](admin_web.md)
- [backend_api.md](backend_api.md)
- [../features/church_life_publishing.md](../features/church_life_publishing.md)
- [../features/event_registration.md](../features/event_registration.md)
