# 小组、课程与服事

由 `bun run generate` 生成，不要手改。

| 请求 | 用途 | 登录 |
| --- | --- | --- |
| [`GET /v1/groups`](#getgroups) | 读取小组 | 访客和会友都可以 |
| [`GET /v1/groups/:groupId`](#getgroupsbygroupid) | 读取一个小组 | 访客和会友都可以 |
| [`GET /v1/me/groups`](#getmegroups) | 读取自己的小组 | 必须登录 |
| [`GET /v1/member/groups/:groupId/materials`](#getmembergroupsbygroupidmaterials) | 读取小组资料 | 必须登录 |
| [`POST /v1/groups/:groupId/applications`](#postgroupsbygroupidapplications) | 申请加入小组 | 必须登录 |
| [`PATCH /v1/groups/:groupId/applications/:applicationId`](#patchgroupsbygroupidapplicationsbyapplicationid) | 撤回加入申请 | 必须登录 |
| [`GET /v1/courses`](#getcourses) | 读取课程 | 访客和会友都可以 |
| [`GET /v1/courses/:courseId`](#getcoursesbycourseid) | 读取一门课程和课次 | 访客和会友都可以 |
| [`GET /v1/me/courses`](#getmecourses) | 读取自己的课程 | 必须登录 |
| [`POST /v1/courses/:courseId/enrollments`](#postcoursesbycourseidenrollments) | 报名课程 | 必须登录 |
| [`GET /v1/me/serving-assignments`](#getmeservingassignments) | 读取自己的服事安排 | 必须登录 |
| [`POST /v1/serving-assignments/:assignmentId/confirm`](#postservingassignmentsbyassignmentidconfirm) | 确认服事 | 必须登录 |
| [`POST /v1/serving-assignments/:assignmentId/leave-request`](#postservingassignmentsbyassignmentidleaverequest) | 请假 | 必须登录 |
| [`POST /v1/serving-assignments/:assignmentId/check-in`](#postservingassignmentsbyassignmentidcheckin) | 服事签到 | 必须登录 |
| [`GET /v1/me/serving-check-ins`](#getmeservingcheckins) | 读取自己的服事签到 | 必须登录 |
| [`GET /v1/me/serving-availability`](#getmeservingavailability) | 读取自己登记的可服事时间 | 必须登录 |
| [`POST /v1/me/serving-availability`](#postmeservingavailability) | 登记可服事时间 | 必须登录 |

## getGroups

`GET /v1/groups` · 访客和会友都可以

读取小组。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `50` |  |
| `status` | [MinistryGroupStatus](#ministrygroupstatus) |  |
| `visibility` | `public`、`members`、`group`、`private` |  |
| `query` | 文字（至少 1 字，最多 120 字） |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[MinistryGroupListResponse](#ministrygrouplistresponse)

## getGroupsByGroupId

`GET /v1/groups/:groupId` · 访客和会友都可以

读取一个小组。

`data`：

[MinistryGroup](#ministrygroup)

## getMeGroups

`GET /v1/me/groups` · 必须登录

读取自己的小组。

`data`：

[MyMinistryGroupListResponse](#myministrygrouplistresponse)

## getMemberGroupsByGroupIdMaterials

`GET /v1/member/groups/:groupId/materials` · 必须登录

读取小组资料。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `status` | [GroupTaskStatus](#grouptaskstatus) |  |
| `materialType` | [GroupMaterialType](#groupmaterialtype) |  |
| `limit` | 整数（大于 0，不大于 500），默认 `100` |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |

`data`：

[GroupMaterialAssignmentListResponse](#groupmaterialassignmentlistresponse)

## postGroupsByGroupIdApplications

`POST /v1/groups/:groupId/applications` · 必须登录

申请加入小组。

发送：

[GroupApplicationRequest](#groupapplicationrequest)

`data`：

[GroupApplication](#groupapplication)

## patchGroupsByGroupIdApplicationsByApplicationId

`PATCH /v1/groups/:groupId/applications/:applicationId` · 必须登录

撤回加入申请。

发送：

[GroupApplicationWithdrawalRequest](#groupapplicationwithdrawalrequest)

`data`：

[GroupApplication](#groupapplication)

## getCourses

`GET /v1/courses` · 访客和会友都可以

读取课程。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `50` |  |
| `status` | [CourseStatus](#coursestatus) |  |
| `visibility` | `public`、`members`、`group`、`private` |  |
| `query` | 文字（至少 1 字，最多 120 字） |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[CourseListResponse](#courselistresponse)

## getCoursesByCourseId

`GET /v1/courses/:courseId` · 访客和会友都可以

读取一门课程和课次。

`data`：

[Course](#course)

## getMeCourses

`GET /v1/me/courses` · 必须登录

读取自己的课程。

`data`：

[MyCourseListResponse](#mycourselistresponse)

## postCoursesByCourseIdEnrollments

`POST /v1/courses/:courseId/enrollments` · 必须登录

报名课程。

发送：

[CourseEnrollmentRequest](#courseenrollmentrequest)

`data`：

[CourseEnrollment](#courseenrollment)

## getMeServingAssignments

`GET /v1/me/serving-assignments` · 必须登录

读取自己的服事安排。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `100` |  |
| `cursor` | [ListCursor](#listcursor) |  |

`data`：

[ServingAssignmentListResponse](#servingassignmentlistresponse)

## postServingAssignmentsByAssignmentIdConfirm

`POST /v1/serving-assignments/:assignmentId/confirm` · 必须登录

确认服事。

发送：

[ServingAssignmentActionRequest](#servingassignmentactionrequest)

`data`：

[ServingAssignment](#servingassignment)

## postServingAssignmentsByAssignmentIdLeaveRequest

`POST /v1/serving-assignments/:assignmentId/leave-request` · 必须登录

请假。

发送：

[ServingAssignmentActionRequest](#servingassignmentactionrequest)

`data`：

[ServingAssignment](#servingassignment)

## postServingAssignmentsByAssignmentIdCheckIn

`POST /v1/serving-assignments/:assignmentId/check-in` · 必须登录

服事签到。

发送：

[ServingCheckInUpsertRequest](#servingcheckinupsertrequest)

`data`：

[ServingCheckInRecord](#servingcheckinrecord)

## getMeServingCheckIns

`GET /v1/me/serving-check-ins` · 必须登录

读取自己的服事签到。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `100` |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |

`data`：

[ServingCheckInListResponse](#servingcheckinlistresponse)

## getMeServingAvailability

`GET /v1/me/serving-availability` · 必须登录

读取自己登记的可服事时间。

查询参数：

| 名称 | 类型 | 必填 |
| --- | --- | --- |
| `limit` | 整数（大于 0，不大于 100），默认 `100` |  |
| `cursor` | [UuidListCursor](#uuidlistcursor) |  |

`data`：

[ServingAvailabilityListResponse](#servingavailabilitylistresponse)

## postMeServingAvailability

`POST /v1/me/serving-availability` · 必须登录

登记可服事时间。

发送：

[ServingAvailabilityUpsertRequest](#servingavailabilityupsertrequest)

`data`：

[ServingAvailabilityRecord](#servingavailabilityrecord)

## 数据结构

### MinistryGroupStatus

`draft`、`active`、`paused`、`archived`

### ListCursor

文字

### MinistryGroupListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[MinistryGroup](#ministrygroup) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### MinistryGroup

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `name` | 文字（至少 1 字） | 是 |
| `description` | 文字 | 是 |
| `meetingTime` | 文字 | 是 |
| `location` | 文字 | 是 |
| `leaderName` | 文字 | 是 |
| `visibility` | `public`、`members`、`group`、`private` | 是 |
| `status` | [MinistryGroupStatus](#ministrygroupstatus) | 是 |
| `capacity` | 整数（大于 0） 或 空 | 是 |
| `memberCount` | 整数（不小于 0） | 是 |
| `myApplicationId` | 文字（至少 1 字） 或 空 | 是 |
| `myApplicationStatus` | [GroupApplicationStatus](#groupapplicationstatus) 或 空 | 是 |
| `myMembershipStatus` | [GroupMembershipStatus](#groupmembershipstatus) 或 空 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### MyMinistryGroupListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[MinistryGroup](#ministrygroup) | 是 |

### GroupTaskStatus

`assigned`、`in_progress`、`completed`、`needs_follow_up`

### GroupMaterialType

`reading_plan`、`sermon_discussion_guide`、`course`、`manual`

### UuidListCursor

文字

### GroupMaterialAssignmentListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[GroupMaterialAssignment](#groupmaterialassignment) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### GroupApplicationRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `note` | 文字（最多 500 字） |  |

### GroupApplication

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `groupId` | 文字（至少 1 字） | 是 |
| `userId` | 文字（至少 1 字） | 是 |
| `memberDisplayName` | 文字（至少 1 字） | 是 |
| `memberEmail` | 文字（邮箱） | 是 |
| `status` | [GroupApplicationStatus](#groupapplicationstatus) | 是 |
| `note` | 文字 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### GroupApplicationWithdrawalRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | `"withdrawn"` | 是 |

### CourseStatus

`draft`、`open`、`closed`、`in_progress`、`completed`、`archived`

### CourseListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[Course](#course) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### Course

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `title` | 文字（至少 1 字） | 是 |
| `description` | 文字 | 是 |
| `teacherName` | 文字 | 是 |
| `location` | 文字 | 是 |
| `scheduleText` | 文字 | 是 |
| `visibility` | `public`、`members`、`group`、`private` | 是 |
| `status` | [CourseStatus](#coursestatus) | 是 |
| `capacity` | 整数（大于 0） 或 空 | 是 |
| `enrolledCount` | 整数（不小于 0） | 是 |
| `lessonCount` | 整数（不小于 0） | 是 |
| `myEnrollmentStatus` | [CourseEnrollmentStatus](#courseenrollmentstatus) 或 空 | 是 |
| `myCompletedLessonCount` | 整数（不小于 0） | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |
| `lessons` | 列表：[CourseLesson](#courselesson) | 是 |

### MyCourseListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[Course](#course) | 是 |

### CourseEnrollmentRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `note` | 文字（最多 500 字） |  |

### CourseEnrollment

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `courseId` | 文字（至少 1 字） | 是 |
| `userId` | 文字（至少 1 字） | 是 |
| `memberDisplayName` | 文字（至少 1 字） | 是 |
| `memberEmail` | 文字（邮箱） | 是 |
| `status` | [CourseEnrollmentStatus](#courseenrollmentstatus) | 是 |
| `note` | 文字 | 是 |
| `completedLessonCount` | 整数（不小于 0） | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### ServingAssignmentListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ServingAssignment](#servingassignment) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### ServingAssignmentActionRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `note` | 文字（最多 500 字） |  |

### ServingAssignment

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `teamId` | 文字（至少 1 字） | 是 |
| `teamName` | 文字（至少 1 字） | 是 |
| `roleId` | 文字（至少 1 字） | 是 |
| `roleName` | 文字（至少 1 字） | 是 |
| `userId` | 文字（至少 1 字） | 是 |
| `memberDisplayName` | 文字（至少 1 字） | 是 |
| `memberEmail` | 文字（邮箱） | 是 |
| `title` | 文字（至少 1 字） | 是 |
| `startsAt` | 文字（时间） | 是 |
| `endsAt` | 文字（时间） 或 空 | 是 |
| `location` | 文字 | 是 |
| `status` | [ServingAssignmentStatus](#servingassignmentstatus) | 是 |
| `note` | 文字 | 是 |
| `responseNote` | 文字 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### ServingCheckInUpsertRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `status` | [ServingCheckInStatus](#servingcheckinstatus)，默认 `"checked_in"` |  |
| `checkedInAt` | 文字（时间） 或 空 |  |
| `note` | 文字（最多 500 字） |  |

### ServingCheckInRecord

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `assignmentId` | 文字（至少 1 字） | 是 |
| `userId` | 文字（至少 1 字） | 是 |
| `status` | [ServingCheckInStatus](#servingcheckinstatus) | 是 |
| `checkedInAt` | 文字（时间） 或 空 | 是 |
| `note` | 文字 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### ServingCheckInListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ServingCheckInRecord](#servingcheckinrecord) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### ServingAvailabilityListResponse

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `items` | 列表：[ServingAvailabilityRecord](#servingavailabilityrecord) | 是 |
| `nextCursor` | 文字 或 空 | 是 |

### ServingAvailabilityUpsertRequest

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `clientRequestId` | 文字（UUID） | 是 |
| `startsAt` | 文字（时间） | 是 |
| `endsAt` | 文字（时间） | 是 |
| `status` | [ServingAvailabilityStatus](#servingavailabilitystatus) | 是 |
| `note` | 文字（最多 500 字） |  |

### ServingAvailabilityRecord

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `userId` | 文字（至少 1 字） | 是 |
| `startsAt` | 文字（时间） | 是 |
| `endsAt` | 文字（时间） | 是 |
| `status` | [ServingAvailabilityStatus](#servingavailabilitystatus) | 是 |
| `note` | 文字 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### GroupApplicationStatus

`submitted`、`approved`、`declined`、`withdrawn`

### GroupMembershipStatus

`active`、`inactive`、`leader`

### GroupMaterialAssignment

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `groupId` | 文字（至少 1 字） | 是 |
| `materialType` | [GroupMaterialType](#groupmaterialtype) | 是 |
| `materialId` | 文字（至少 1 字） | 是 |
| `title` | 文字（至少 1 字） | 是 |
| `status` | [GroupTaskStatus](#grouptaskstatus) | 是 |
| `dueAt` | 文字（时间） 或 空 | 是 |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### CourseEnrollmentStatus

`submitted`、`enrolled`、`waitlisted`、`cancelled`、`completed`

### CourseLesson

| 字段 | 类型 | 必有 |
| --- | --- | --- |
| `id` | 文字（至少 1 字） | 是 |
| `courseId` | 文字（至少 1 字） | 是 |
| `title` | 文字（至少 1 字） | 是 |
| `description` | 文字 | 是 |
| `startsAt` | 文字（时间） 或 空 | 是 |
| `status` | [CourseLessonStatus](#courselessonstatus) | 是 |
| `position` | [PositionValue](#positionvalue) |  |
| `createdAt` | 文字（时间） | 是 |
| `updatedAt` | 文字（时间） | 是 |

### ServingAssignmentStatus

`scheduled`、`confirmed`、`declined`、`swap_requested`、`covered`、`cancelled`

### ServingCheckInStatus

`pending`、`checked_in`、`missed`

### ServingAvailabilityStatus

`available`、`unavailable`、`preferred`

### CourseLessonStatus

`scheduled`、`published`、`completed`

### PositionValue

整数（不小于 0），默认 `0`
