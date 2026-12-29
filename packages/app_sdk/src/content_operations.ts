import * as c from "@mbc/api-contracts";
import { z } from "zod";

import { operations } from "./operation.js";

const mediaQuery = z.object({
  size: z.enum(["full", "preview"]).default("full")
});

export const contentOperations = [
  ...operations("讲道", [
    ["GET /v1/sermons", "public", "读取讲道，可搜索和筛选", {
      query: c.sermonListQuerySchema,
      response: c.publicSermonListResponseSchema,
      localized: true
    }],
    ["GET /v1/sermons/facets", "public", "读取可筛选的讲员、系列和主题", {
      response: c.sermonDiscoveryFacetsSchema
    }],
    ["GET /v1/sermons/recommendations", "public", "读取和某段经文有关的讲道", {
      query: c.sermonRecommendationQuerySchema,
      response: z.object({ items: z.array(c.publicSermonSchema) }),
      localized: true
    }],
    ["GET /v1/sermons/:sermonId", "public", "读取一篇讲道", {
      response: c.publicSermonSchema,
      localized: true
    }],
    ["GET /v1/sermons/:sermonId/audio", "public", "播放或下载讲道音频", {
      response: null,
      file: "audio/*",
      notes: "支持 `range`，分段时返回 206。"
    }],
    ["GET /v1/sermons/:sermonId/progress", "optional_member", "读取听到哪里", {
      response: c.sermonProgressSchema.nullable(),
      guestIdentity: true
    }],
    ["POST /v1/sermons/:sermonId/progress", "optional_member", "保存听到哪里", {
      body: c.sermonProgressUpdateRequestSchema,
      response: c.sermonProgressSchema,
      guestIdentity: true
    }],
    ["GET /v1/sermons/:sermonId/discussion-guide", "public", "读取讲道讨论问题", {
      response: c.publicSermonDiscussionGuideSchema,
      localized: true
    }],
    ["POST /v1/sermon-discussion-guides/:guideId/responses", "optional_member", "提交讨论回应", {
      body: c.sermonDiscussionResponseCreateRequestSchema,
      response: c.sermonDiscussionResponseSchema,
      guestIdentity: true
    }]
  ]),
  ...operations("圣经与读经计划", [
    ["GET /v1/bible-knowledge", "public", "读取人物、地点等查经资料", {
      query: c.bibleKnowledgeListQuerySchema,
      response: c.bibleKnowledgeListResponseSchema,
      notes: "圣经经文在 App 里，不从后端读取。"
    }],
    ["GET /v1/bible/verse-notes", "optional_member", "读取经文心得", {
      query: c.bibleVerseNoteListQuerySchema,
      response: c.bibleVerseNoteListResponseSchema,
      guestIdentity: true
    }],
    ["POST /v1/bible/verse-notes", "optional_member", "写经文心得", {
      body: c.bibleVerseNoteCreateRequestSchema,
      response: c.bibleVerseNoteSchema,
      guestIdentity: true
    }],
    ["PATCH /v1/bible/verse-notes/:noteId", "optional_member", "修改自己的心得", {
      body: c.bibleVerseNoteUpdateRequestSchema,
      response: c.bibleVerseNoteSchema,
      guestIdentity: true
    }],
    ["DELETE /v1/bible/verse-notes/:noteId", "optional_member", "删除自己的心得", {
      response: c.deletedResponseSchema,
      guestIdentity: true
    }],
    ["GET /v1/reading-plans", "optional_member", "读取读经计划", {
      query: c.readingPlanListQuerySchema,
      response: c.readingPlanListResponseSchema,
      guestIdentity: true
    }],
    ["GET /v1/reading-plans/:planId/days", "optional_member", "读取计划每天读什么", {
      response: c.readingPlanDayListResponseSchema,
      guestIdentity: true
    }],
    ["POST /v1/reading-plans/:planId/assignments", "optional_member", "加入读经计划", {
      response: c.readingPlanAssignmentSchema,
      guestIdentity: true
    }],
    ["GET /v1/me/reading-plans", "optional_member", "读取自己的计划", {
      query: c.readingPlanMyAssignmentListQuerySchema,
      response: c.readingPlanAssignmentListResponseSchema,
      guestIdentity: true
    }],
    ["GET /v1/me/reading-plans/:assignmentId", "optional_member", "读取自己一个计划的进度", {
      response: c.readingPlanAssignmentDetailSchema,
      guestIdentity: true
    }],
    ["PATCH /v1/reading-plans/assignments/:assignmentId/status", "optional_member", "暂停、继续或结束计划", {
      body: c.readingPlanAssignmentStatusUpdateRequestSchema,
      response: c.readingPlanAssignmentSchema,
      guestIdentity: true
    }],
    ["PATCH /v1/reading-plans/assignments/:assignmentId/days/:dayId", "optional_member", "打卡某一天", {
      body: c.readingPlanDayProgressUpdateRequestSchema,
      response: c.readingPlanDayProgressSchema,
      guestIdentity: true
    }],
    ["POST /v1/member/ai/study", "member", "AI 查经辅助", {
      body: c.memberAiStudyRequestSchema,
      response: c.aiDraftResponseSchema,
      notes: "只供学习参考，页面要显示提醒。教会可能没有开通。"
    }]
  ]),
  ...operations("教会信息与图片", [
    ["GET /v1/settings/public", "public", "读取公开设置：教会名称、联系方式、功能开关", {
      query: c.appSettingListQuerySchema,
      response: c.appSettingListResponseSchema
    }],
    ["GET /v1/public/worship", "public", "读取每周主日崇拜：下一次、直播和回放", {
      response: c.publicWorshipResponseSchema
    }],
    ["GET /v1/public/landing", "public", "读取官网首页内容", {
      query: c.publicLandingQuerySchema,
      response: c.publicLandingResponseSchema
    }],
    ["GET /v1/public/events", "public", "读取官网近期活动", {
      query: c.publicLandingQuerySchema,
      response: c.publicEventListResponseSchema
    }],
    ["GET /v1/public/events/:eventId", "public", "读取官网一个活动和活动回顾", {
      query: c.publicLandingQuerySchema,
      response: c.publicEventSchema
    }],
    ["GET /v1/public/event-recaps", "public", "读取往期活动回顾", {
      query: c.publicLandingQuerySchema.merge(c.publicEventRecapListQuerySchema),
      response: c.publicEventRecapListResponseSchema
    }],
    ["GET /v1/media/:mediaId/content", "public", "读取公开图片", {
      query: mediaQuery,
      response: null,
      file: "image/*",
      notes: "内容里已经带完整网址，直接使用即可。"
    }],
    ["GET /v1/health", "public", "检查后端是否正常", { response: c.healthResponseSchema }]
  ]),
  ...operations("网站奉献", [
    ["GET /v1/public/giving", "public", "读取奉献用途和是否开放", { response: c.publicGivingSchema }],
    ["POST /v1/public/giving/checkout-sessions", "public", "开始一笔奉献，前往 Stripe 付款", {
      body: c.givingCheckoutSessionRequestSchema,
      response: c.givingCheckoutSessionResponseSchema,
      notes: "只给网站使用，App 里不提供付款入口。"
    }],
    ["GET /v1/public/giving/receipt", "public", "读取付款结果和捐献单", {
      query: c.givingReceiptQuerySchema,
      response: c.givingReceiptResponseSchema
    }]
  ])
];
