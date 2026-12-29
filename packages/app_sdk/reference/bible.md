# 圣经与读经计划

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/bible-knowledge`](#getbibleknowledge) | 读取人物、地点等查经资料 | 不用登录 |
| [`GET /v1/bible/verse-notes`](#getbibleversenotes) | 读取经文心得 | 访客和会友都可以 |
| [`POST /v1/bible/verse-notes`](#postbibleversenotes) | 写经文心得 | 访客和会友都可以 |
| [`PATCH /v1/bible/verse-notes/:noteId`](#patchbibleversenotesbynoteid) | 修改自己的心得 | 访客和会友都可以 |
| [`DELETE /v1/bible/verse-notes/:noteId`](#deletebibleversenotesbynoteid) | 删除自己的心得 | 访客和会友都可以 |
| [`GET /v1/reading-plans`](#getreadingplans) | 读取读经计划 | 访客和会友都可以 |
| [`GET /v1/reading-plans/:planId/days`](#getreadingplansbyplaniddays) | 读取计划每天读什么 | 访客和会友都可以 |
| [`POST /v1/reading-plans/:planId/assignments`](#postreadingplansbyplanidassignments) | 加入读经计划 | 访客和会友都可以 |
| [`GET /v1/me/reading-plans`](#getmereadingplans) | 读取自己的计划 | 访客和会友都可以 |
| [`GET /v1/me/reading-plans/:assignmentId`](#getmereadingplansbyassignmentid) | 读取自己一个计划的进度 | 访客和会友都可以 |
| [`PATCH /v1/reading-plans/assignments/:assignmentId/status`](#patchreadingplansassignmentsbyassignmentidstatus) | 暂停、继续或结束计划 | 访客和会友都可以 |
| [`PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId`](#patchreadingplansassignmentsbyassignmentiddaysbydayid) | 打卡某一天 | 访客和会友都可以 |
| [`POST /v1/member/ai/study`](#postmemberaistudy) | AI 查经辅助 | 必须登录 |

## getBibleKnowledge

`GET /v1/bible-knowledge` · 不用登录

读取人物、地点等查经资料。

圣经经文在 App 里，不从后端读取。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `translationId` | [BibleTranslationId](#bibletranslationid)，默认 `"web"` |  |
| `locale` | 文字，默认 `"en"` |  |
| `query` | 文字 |  |
| `type` | [BibleKnowledgeEntityType](#bibleknowledgeentitytype) |  |
| `status` | [BibleKnowledgeStatus](#bibleknowledgestatus) |  |
| `cursor` | [TextListCursor](#textlistcursor) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `50` |  |

`data`：

[BibleKnowledgeListResponse](#bibleknowledgelistresponse)

## getBibleVerseNotes

`GET /v1/bible/verse-notes` · 访客和会友都可以

读取经文心得。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `verseId` | 文字（至少 3 字，最多 40 字） | 是 |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |
| `limit` | 整数（大于 0，不大于 100），默认 `50` |  |

请求头：访客要带 `x-external-user-id`。

`data`：

[BibleVerseNoteListResponse](#bibleversenotelistresponse)

## postBibleVerseNotes

`POST /v1/bible/verse-notes` · 访客和会友都可以

写经文心得。

请求头：访客要带 `x-external-user-id`。

发送：

[BibleVerseNoteCreateRequest](#bibleversenotecreaterequest)

`data`：

[BibleVerseNote](#bibleversenote)

## patchBibleVerseNotesByNoteId

`PATCH /v1/bible/verse-notes/:noteId` · 访客和会友都可以

修改自己的心得。

请求头：访客要带 `x-external-user-id`。

发送：

[BibleVerseNoteUpdateRequest](#bibleversenoteupdaterequest)

`data`：

[BibleVerseNote](#bibleversenote)

## deleteBibleVerseNotesByNoteId

`DELETE /v1/bible/verse-notes/:noteId` · 访客和会友都可以

删除自己的心得。

请求头：访客要带 `x-external-user-id`。

`data`：

[DeletedResponse](#deletedresponse)

## getReadingPlans

`GET /v1/reading-plans` · 访客和会友都可以

读取读经计划。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |
| `limit` | 整数（大于 0，不大于 500），默认 `100` |  |
| `status` | [ReadingPlanStatus](#readingplanstatus) |  |
| `visibility` | [ReadingPlanVisibility](#readingplanvisibility) |  |
| `locale` | 文字 |  |
| `query` | 文字 |  |

请求头：访客要带 `x-external-user-id`。

`data`：

[ReadingPlanListResponse](#readingplanlistresponse)

## getReadingPlansByPlanIdDays

`GET /v1/reading-plans/:planId/days` · 访客和会友都可以

读取计划每天读什么。

请求头：访客要带 `x-external-user-id`。

`data`：

[ReadingPlanDayListResponse](#readingplandaylistresponse)

## postReadingPlansByPlanIdAssignments

`POST /v1/reading-plans/:planId/assignments` · 访客和会友都可以

加入读经计划。

请求头：访客要带 `x-external-user-id`。

`data`：

[ReadingPlanAssignment](#readingplanassignment)

## getMeReadingPlans

`GET /v1/me/reading-plans` · 访客和会友都可以

读取自己的计划。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `scope` | [ReadingPlanAssignmentScope](#readingplanassignmentscope)，默认 `"all"` |  |
| `limit` | 整数（大于 0，不大于 100），默认 `20` |  |
| `cursor` | 文字 |  |

请求头：访客要带 `x-external-user-id`。

`data`：

[ReadingPlanAssignmentListResponse](#readingplanassignmentlistresponse)

## getMeReadingPlansByAssignmentId

`GET /v1/me/reading-plans/:assignmentId` · 访客和会友都可以

读取自己一个计划的进度。

请求头：访客要带 `x-external-user-id`。

`data`：

[ReadingPlanAssignmentDetail](#readingplanassignmentdetail)

## patchReadingPlansAssignmentsByAssignmentIdStatus

`PATCH /v1/reading-plans/assignments/:assignmentId/status` · 访客和会友都可以

暂停、继续或结束计划。

请求头：访客要带 `x-external-user-id`。

发送：

[ReadingPlanAssignmentStatusUpdateRequest](#readingplanassignmentstatusupdaterequest)

`data`：

[ReadingPlanAssignment](#readingplanassignment)

## patchReadingPlansAssignmentsByAssignmentIdDaysByDayId

`PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId` · 访客和会友都可以

打卡某一天。

请求头：访客要带 `x-external-user-id`。

发送：

[ReadingPlanDayProgressUpdateRequest](#readingplandayprogressupdaterequest)

`data`：

[ReadingPlanDayProgress](#readingplandayprogress)

## postMemberAiStudy

`POST /v1/member/ai/study` · 必须登录

AI 查经辅助。

只供学习参考，页面要显示提醒。教会可能没有开通。

发送：

[MemberAiStudyRequest](#memberaistudyrequest)

`data`：

[AiDraftResponse](#aidraftresponse)

## 数据结构

### BibleTranslationId

`web`、`cuvs`、`cuvt`

### BibleKnowledgeEntityType

`person`、`place`

### BibleKnowledgeStatus

`draft`、`processing`、`needs_review`、`published`、`archived`、`failed`

### TextListCursor

文字

### BibleKnowledgeListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[BibleKnowledgeEntity](#bibleknowledgeentity) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### UuidListCursor

文字

### BibleVerseNoteListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[BibleVerseNote](#bibleversenote) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### BibleVerseNoteCreateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `verseId` | 文字（至少 3 字，最多 40 字） | 是 |
| `bookId` | 文字（至少 2 字，最多 20 字） | 是 |
| `chapter` | 整数（大于 0，不大于 200） | 是 |
| `verse` | 整数（大于 0，不大于 200） | 是 |
| `content` | 文字（至少 1 字，最多 2000 字） | 是 |
| `externalDisplayName` | 文字（最多 80 字） |  |

### BibleVerseNote

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `verseId` | 文字 | 是 |
| `bookId` | 文字 | 是 |
| `chapter` | 整数（大于 0） | 是 |
| `verse` | 整数（大于 0） | 是 |
| `content` | 文字 | 是 |
| `authorType` | [BibleVerseNoteAuthorType](#bibleversenoteauthortype) | 是 |
| `authorDisplayName` | 文字 | 是 |
| `isMine` | 是或否，默认 `false` |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### BibleVerseNoteUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `content` | 文字（至少 1 字，最多 2000 字） | 是 |
| `externalDisplayName` | 文字（最多 80 字） |  |

### DeletedResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `deleted` | 是或否 | 是 |

### ReadingPlanStatus

`draft`、`published`、`paused`、`archived`

### ReadingPlanVisibility

`public`、`members`

### ReadingPlanListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ReadingPlan](#readingplan) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### ReadingPlanDayListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ReadingPlanDay](#readingplanday) | 是 |

### ReadingPlanAssignment

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `planId` | 文字 | 是 |
| `planTitle` | 文字 | 是 |
| `planDurationDays` | 整数（大于 0） | 是 |
| `attemptNumber` | 整数（大于 0） | 是 |
| `userType` | [ReadingPlanUserType](#readingplanusertype) | 是 |
| `userId` | 文字 | 是 |
| `sourceType` | [ReadingPlanAssignmentSourceType](#readingplanassignmentsourcetype)，默认 `"self"` |  |
| `status` | [ReadingPlanAssignmentStatus](#readingplanassignmentstatus)，默认 `"not_started"` |  |
| `startedAt` | 文字，默认 `null` 或 空 |  |
| `completedAt` | 文字，默认 `null` 或 空 |  |
| `endedAt` | 文字，默认 `null` 或 空 |  |
| `progress` | 列表：[ReadingPlanDayProgress](#readingplandayprogress) |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### ReadingPlanAssignmentScope

`active`、`history`、`all`

### ReadingPlanAssignmentListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ReadingPlanAssignment](#readingplanassignment) | 是 |
| `nextCursor` | 文字，默认 `null` 或 空 |  |

### ReadingPlanAssignmentDetail

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `assignment` | [ReadingPlanAssignment](#readingplanassignment) | 是 |
| `days` | 列表：[ReadingPlanDay](#readingplanday) | 是 |
| `canRestart` | 是或否 | 是 |

### ReadingPlanAssignmentStatusUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | `active`、`paused`、`abandoned` | 是 |

### ReadingPlanDayProgressUpdateRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | [ReadingPlanDayProgressStatus](#readingplandayprogressstatus) | 是 |
| `note` | 文字（最多 2000 字） |  |

### ReadingPlanDayProgress

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `assignmentId` | 文字 | 是 |
| `dayId` | 文字 | 是 |
| `status` | [ReadingPlanDayProgressStatus](#readingplandayprogressstatus)，默认 `"available"` |  |
| `note` | 文字 |  |
| `completedAt` | 文字，默认 `null` 或 空 |  |
| `updatedAt` | 文字 | 是 |

### MemberAiStudyRequest

{ `task`: `"bible_study_help"`；`locale`: [AiLocale](#ailocale)；`input`: { `title`: 文字（最多 200 字）；`body`: 文字（最多 12000 字）；`reference`: 文字（至少 1 字，最多 200 字）；`question`: 文字（至少 1 字，最多 1000 字）；`audience`: 文字（最多 200 字）；`context`: 列表：[AiContextItem](#aicontextitem) }；`resource`: { `resourceType`: `"bible_passage"`；`resourceId`: 文字（至少 1 字，最多 120 字） } } 或 { `task`: `"sermon_qa"`；`locale`: [AiLocale](#ailocale)；`input`: { `title`: 文字（最多 200 字）；`body`: 文字（最多 12000 字）；`reference`: 文字（最多 200 字）；`question`: 文字（至少 1 字，最多 1000 字）；`audience`: 文字（最多 200 字）；`context`: 列表：[AiContextItem](#aicontextitem) }；`resource`: { `resourceType`: `"sermon"`；`resourceId`: 文字（至少 1 字，最多 120 字） } }

### AiDraftResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `task` | [AiTask](#aitask) | 是 |
| `markdown` | 文字（至少 1 字） | 是 |
| `provider` | [AiProvider](#aiprovider) | 是 |
| `model` | 文字（至少 1 字） | 是 |
| `safetyNotice` | 文字（至少 1 字） | 是 |
| `usage` | [AiUsage](#aiusage) | 是 |
| `latencyMs` | 整数（不小于 0） | 是 |

### BibleKnowledgeEntity

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `type` | [BibleKnowledgeEntityType](#bibleknowledgeentitytype) | 是 |
| `locale` | 文字，默认 `"en"` |  |
| `translationId` | [BibleTranslationId](#bibletranslationid)，默认 `"web"` |  |
| `name` | 文字 | 是 |
| `category` | 文字 | 是 |
| `summary` | 文字 | 是 |
| `description` | 文字 | 是 |
| `sections` | 列表：[BibleKnowledgeSection](#bibleknowledgesection) | 是 |
| `aliases` | 列表：文字 | 是 |
| `verseAliases` | 对象 |  |
| `status` | [BibleKnowledgeStatus](#bibleknowledgestatus)，默认 `"draft"` |  |

### BibleVerseNoteAuthorType

`member`、`external`

### ReadingPlan

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `title` | 文字 | 是 |
| `description` | 文字 |  |
| `status` | [ReadingPlanStatus](#readingplanstatus)，默认 `"draft"` |  |
| `visibility` | [ReadingPlanVisibility](#readingplanvisibility)，默认 `"public"` |  |
| `locale` | 文字，默认 `"zh-Hans"` |  |
| `durationDays` | 整数（大于 0），默认 `1` |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### ReadingPlanDay

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字 | 是 |
| `planId` | 文字 | 是 |
| `dayNumber` | 整数（大于 0） | 是 |
| `title` | 文字 |  |
| `description` | 文字 |  |
| `references` | 列表：[ScriptureReference](#scripturereference) |  |
| `createdAt` | 文字 | 是 |
| `updatedAt` | 文字 | 是 |

### ReadingPlanUserType

`member`、`external`

### ReadingPlanAssignmentSourceType

`self`、`admin`

### ReadingPlanAssignmentStatus

`not_started`、`active`、`completed`、`paused`、`abandoned`

### ReadingPlanDayProgressStatus

`available`、`completed`、`missed`

### AiLocale

`en`、`es`、`zh-Hans`、`zh-Hant`

### AiContextItem

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `label` | 文字（至少 1 字，最多 80 字） | 是 |
| `value` | 文字（至少 1 字，最多 3000 字） | 是 |

### AiTask

`sermon_summary`、`life_post_draft`、`notification_draft`、`bible_study_help`、`sermon_qa`

### AiProvider

`disabled`、`openai`、`gemini`、`openai_compatible`

### AiUsage

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `inputTokens` | 整数（不小于 0） 或 空 |  |
| `outputTokens` | 整数（不小于 0） 或 空 |  |
| `totalTokens` | 整数（不小于 0） 或 空 |  |

### BibleKnowledgeSection

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `type` | 文字 | 是 |
| `title` | 文字 | 是 |
| `body` | 文字 | 是 |

### ScriptureReference

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `bookId` | 文字（至少 1 字，最多 40 字） | 是 |
| `chapter` | 整数（大于 0，不大于 200） | 是 |
| `startVerse` | 整数（大于 0，不大于 200） | 是 |
| `endVerse` | 整数（大于 0，不大于 200） | 是 |
| `referenceLabel` | 文字（最多 120 字） |  |
