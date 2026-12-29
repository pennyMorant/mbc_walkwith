# Worship Live

状态：第一版落地（后端、合同、后台、官网、App）

## Goal

主日崇拜是教会**每周固定**的活动：日子和时间只设一次，同工每周只贴当周的 YouTube 直播链接，官网和 App 自动显示
下次直播、正在直播和回放。其他活动是临时活动，仍由 [Life](church_life_publishing.md) 逐个创建和发布。

## Ownership And Source Of Truth

- 后端 owner 是 `backend/src/modules/worship/`。`worship_schedule` 只有一行（星期、开始时间、时长、频道、
  是否在官网和 App 显示）；`worship_services` 按教会日历的日期保存当周的 YouTube 视频 ID。
- 时区只取 `church.timezone`，夏令时前后开始时间不变（`shared/time/zoned_time.ts`）。
- 是否正在直播只按时间判断，不询问 YouTube。
- 官网“时间与地点”里的聚会时间仍是 Landing 按语言填写的文案，两处分别维护。

## Main Chain

有 `worship:manage` 的同工（owner、admin、pastor、content_editor）在后台“主日崇拜”设好时间 -> 每周贴链接 ->
`GET /v1/public/worship` 返回 `next`（正在进行或下一次）和 `latest`（最近一次有视频且已结束的）。

- 后台列出最近结束的一次（可补正回放链接）和之后五次；其他日期返回 `worship_service_not_scheduled`。
- 每次保存带 `expectedRevision`（没保存过时是 0），和审计（`worship_schedule.save`、`worship_service.save`）在同一事务。
- 同一个视频不能用在两周，避免误贴上周的链接。
- 下一次开始前三天起、直到结束，还没有贴链接时，仪表盘的今日待办第一项提醒贴链接
  （`WorshipService.missesVideo`；关闭显示时不提醒）；后台这一页也标出“缺少链接”。
- 改到另一个星期几时，尚未结束的各周链接被清空；已结束的保留。

## Website

官网的 `worshipView`（官网仓库 `src/core/worship.ts`）按访客打开页面后的时间切换：

| 时间 | 显示 |
| --- | --- |
| 平时 | 下次直播时间；上次的回放 |
| 开始前 15 分钟到结束 | “正在直播”和播放器；首屏多一个“正在直播”链接 |
| 已开始但没有链接 | “前往 YouTube 频道”按钮，每分钟再读一次；连频道也没有时显示“正在进行”和时间 |
| 结束后 | 同一个视频变成回放，不中断正在观看的人 |

- 访客点播放后才连接 YouTube（无 Cookie 域名）。
- 没设时间或关闭“在官网和 App 显示”时整块不显示；读取失败时页面其余部分不受影响。
- 结束后每分钟再读一次，直到拿到下一次（访客的时钟偏快或请求失败时也能恢复）。
- 没有临时活动时，顶部导航的“活动”指向首页这一块。
- 首页在首屏之后显示；`/events` 顶部的“每周固定活动”显示同一内容。

## App

“生活”页周报下面的卡片（`WorshipCard`）读同一个接口，按同样的时间规则显示（`Worship.at`，
App 仓库的 `lib/features/life/domain/worship.dart`；改一处时两处一起改）：

- 平时显示下一次的时间（手机所在时区）和“观看上次崇拜”；直播时显示“观看直播”，没有当周链接时去频道，连频道也没有时显示“正在进行”。
- 视频在 YouTube App 或浏览器里打开。
- 到直播时间还没有链接时每分钟再读一次；下拉刷新和回到前台时也会再读。
- 没有网络或后端没有回答时，按上次读到的星期和时间显示下一次（`CachedWorshipRepository`，存在手机里）；
  不保存任何视频或频道链接，所以没有观看按钮。
- 没设时间、关闭显示，或从来没有读到过时不显示卡片。

## Failure And Recovery

| 错误 | 处理 |
| --- | --- |
| `worship_state_changed` | 别人刚改过，刷新后再改 |
| `worship_service_not_scheduled` | 日期已不在可编辑范围，刷新 |
| `worship_video_already_used` | 换成当周的链接 |

一次保存多周时逐周提交；某一周失败后，再按保存只提交没存好的。

## Not Included

单独某一周改时间或暂停、往期崇拜列表、自动从 YouTube 频道取链接、在 App 里直接播放。

## Verification

`backend/tests/worship.routes.test.ts`（同一组请求分别验证内存和 Postgres）、`backend/tests/zoned_time.test.ts`、
`apps/admin_web/tests/worship_page.test.ts`、官网仓库的 `tests/worship.test.ts`，App 仓库的 `test/worship_test.dart`。
