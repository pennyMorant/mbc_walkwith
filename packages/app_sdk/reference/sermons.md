# 讲道

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/sermons`](#getsermons) | 读取讲道，可搜索和筛选 | 不用登录 |
| [`GET /v1/sermons/facets`](#getsermonsfacets) | 读取可筛选的讲员、系列和主题 | 不用登录 |
| [`GET /v1/sermons/recommendations`](#getsermonsrecommendations) | 读取和某段经文有关的讲道 | 不用登录 |
| [`GET /v1/sermons/:sermonId`](#getsermonsbysermonid) | 读取一篇讲道 | 不用登录 |
| [`GET /v1/sermons/:sermonId/audio`](#getsermonsbysermonidaudio) | 播放或下载讲道音频 | 不用登录 |
| [`GET /v1/sermons/:sermonId/progress`](#getsermonsbysermonidprogress) | 读取听到哪里 | 访客和会友都可以 |
| [`POST /v1/sermons/:sermonId/progress`](#postsermonsbysermonidprogress) | 保存听到哪里 | 访客和会友都可以 |
| [`GET /v1/sermons/:sermonId/discussion-guide`](#getsermonsbysermoniddiscussionguide) | 读取讲道讨论问题 | 不用登录 |
| [`POST /v1/sermon-discussion-guides/:guideId/responses`](#postsermondiscussionguidesbyguideidresponses) | 提交讨论回应 | 访客和会友都可以 |

## getSermons

`GET /v1/sermons` · 不用登录

读取讲道，可搜索和筛选。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `cursor` | [ListCursor](#listcursor) |  |
| `speaker` | 文字 |  |
| `series` | 文字 |  |
| `topic` | 文字（至少 1 字，最多 80 字） |  |
| `bookId` | 文字 |  |
| `query` | 文字 |  |
| `status` | [SermonStatus](#sermonstatus) |  |
| `from` | 文字（时间） |  |
| `to` | 文字（时间） |  |

请求头：`accept-language` 决定内容语言。

`data`：

[PublicSermonListResponse](#publicsermonlistresponse)

## getSermonsFacets

`GET /v1/sermons/facets` · 不用登录

读取可筛选的讲员、系列和主题。

`data`：

[SermonDiscoveryFacets](#sermondiscoveryfacets)

## getSermonsRecommendations

`GET /v1/sermons/recommendations` · 不用登录

读取和某段经文有关的讲道。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `bookId` | 文字（至少 1 字） | 是 |
| `chapter` | 整数（大于 0） |  |
| `verseId` | 文字（至少 1 字） |  |
| `limit` | 整数（大于 0，不大于 20），默认 `3` |  |

请求头：`accept-language` 决定内容语言。

`data`：

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicSermon](#publicsermon) | 是 |

## getSermonsBySermonId

`GET /v1/sermons/:sermonId` · 不用登录

读取一篇讲道。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicSermon](#publicsermon)

## getSermonsBySermonIdAudio

`GET /v1/sermons/:sermonId/audio` · 不用登录

播放或下载讲道音频。

支持 `range`，分段时返回 206。

回答是文件（`audio/*`），不是 JSON。

## getSermonsBySermonIdProgress

`GET /v1/sermons/:sermonId/progress` · 访客和会友都可以

读取听到哪里。

请求头：访客要带 `x-external-user-id`。

`data`：

[SermonProgress](#sermonprogress) 或 空

## postSermonsBySermonIdProgress

`POST /v1/sermons/:sermonId/progress` · 访客和会友都可以

保存听到哪里。

请求头：访客要带 `x-external-user-id`。

发送：

[SermonProgressUpdateRequest](#sermonprogressupdaterequest)

`data`：

[SermonProgress](#sermonprogress)

## getSermonsBySermonIdDiscussionGuide

`GET /v1/sermons/:sermonId/discussion-guide` · 不用登录

读取讲道讨论问题。

请求头：`accept-language` 决定内容语言。

`data`：

[PublicSermonDiscussionGuide](#publicsermondiscussionguide)

## postSermonDiscussionGuidesByGuideIdResponses

`POST /v1/sermon-discussion-guides/:guideId/responses` · 访客和会友都可以

提交讨论回应。

请求头：访客要带 `x-external-user-id`。

发送：

[SermonDiscussionResponseCreateRequest](#sermondiscussionresponsecreaterequest)

`data`：

[SermonDiscussionResponse](#sermondiscussionresponse)

## 数据结构

### ListCursor

文字

### SermonStatus

`draft`、`processing`、`needs_review`、`published`、`archived`、`failed`

### PublicSermonListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[PublicSermon](#publicsermon) | 是 |
| `nextCursor` | 文字，默认 `null` 或 空 |  |

### SermonDiscoveryFacets

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `speakers` | 列表：文字 | 是 |
| `series` | 列表：文字 | 是 |
| `topics` | 列表：文字 | 是 |

### PublicSermon

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `sourceLocale` | [ContentLocale](#contentlocale)，默认 `"zh-Hans"` |  |
| `title` | 文字 | 是 |
| `speaker` | 文字 | 是 |
| `sermonDate` | [SermonDate](#sermondate) | 是 |
| `series` | 文字，默认 `null` 或 空 |  |
| `topics` | [SermonTopics](#sermontopics)，默认 `[]` |  |
| `primaryReference` | 文字，默认 `null` 或 空 |  |
| `summary` | 文字，默认 `null` 或 空 |  |
| `durationSeconds` | 整数（不小于 0），默认 `0` |  |
| `thumbnailUrl` | 文字，默认 `null` 或 空 |  |
| `audio` | [SermonAudio](#sermonaudio)，默认 `{"url":null,"fileName":null,"mimeType":null,"sizeBytes":0,"status":"missing","uploadedAt":null}` |  |
| `status` | [SermonStatus](#sermonstatus) | 是 |
| `publishedAt` | 文字，默认 `null` 或 空 |  |
| `outline` | 列表：[SermonOutlineItem](#sermonoutlineitem) |  |
| `references` | 列表：[SermonReference](#sermonreference) |  |
| `transcript` | [SermonTranscript](#sermontranscript) 或 空 |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### SermonProgress

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `sermonId` | 文字 | 是 |
| `positionSeconds` | 整数（不小于 0） | 是 |
| `completed` | 是或否 | 是 |
| `completedAt` | 文字（时间） 或 空 | 是 |
| `updatedAt` | 文字（时间） | 是 |

### SermonProgressUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `positionSeconds` | 整数（不小于 0） | 是 |
| `completed` | 是或否，默认 `false` |  |

### PublicSermonDiscussionGuide

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `sermonId` | 文字 | 是 |
| `revision` | 整数（不小于 0） | 是 |
| `questions` | [SermonDiscussionQuestionList](#sermondiscussionquestionlist)，默认 `[]` |  |
| `actionSteps` | [SermonDiscussionActionStepList](#sermondiscussionactionsteplist)，默认 `[]` |  |
| `prayerPrompts` | [SermonDiscussionPrayerPromptList](#sermondiscussionprayerpromptlist)，默认 `[]` |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |
| `sourceLocale` | [ContentLocale](#contentlocale) | 是 |
| `title` | 文字 | 是 |
| `summary` | `""` |  |
| `status` | `"published"` |  |
| `audienceType` | `"public"` |  |
| `audienceId` | 空 |  |
| `publishedAt` | 空 |  |

### SermonDiscussionResponseCreateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `questionId` | 文字（至少 1 字，最多 80 字） 或 空 |  |
| `content` | 文字（至少 1 字，最多 5000 字） | 是 |
| `status` | `private`、`shared_with_group` |  |

### SermonDiscussionResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `guideId` | 文字 | 是 |
| `questionId` | 文字，默认 `null` 或 空 |  |
| `userType` | `member`、`external` | 是 |
| `userId` | 文字 | 是 |
| `status` | [SermonDiscussionResponseStatus](#sermondiscussionresponsestatus)，默认 `"private"` |  |
| `content` | 文字 | 是 |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### ContentLocale

`en`、`es`、`zh-Hans`、`zh-Hant`

### SermonDate

文字（日期）

### SermonTopics

列表：文字（至少 1 字，最多 80 字）

### SermonAudio

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `url` | 文字，默认 `null` 或 空 |  |
| `fileName` | 文字，默认 `null` 或 空 |  |
| `mimeType` | 文字，默认 `null` 或 空 |  |
| `sizeBytes` | 整数（不小于 0），默认 `0` |  |
| `status` | [SermonAudioStatus](#sermonaudiostatus)，默认 `"missing"` |  |
| `uploadedAt` | 文字，默认 `null` 或 空 |  |

### SermonOutlineItem

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `title` | 文字（至少 1 字） | 是 |
| `startSeconds` | 整数（不小于 0） | 是 |
| `summary` | 文字 |  |

### SermonReference

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `reference` | 文字（至少 1 字） | 是 |
| `verseId` | 文字（至少 1 字） | 是 |
| `note` | 文字 |  |
| `startSeconds` | 整数（不小于 0） 或 空 |  |

### SermonTranscript

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `text` | 文字 |  |
| `source` | 文字，默认 `null` 或 空 |  |
| `updatedAt` | 文字，默认 `null` 或 空 |  |

### SermonDiscussionQuestionList

列表：[SermonDiscussionQuestion](#sermondiscussionquestion)

### SermonDiscussionActionStepList

列表：[SermonDiscussionActionStep](#sermondiscussionactionstep)

### SermonDiscussionPrayerPromptList

列表：文字（至少 1 字，最多 500 字）

### SermonDiscussionResponseStatus

`private`、`shared_with_group`、`hidden`、`archived`

### SermonAudioStatus

`missing`、`ready`、`failed`

### SermonDiscussionQuestion

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字，最多 80 字） | 是 |
| `type` | [SermonDiscussionQuestionType](#sermondiscussionquestiontype) | 是 |
| `prompt` | 文字（至少 1 字，最多 1000 字） | 是 |
| `sort` | [SortValue](#sortvalue) |  |
| `startSeconds` | 整数（不小于 0） 或 空 |  |

### SermonDiscussionActionStep

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字，最多 80 字） | 是 |
| `title` | 文字（至少 1 字，最多 160 字） | 是 |
| `description` | 文字（最多 1000 字） |  |
| `sort` | [SortValue](#sortvalue) |  |

### SermonDiscussionQuestionType

`observation`、`interpretation`、`application`、`prayer`、`action`

### SortValue

整数（不小于 0，不大于 2147483647），默认 `0`
