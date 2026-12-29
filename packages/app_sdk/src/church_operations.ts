import * as c from "@mbc/api-contracts";

import { operations } from "./operation.js";

const post = c.publicLifePostSchema;
const posts = c.publicLifePostListResponseSchema;

export const churchOperations = [
  ...operations("教会生活与活动", [
    ["GET /v1/life/posts", "public", "读取公开的生活内容和活动", {
      query: c.lifePostListQuerySchema,
      response: posts,
      localized: true
    }],
    ["GET /v1/life/posts/:postId", "public", "读取一篇公开内容", { response: post, localized: true }],
    ["GET /v1/life/bulletin/latest", "public", "读取最新的公开周报", {
      query: c.lifeLatestBulletinQuerySchema,
      response: post.nullable(),
      localized: true,
      notes: "没有时 `data` 是 null。"
    }],
    ["GET /v1/member/life/posts", "member", "读取会友能看的内容，带已读和自己的报名", {
      query: c.lifePostListQuerySchema,
      response: posts,
      localized: true
    }],
    ["GET /v1/member/life/posts/:postId", "member", "读取一篇会友内容", { response: post, localized: true }],
    ["GET /v1/member/life/bulletin/latest", "member", "读取会友能看的最新周报", {
      query: c.lifeLatestBulletinQuerySchema,
      response: post.nullable(),
      localized: true
    }],
    ["POST /v1/member/life/posts/:postId/read", "member", "标为已读", { response: post, localized: true }],
    ["GET /v1/me/event-registrations", "member", "读取自己报名过的活动", {
      query: c.memberEventRegistrationListQuerySchema,
      response: c.memberEventRegistrationListResponseSchema,
      localized: true
    }],
    ["POST /v1/member/life/posts/:postId/register", "member", "报名活动", {
      body: c.eventRegistrationRequestSchema,
      response: post,
      localized: true,
      notes: "回答是报名后的活动，直接拿来替换页面上的。名额、截止时间都由后端决定。"
    }],
    ["PATCH /v1/member/life/posts/:postId/registration", "member", "修改报名人数或备注", {
      body: c.eventRegistrationMemberUpdateRequestSchema,
      response: post,
      localized: true
    }],
    ["POST /v1/member/life/posts/:postId/registration/cancel", "member", "取消报名", {
      response: post,
      localized: true,
      notes: "已经取消过也算成功。"
    }],
    ["POST /v1/member/life/posts/:postId/registration/check-in", "member", "为自己签到", {
      response: post,
      localized: true
    }],
    ["POST /v1/member/life/check-in-code", "member", "扫现场二维码签到", {
      body: c.eventCheckInCodeCheckInRequestSchema,
      response: c.eventCheckInCodeCheckInResponseSchema,
      localized: true
    }]
  ]),
  ...operations("小组、课程与服事", [
    ["GET /v1/groups", "optional_member", "读取小组", {
      query: c.ministryGroupListQuerySchema,
      response: c.ministryGroupListResponseSchema
    }],
    ["GET /v1/groups/:groupId", "optional_member", "读取一个小组", { response: c.ministryGroupSchema }],
    ["GET /v1/me/groups", "member", "读取自己的小组", { response: c.myMinistryGroupListResponseSchema }],
    ["GET /v1/member/groups/:groupId/materials", "member", "读取小组资料", {
      query: c.groupMaterialAssignmentListQuerySchema,
      response: c.groupMaterialAssignmentListResponseSchema
    }],
    ["POST /v1/groups/:groupId/applications", "member", "申请加入小组", {
      body: c.groupApplicationRequestSchema,
      response: c.groupApplicationSchema
    }],
    ["PATCH /v1/groups/:groupId/applications/:applicationId", "member", "撤回加入申请", {
      body: c.groupApplicationWithdrawalRequestSchema,
      response: c.groupApplicationSchema
    }],
    ["GET /v1/courses", "optional_member", "读取课程", {
      query: c.courseListQuerySchema,
      response: c.courseListResponseSchema
    }],
    ["GET /v1/courses/:courseId", "optional_member", "读取一门课程和课次", { response: c.courseSchema }],
    ["GET /v1/me/courses", "member", "读取自己的课程", { response: c.myCourseListResponseSchema }],
    ["POST /v1/courses/:courseId/enrollments", "member", "报名课程", {
      body: c.courseEnrollmentRequestSchema,
      response: c.courseEnrollmentSchema
    }],
    ["GET /v1/me/serving-assignments", "member", "读取自己的服事安排", {
      query: c.memberServingAssignmentListQuerySchema,
      response: c.servingAssignmentListResponseSchema
    }],
    ["POST /v1/serving-assignments/:assignmentId/confirm", "member", "确认服事", {
      body: c.servingAssignmentActionRequestSchema,
      response: c.servingAssignmentSchema
    }],
    ["POST /v1/serving-assignments/:assignmentId/leave-request", "member", "请假", {
      body: c.servingAssignmentActionRequestSchema,
      response: c.servingAssignmentSchema
    }],
    ["POST /v1/serving-assignments/:assignmentId/check-in", "member", "服事签到", {
      body: c.servingCheckInUpsertRequestSchema,
      response: c.servingCheckInRecordSchema
    }],
    ["GET /v1/me/serving-check-ins", "member", "读取自己的服事签到", {
      query: c.memberServingRecordListQuerySchema,
      response: c.servingCheckInListResponseSchema
    }],
    ["GET /v1/me/serving-availability", "member", "读取自己登记的可服事时间", {
      query: c.memberServingRecordListQuerySchema,
      response: c.servingAvailabilityListResponseSchema
    }],
    ["POST /v1/me/serving-availability", "member", "登记可服事时间", {
      body: c.servingAvailabilityUpsertRequestSchema,
      response: c.servingAvailabilityRecordSchema
    }]
  ]),
  ...operations("代祷、关怀与新朋友", [
    ["GET /v1/prayer-requests", "public", "读取公开代祷", {
      query: c.prayerRequestListQuerySchema,
      response: c.prayerRequestListResponseSchema
    }],
    ["POST /v1/prayer-requests", "optional_member", "提交代祷", {
      body: c.prayerRequestCreateRequestSchema,
      response: c.prayerRequestSchema,
      guestIdentity: true
    }],
    ["GET /v1/member/prayer-requests", "member", "读取自己的代祷", {
      query: c.memberPrayerRequestListQuerySchema,
      response: c.prayerRequestListResponseSchema
    }],
    ["GET /v1/member/prayer-requests/shared", "member", "读取会友和自己小组的代祷", {
      query: c.memberSharedPrayerRequestListQuerySchema,
      response: c.prayerRequestListResponseSchema
    }],
    ["GET /v1/me/care-requests", "member", "读取自己的关怀请求", {
      query: c.memberCareRequestListQuerySchema,
      response: c.careRequestSummaryListResponseSchema
    }],
    ["GET /v1/me/care-requests/:careRequestId", "member", "读取一个关怀请求", {
      response: c.careRequestSummarySchema
    }],
    ["POST /v1/me/care-requests", "member", "请求关怀", {
      body: c.careRequestCreateRequestSchema,
      response: c.careRequestSummarySchema
    }],
    ["POST /v1/newcomers", "public", "新朋友留下联系方式", {
      body: c.newcomerCreateRequestSchema.innerType(),
      response: c.newcomerSubmissionSchema,
      guestIdentity: true,
      notes: "邮箱、电话和 `x-external-user-id` 至少要有一个。"
    }]
  ])
];
