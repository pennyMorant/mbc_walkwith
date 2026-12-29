# 代祷、关怀与新朋友

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/prayer-requests`](#getprayerrequests) | 读取公开代祷 | 不用登录 |
| [`POST /v1/prayer-requests`](#postprayerrequests) | 提交代祷 | 访客和会友都可以 |
| [`GET /v1/member/prayer-requests`](#getmemberprayerrequests) | 读取自己的代祷 | 必须登录 |
| [`GET /v1/member/prayer-requests/shared`](#getmemberprayerrequestsshared) | 读取会友和自己小组的代祷 | 必须登录 |
| [`GET /v1/me/care-requests`](#getmecarerequests) | 读取自己的关怀请求 | 必须登录 |
| [`GET /v1/me/care-requests/:careRequestId`](#getmecarerequestsbycarerequestid) | 读取一个关怀请求 | 必须登录 |
| [`POST /v1/me/care-requests`](#postmecarerequests) | 请求关怀 | 必须登录 |
| [`POST /v1/newcomers`](#postnewcomers) | 新朋友留下联系方式 | 不用登录 |

## getPrayerRequests

`GET /v1/prayer-requests` · 不用登录

读取公开代祷。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `visibility` | [PrayerVisibility](#prayervisibility) |  |
| `groupId` | 文字 |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[PrayerRequestListResponse](#prayerrequestlistresponse)

## postPrayerRequests

`POST /v1/prayer-requests` · 访客和会友都可以

提交代祷。

请求头：访客要带 `x-external-user-id`。

发送：

[PrayerRequestCreateRequest](#prayerrequestcreaterequest)

`data`：

[PrayerRequest](#prayerrequest)

## getMemberPrayerRequests

`GET /v1/member/prayer-requests` · 必须登录

读取自己的代祷。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `status` | [PrayerStatus](#prayerstatus) |  |
| `visibility` | [PrayerVisibility](#prayervisibility) |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[PrayerRequestListResponse](#prayerrequestlistresponse)

## getMemberPrayerRequestsShared

`GET /v1/member/prayer-requests/shared` · 必须登录

读取会友和自己小组的代祷。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `visibility` | [PrayerVisibility](#prayervisibility) |  |
| `groupId` | 文字 |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[PrayerRequestListResponse](#prayerrequestlistresponse)

## getMeCareRequests

`GET /v1/me/care-requests` · 必须登录

读取自己的关怀请求。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `status` | [CareRequestStatus](#carerequeststatus) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |

`data`：

[CareRequestSummaryListResponse](#carerequestsummarylistresponse)

## getMeCareRequestsByCareRequestId

`GET /v1/me/care-requests/:careRequestId` · 必须登录

读取一个关怀请求。

`data`：

[CareRequestSummary](#carerequestsummary)

## postMeCareRequests

`POST /v1/me/care-requests` · 必须登录

请求关怀。

发送：

[CareRequestCreateRequest](#carerequestcreaterequest)

`data`：

[CareRequestSummary](#carerequestsummary)

## postNewcomers

`POST /v1/newcomers` · 不用登录

新朋友留下联系方式。

邮箱、电话和 `x-external-user-id` 至少要有一个。

请求头：访客要带 `x-external-user-id`。

发送：

[NewcomerCreateRequest](#newcomercreaterequest)

`data`：

[NewcomerSubmission](#newcomersubmission)

## 数据结构

### PrayerVisibility

`private`、`public`、`group`、`members`

### ListCursor

文字

### PrayerRequestListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PrayerRequest](#prayerrequest) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### PrayerRequestCreateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `title` | 文字（至少 1 字，最多 200 字） | 是 |
| `body` | 文字（至少 1 字，最多 5000 字） | 是 |
| `visibility` | [PrayerVisibility](#prayervisibility)，默认 `"private"` |  |
| `groupId` | 文字（至少 1 字） 或 空 |  |
| `submitterName` | 文字（最多 120 字） |  |
| `submitterEmail` | 文字（邮箱） 或 空 |  |

### PrayerRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `visibility` | [PrayerVisibility](#prayervisibility)，默认 `"private"` |  |
| `groupId` | 文字，默认 `null` 或 空 |  |
| `status` | [PrayerStatus](#prayerstatus)，默认 `"pending"` |  |
| `submitterName` | 文字 |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### PrayerStatus

`pending`、`approved`、`hidden`、`archived`

### CareRequestStatus

`submitted`、`in_progress`、`resolved`

### UuidListCursor

文字

### CareRequestSummaryListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[CareRequestSummary](#carerequestsummary) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### CareRequestSummary

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `userId` | 文字 | 是 |
| `memberDisplayName` | 文字 | 是 |
| `memberEmail` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |
| `status` | [CareRequestStatus](#carerequeststatus)，默认 `"submitted"` |  |
| `privacyLevel` | [CarePrivacyLevel](#careprivacylevel)，默认 `"pastoral_only"` |  |
| `assigneeName` | 文字 |  |
| `nextFollowUpAt` | 文字，默认 `null` 或 空 |  |
| `version` | 整数（大于 0），默认 `1` |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### CareRequestCreateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `title` | 文字（至少 1 字，最多 180 字） | 是 |
| `body` | 文字（至少 1 字，最多 3000 字） | 是 |
| `privacyLevel` | [CarePrivacyLevel](#careprivacylevel)，默认 `"pastoral_only"` |  |

### NewcomerCreateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `externalUserId` | 文字（至少 5 字，最多 160 字） |  |
| `displayName` | 文字（至少 1 字，最多 120 字） | 是 |
| `email` | 文字（邮箱） |  |
| `phone` | 文字（最多 60 字） |  |
| `preferredLanguage` | 文字（最多 32 字） |  |
| `source` | 文字（最多 80 字），默认 `"app"` |  |
| `interest` | 文字（最多 2000 字） |  |

### NewcomerSubmission

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `displayName` | 文字 | 是 |
| `status` | [NewcomerStatus](#newcomerstatus)，默认 `"new"` |  |
| `createdAt` | 文字 | 是 |

### CarePrivacyLevel

`pastoral_only`、`assigned_team`、`admin_restricted`

### NewcomerStatus

`new`、`contacted`、`converted_to_member`、`closed`
