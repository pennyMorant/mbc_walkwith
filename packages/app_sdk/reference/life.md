# 教会生活与活动

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/life/posts`](#getlifeposts) | 读取公开的生活内容和活动 | 不用登录 |
| [`GET /v1/life/posts/:postId`](#getlifepostsbypostid) | 读取一篇公开内容 | 不用登录 |
| [`GET /v1/life/bulletin/latest`](#getlifebulletinlatest) | 读取最新的公开周报 | 不用登录 |
| [`GET /v1/member/life/posts`](#getmemberlifeposts) | 读取会友能看的内容，带已读和自己的报名 | 必须登录 |
| [`GET /v1/member/life/posts/:postId`](#getmemberlifepostsbypostid) | 读取一篇会友内容 | 必须登录 |
| [`GET /v1/member/life/bulletin/latest`](#getmemberlifebulletinlatest) | 读取会友能看的最新周报 | 必须登录 |
| [`POST /v1/member/life/posts/:postId/read`](#postmemberlifepostsbypostidread) | 标为已读 | 必须登录 |
| [`GET /v1/me/event-registrations`](#getmeeventregistrations) | 读取自己报名过的活动 | 必须登录 |
| [`POST /v1/member/life/posts/:postId/register`](#postmemberlifepostsbypostidregister) | 报名活动 | 必须登录 |
| [`PATCH /v1/member/life/posts/:postId/registration`](#patchmemberlifepostsbypostidregistration) | 修改报名人数或备注 | 必须登录 |
| [`POST /v1/member/life/posts/:postId/registration/cancel`](#postmemberlifepostsbypostidregistrationcancel) | 取消报名 | 必须登录 |
| [`POST /v1/member/life/posts/:postId/registration/check-in`](#postmemberlifepostsbypostidregistrationcheckin) | 为自己签到 | 必须登录 |
| [`POST /v1/member/life/check-in-code`](#postmemberlifecheckincode) | 扫现场二维码签到 | 必须登录 |

## getLifePosts

`GET /v1/life/posts` · 不用登录

读取公开的生活内容和活动。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `cursor` | [LifePostListCursor](#lifepostlistcursor) |  |
| `visibility` | [LifePostVisibility](#lifepostvisibility) |  |
| `status` | [LifePostStatus](#lifepoststatus) |  |
| `query` | 文字 |  |
| `type` | [LifePostType](#lifeposttype) |  |
| `sort` | [LifePostSort](#lifepostsort) |  |
| `from` | 文字（时间） |  |
| `to` | 文字（时间） |  |

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePostListResponse](#publiclifepostlistresponse)

## getLifePostsByPostId

`GET /v1/life/posts/:postId` · 不用登录

读取一篇公开内容。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost)

## getLifeBulletinLatest

`GET /v1/life/bulletin/latest` · 不用登录

读取最新的公开周报。

没有时 `data` 是 null。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `from` | 文字（时间） | 是 |
| `to` | 文字（时间） | 是 |

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost) 或 空

## getMemberLifePosts

`GET /v1/member/life/posts` · 必须登录

读取会友能看的内容，带已读和自己的报名。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `cursor` | [LifePostListCursor](#lifepostlistcursor) |  |
| `visibility` | [LifePostVisibility](#lifepostvisibility) |  |
| `status` | [LifePostStatus](#lifepoststatus) |  |
| `query` | 文字 |  |
| `type` | [LifePostType](#lifeposttype) |  |
| `sort` | [LifePostSort](#lifepostsort) |  |
| `from` | 文字（时间） |  |
| `to` | 文字（时间） |  |

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePostListResponse](#publiclifepostlistresponse)

## getMemberLifePostsByPostId

`GET /v1/member/life/posts/:postId` · 必须登录

读取一篇会友内容。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost)

## getMemberLifeBulletinLatest

`GET /v1/member/life/bulletin/latest` · 必须登录

读取会友能看的最新周报。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `from` | 文字（时间） | 是 |
| `to` | 文字（时间） | 是 |

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost) 或 空

## postMemberLifePostsByPostIdRead

`POST /v1/member/life/posts/:postId/read` · 必须登录

标为已读。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost)

## getMeEventRegistrations

`GET /v1/me/event-registrations` · 必须登录

读取自己报名过的活动。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `50` |  |

请求头：`accept-language` 决定内容语言。

`data`：

[MemberEventRegistrationListResponse](#membereventregistrationlistresponse)

## postMemberLifePostsByPostIdRegister

`POST /v1/member/life/posts/:postId/register` · 必须登录

报名活动。

回答是报名后的活动，直接拿来替换页面上的。名额、截止时间都由后端决定。

请求头：`accept-language` 决定内容语言。

发送：

[EventRegistrationRequest](#eventregistrationrequest)

`data`：

[PublicLifePost](#publiclifepost)

## patchMemberLifePostsByPostIdRegistration

`PATCH /v1/member/life/posts/:postId/registration` · 必须登录

修改报名人数或备注。

请求头：`accept-language` 决定内容语言。

发送：

[EventRegistrationMemberUpdateRequest](#eventregistrationmemberupdaterequest)

`data`：

[PublicLifePost](#publiclifepost)

## postMemberLifePostsByPostIdRegistrationCancel

`POST /v1/member/life/posts/:postId/registration/cancel` · 必须登录

取消报名。

已经取消过也算成功。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost)

## postMemberLifePostsByPostIdRegistrationCheckIn

`POST /v1/member/life/posts/:postId/registration/check-in` · 必须登录

为自己签到。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicLifePost](#publiclifepost)

## postMemberLifeCheckInCode

`POST /v1/member/life/check-in-code` · 必须登录

扫现场二维码签到。

请求头：`accept-language` 决定内容语言。

发送：

[EventCheckInCodeCheckInRequest](#eventcheckincodecheckinrequest)

`data`：

[EventCheckInCodeCheckInResponse](#eventcheckincodecheckinresponse)

## 数据结构

### LifePostListCursor

文字

### LifePostVisibility

`public`、`members`、`group`、`private`

### LifePostStatus

`draft`、`needs_review`、`published`、`archived`

### LifePostType

`weekly_bulletin`、`sunday`、`announcement`、`event`、`fellowship`、`group`、`course`、`serving`、`prayer`、`care`、`giving`

### LifePostSort

`priority_desc`、`starts_at_asc`

### PublicLifePostListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicLifePost](#publiclifepost) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### PublicLifePost

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `sourceLocale` | [ContentLocale](#contentlocale)，默认 `"zh-Hans"` |  |
| `type` | [LifePostType](#lifeposttype) | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `meta` | 文字 |  |
| `location` | 文字 |  |
| `iconName` | 文字，默认 `"church"` |  |
| `startsAt` | 文字（时间） 或 空 |  |
| `endsAt` | 文字（时间） 或 空 |  |
| `visibility` | [LifePostVisibility](#lifepostvisibility)，默认 `"public"` |  |
| `imageMediaId` | 文字（UUID） 或 空 |  |
| `imageUrl` | 文字，默认 `null` 或 空 |  |
| `sort` | [SortValue](#sortvalue) |  |
| `ctaLabel` | 文字，默认 `null` 或 空 |  |
| `ctaUrl` | 文字，默认 `null` 或 空 |  |
| `registrationEnabled` | 是或否，默认 `false` |  |
| `registrationCapacity` | 整数 或 空 |  |
| `registrationDeadline` | 文字（时间） 或 空 |  |
| `registrationAllowCancellation` | 是或否，默认 `true` |  |
| `registrationMaxPartySize` | 整数，默认 `1` |  |
| `registrationSummary` | [EventRegistrationSummary](#eventregistrationsummary)，默认 `{}` |  |
| `status` | [LifePostStatus](#lifepoststatus)，默认 `"draft"` |  |
| `updatedAt` | 文字 | 是 |
| `isRead` | 是或否 |  |
| `readAt` | 文字（时间） 或 空 |  |

### UuidListCursor

文字

### MemberEventRegistrationListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicLifePost](#publiclifepost) | 是 |
| `nextCursor` | 文字，默认 `null` 或 空 |  |

### EventRegistrationRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `partySize` | 整数（不小于 1，不大于 20），默认 `1` |  |
| `attendeeName` | 文字（最多 120 字） |  |
| `attendeeEmail` | 文字（邮箱） |  |
| `note` | 文字（最多 500 字） |  |

### EventRegistrationMemberUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `partySize` | 整数（不小于 1，不大于 20） | 是 |
| `note` | 文字（最多 500 字） |  |

### EventCheckInCodeCheckInRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `code` | 文字（至少 4 字，最多 512 字） | 是 |

### EventCheckInCodeCheckInResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `post` | [PublicLifePost](#publiclifepost) | 是 |
| `registration` | [EventRegistration](#eventregistration) | 是 |

### ContentLocale

`en`、`es`、`zh-Hans`、`zh-Hant`

### SortValue

整数（不小于 0，不大于 2147483647），默认 `0`

### EventRegistrationSummary

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `enabled` | 是或否，默认 `false` |  |
| `capacity` | 整数 或 空 |  |
| `registeredCount` | 整数，默认 `0` |  |
| `remainingCount` | 整数 或 空 |  |
| `deadline` | 文字（时间） 或 空 |  |
| `allowCancellation` | 是或否，默认 `true` |  |
| `maxPartySize` | 整数，默认 `1` |  |
| `myRegistrationStatus` | [EventRegistrationStatus](#eventregistrationstatus) 或 空 |  |
| `myPartySize` | 整数 或 空 |  |
| `myNote` | 文字，默认 `null` 或 空 |  |
| `myCheckedInAt` | 文字（时间） 或 空 |  |
| `myCheckInMethod` | [EventRegistrationCheckInMethod](#eventregistrationcheckinmethod) 或 空 |  |

### EventRegistration

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `lifePostId` | 文字 | 是 |
| `userId` | 文字，默认 `null` 或 空 |  |
| `attendeeName` | 文字 | 是 |
| `attendeeEmail` | 文字，默认 `null` 或 空 |  |
| `partySize` | 整数 | 是 |
| `status` | [EventRegistrationStatus](#eventregistrationstatus) | 是 |
| `note` | 文字 |  |
| `checkedInAt` | 文字（时间） 或 空 |  |
| `checkInMethod` | [EventRegistrationCheckInMethod](#eventregistrationcheckinmethod) 或 空 |  |
| `checkedInByAdminUserId` | 文字，默认 `null` 或 空 |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### EventRegistrationStatus

`confirmed`、`cancelled`、`checked_in`、`absent`

### EventRegistrationCheckInMethod

`member_self`、`onsite_qr`、`admin_manual`
