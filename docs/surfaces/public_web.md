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
- 首次进入跟随浏览器/系统语言（`supportedLocaleFromTag`，与管理后台和后端读取语言标签的规则相同：
  `zh-Hant-TW`、`zh-HK`、`zh-MO` 为繁體中文）；用户手动选择后保存在浏览器本地。
- 简体中文使用基础 setting key，例如 `publicLanding.hero`。
- 其他语言使用 locale setting key，例如 `publicLanding.en.hero`、
  `publicLanding.es.hero` 和 `publicLanding.zh-Hant.hero`。
- Public Web 只负责选择 locale 和展示后端返回内容，不在前端维护另一份翻译资源真相。
- 语言入口在固定顶部导航里（`LandingNav` 的 language slot），页脚“语言”栏再提供一次；
  首次加载和错误状态时它在页面右上角。切换语言期间保留当前内容，新语言加载失败时在语言
  入口旁显示可重试提示，不用空白页替换已成功加载的内容；`<html lang>` 跟随正在显示的内容，
  不提前切换。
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

## 5. Look And Motion

页面外观（颜色、字号、布局、导航、信息条、页尾、图片）以
[Web Design System](../web_design_system.md) §2、§3、§6、§8 为准；本节只记录实现约束。

- 首屏淡入使用 `motion-v`，根层 `MotionConfig reducedMotion=user` 约束它；滚动入场是
  `v-reveal`（`src/core/scroll_reveal.ts`）加上的 CSS keyframe，只在访客正在滚动、内容从视口
  下方进入时播放一次。CSS media query 在减少动效和打印时关闭所有动画和过渡。
- 只动画 `transform` 和 `opacity`，时长不超过 0.5 s；顶部导航的深绿和米白是两层背景的
  opacity 交叉淡入，不改变布局。
- 没有开场动画：页面加载后直接显示首屏，不让访客等待。首屏元素的淡入不到一秒，不遮挡、
  不阻止点击。
- 内容默认可见：滚动入场只给已经排好的内容加短暂的淡入和上移；减少动效、没有 JavaScript、
  打印或观察器未触发时内容直接显示，整页截图不出现空白。
- 按钮和卡片只做轻微 hover / press 反馈；手机端减少复杂动效。
- 不用动效表达业务状态，业务状态必须来自 API。

## 6. First Screen And Sections

访客多用手机，最先想知道什么时候、在哪里、怎么开始：

- 顶部导航固定：页面在最顶部时透明，首屏在它下面滚动时为深绿实底，过了首屏变为米白实底；链接只指向
  存在的区块，手机端收进菜单。竖屏手机上“我是新朋友”按钮在首屏滚过之后才进入导航（首屏已有同一按钮），
  横屏和更宽的屏幕上一直保留。
- Logo 只出现一次，在顶部导航里，无装饰叠在上面。首屏依次是英文名（与标题不同时）、
  标题、宗旨三个短语（手机上是普通文字，不做成像按钮的 pill，1024 以上是标题右侧带编号的列表）、简介、主要按钮
  “我是新朋友”和较安静的文字链接“聚会时间”。“聚会时间”指向固定日程，没有时指向第一次来访
  区块；只在它通往首屏按钮没有指向的区块时显示（`planLanding` 的 `serviceTimesHref`）。
- “时间与地点”信息条在首屏底部：聚会时间、地址和查看地图、电话或邮箱。390 × 844 与
  1440 × 900 时都在第一屏内；哪一项没有设置就不显示哪一项，都没有时整条不显示。
- 第一次来访区块（`#service`）紧跟首屏，只放欢迎文案和照片；聚会时间不在页面上重复。
- 没有内容的区块不渲染：没有条目的固定日程、近期活动、照片墙和人员，没有 pillar 的宗旨，
  没有按钮的“下一步”，没有自己的商店链接（`external_link`；首屏已有的同一链接不算）的 App 区块。App 区块只有文字、亮点和
  商店按钮，不画模拟手机或伪造 App 画面；没有照片的人员和活动不显示空图框，活动改为显示日期。指向被隐藏区块的链接和按钮不显示；同一目的地只保留一个按钮。
  这些规则由 `planLanding`（`src/core/landing_sections.ts`）统一决定，组件不各自判断。
- 页脚是“联系”目的地，分栏、每栏一个小标签：时间与地点（聚会时间、地址、查看地图）、
  联系方式（电话、邮箱、社交媒体）、App（商店链接）、语言，下方是版权、法律链接和“回到顶部”。
  事实可以在页脚重复，按钮不重复。手机上每栏一行，地址和邮箱不在词中断行。
- 中文简介和区块说明不用 `text-wrap: balance`（中文没有空格，平衡换行会把一个词拆到两行），
  只用 `pretty`；标题仍然 balance，避免末行只剩一个字。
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
