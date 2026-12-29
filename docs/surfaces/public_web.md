# Public Web Surface

官网是教会自己的设计，源码在单独的私有仓库，不在这里。本仓库提供它读取的接口、要展示的内容，以及把它放到服务器上的命令。
别的教会部署本系统时，可以用同样的接口做自己的官网；没有官网时，网站首页转到管理后台。

## 1. 边界

官网只展示和提交，不拥有业务数据：发布审核、活动容量和报名规则、付款确认、会员身份、代祷隐私和后台权限都在后端。
官网不接受活动报名，也不列出或播放讲道；会友在 App 里做。

## 2. 接口

全部在 `packages/api_contracts/src/public.ts`、`event_recap.ts`、`worship.ts`、`giving.ts` 和 `auth.ts`：

| 用途 | 路径 |
| --- | --- |
| 首页内容、App 下载方式、社交账号、是否开放奉献 | `GET /v1/public/landing?locale=` |
| 活动 | `GET /v1/public/events`、`/v1/public/events/:eventId` |
| 往期回顾 | `GET /v1/public/event-recaps` |
| 主日直播 | `GET /v1/public/worship` |
| 奉献 | `/v1/public/giving*`（[Giving Flow](../features/giving_flow.md)） |
| 注销账号 | `/v1/public/account-deletion/*`（[Member Auth](../features/member_auth.md#account-deletion)） |
| 搜索引擎 | `GET /v1/public/robots`、`/v1/public/sitemap` |

## 3. 内容来自哪里

- 文案和按钮：写在官网自己的代码里，四种语言。
- 首屏图片、聚会时间、固定日程、同工和照片：`public_landing` 分类的设置，由管理后台维护（[Public Landing Publishing](../features/public_landing_publishing.md)）。
- 地址、地图、电话和邮箱：只在“教会资料”填一次。响应里各有一个字段：聚会时间在 `service.facts`，地图在
  `service.actions`，地址在 `contact.address`，电话和邮箱在 `contact.links`。官网照样显示，不自己拼链接。
- 商店链接 `app.appStoreUrl`、`app.googlePlayUrl` 和社交账号 `social.*`：各语言共用，填了才显示。
- 安卓测试版：owner 在后台“应用设置”上传安装包（`POST /v1/admin/android-test-app`），或在服务器上用 `mbcwalkwith publish-app FILE`。
  后端存进公开的存储桶，确认访客能下载后才换成新版本；文件名带版本和编号（`walkwith-1.0.0-2.apk`），编号必须比现在的大；有 Google Play 链接后，响应不再给出它。
- 活动：公开、已发布、未结束的 Life event，后端已按 `sort`、开始时间和 ID 排好，时间用 `church.timezone`。
- 隐私政策和用户协议的文字随官网；App 里的链接是设置 `legal.privacyPolicyUrl` 和 `legal.termsOfUseUrl`。

## 4. 放到服务器

官网是一组静态文件，打成 `website-<version>.tar.gz`（最上层是 `index.html`），用
`mbcwalkwith website FILE` 放好（[VPS Deployment](../vps_deployment.md)）。它和程序分开更新：更新程序不动官网，
再放一次旧文件就退回旧官网。Docker 部署时是目录 `WEBSITE_DIR`。

nginx（`tools/scripts/vps/nginx/web.conf`）的规则：

- `/`、`/events`、`/events/:id`、`/give`、`/delete-account`、`/app`、`/privacy` 和 `/terms` 都给 `index.html`，由它按路径显示；
  其他没有文件的地址也给 `index.html`，但状态是 404。官网多一个页面，这里也要加上。
- 分享活动链接时，微信、短信等 App 只读网页开头的标签。`index.html` 用 SSI 向
  `/event-share-tags/$event_id` 取这个活动的标签（`public_event_share_tags.ts`），取不到就用自己的。没有图片的活动，标签里也没有图片，由官网补上自己的；
  `$site_origin` 是网站地址，分享图需要完整网址。
