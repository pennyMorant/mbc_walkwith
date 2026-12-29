# Event Recap

状态：第一版落地（后端、合同、后台编辑、官网）

## Goal

活动结束后，教会把文字、照片和视频放到这场活动的网页上，让没来的人也看得到。

## Ownership And Source Of Truth

- 回顾属于一场 `type=event` 的 Life post，每场最多一份：`event_recaps`、`event_recap_photos`、
  `event_recap_translations`，活动删除时一起删除。后端 owner 是 `backend/src/modules/event-recaps/`。
- 照片文件和授权状态属于 [Media](../domains/media_asset.md)：回顾只存媒体 ID、顺序和说明。
- 回顾有自己的草稿/发布状态，发布和撤下都不改变活动本身，也不发通知。

## Content

| 内容 | 规则 |
| --- | --- |
| 文字 | Markdown，最多 20,000 字；草稿可以为空，发布时必填 |
| 照片 | 最多 60 张，按顺序；每张可写说明（200 字，不翻译） |
| 封面 | 照片之一；没选或不能公开时用第一张可公开的照片，再没有就用活动图片 |
| 视频 | YouTube 链接，后端只公开视频 ID |
| 完整相册 | `https://` 链接 |

## Main Chain

有 `life_posts:update` 的同工保存草稿 -> 有 `life_posts:publish` 的人勾选“照片里的人已同意”后发布 ->
`GET /v1/public/events/:eventId` 带上 `recap`，`GET /v1/public/event-recaps` 列出它，分享预览改用回顾的封面和文字。

- 每次修改都带 `expectedRevision`（还没有回顾时是 0）；同一场活动的修改逐个执行，旧版本返回
  `event_recap_state_changed`。
- 已发布的回顾继续修改要有发布权限，文字不能清空，新增照片要再次确认同意。
- 保存、发布、撤下各写一条审计（`event_recap.*`，记录是否确认了照片同意），和修改在同一事务。
- 翻译按 `textVersion` 对应，只有原文文字或原文语言改变时才增加：改照片或发布不会让翻译失效。

## Admin Editor

活动编辑抽屉里的“活动回顾”卡片打开编辑窗口，owner 是 `apps/admin_web/src/features/event-recaps/`。

- 一次可选多张照片，最多三张同时上传；某张失败只重试那一张，并沿用原来的 `clientRequestId`。失败的照片不会被保存，
  也不会挡住其他内容的保存。
- 照片先在浏览器里缩小；拖动照片或用箭头调整顺序，封面标记和官网实际使用的那张一致。
- “发布”先保存未保存的修改再发布；还有照片在上传时不能保存或发布。
- 没有发布权限的人看已发布的回顾是只读的。

## Visibility

- 只有公开且已发布的活动，其回顾才出现在官网；会友活动、已下架或已归档活动的回顾都不出现。
- 列表只含已经开始的活动（没有时间的按发布时间），最近的在前，按游标分页。
- 媒体库把照片改成限制使用后，官网立即不再返回它；后台编辑页仍显示它的位置。媒体库能看到照片用在哪场活动
  （`event_recap_photo`）。

## Website

- 活动页（链接不变）先显示回顾：封面、文字、前 8 张照片和“查看全部 N 张照片”、视频、完整相册，下面是原来的活动介绍。
  点开照片用和照片墙同一个查看器（`PhotoViewer.vue`），可左右滑动。
- 视频在访客点击播放后才连接 YouTube（无 Cookie 域名），之前不向它请求任何内容。
- `/events` 分“即将举行”和“往期回顾”；往期按教会当地的年份分组，每次读 12 场。首页显示最近 3 场，没有回顾时不显示
  这个区块；读取失败时首页也只是不显示它。

## Failure And Recovery

| 错误 | 处理 |
| --- | --- |
| `event_recap_state_changed` | 重新载入后再改 |
| `event_recap_text_missing` | 补上文字 |
| `event_recap_photo_consent_required` | 确认照片里的人同意 |
| `event_recap_publish_permission_denied` | 请有发布权限的人处理 |
| `event_recap_not_an_event` | 帖子已不是活动，刷新 |
| `media_reference_invalid` | 照片已不能公开，移除它 |

## Not Included

直接上传视频、访客评论或上传、App 内显示回顾。

## Verification

`backend/tests/event_recaps.routes.test.ts` 用同一组请求分别验证内存和 Postgres；
`apps/admin_web/tests/event_recap_editor.test.ts` 验证后台编辑；
官网仓库的 `tests/events.test.ts` 验证年份分组。
