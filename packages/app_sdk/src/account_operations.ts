import * as c from "@mbc/api-contracts";
import { z } from "zod";

import { operations } from "./operation.js";

const accepted = z.object({ accepted: z.boolean() });
const profile = z.object({ member: c.memberProfileSchema });

export const accountOperations = [
  ...operations("登录与账号", [
    ["GET /v1/member/auth/registration-settings", "public", "读取注册规则：是否开放、是否验证邮箱、是否要审核", {
      response: c.memberRegistrationSettingsSchema
    }],
    ["POST /v1/member/auth/register", "public", "注册新账号", {
      body: c.memberAuthRegisterRequestSchema,
      response: c.memberAuthRegisterResponseSchema,
      notes: "看 `status`：`signed_in` 已登录；`pending_email_verification` 要输入邮件里的验证码；`pending_approval` 等教会审核。"
    }],
    ["POST /v1/member/auth/verify-code", "public", "提交注册验证码", {
      body: c.memberAuthVerifyCodeRequestSchema,
      response: c.memberAuthVerifyCodeResponseSchema,
      notes: "同一个验证码最多错 5 次，之后要重新注册拿新的。"
    }],
    ["POST /v1/member/auth/login", "public", "用邮箱和密码登录", {
      body: c.memberAuthLoginRequestSchema,
      response: c.memberAuthLoginResponseSchema,
      notes: "密码正确但还在等审核时返回 `403 member_pending_approval`；密码错误返回 `401 member_credentials_invalid`。"
    }],
    ["POST /v1/member/auth/firebase", "public", "用 Google 或 Apple 登录", {
      body: c.memberFirebaseAuthRequestSchema,
      response: c.memberFirebaseAuthResponseSchema,
      notes: "`idToken` 是 Firebase 刚签发的短期凭证。"
    }],
    ["GET /v1/member/auth/me", "member", "读取当前会友，也用来确认登录还有效", {
      response: c.memberAuthMeResponseSchema
    }],
    ["POST /v1/member/auth/logout", "member", "退出登录，让当前凭证失效", { response: accepted }],
    ["POST /v1/member/auth/password-reset/request", "public", "请求重设密码的验证码", {
      body: c.memberPasswordResetRequestSchema,
      response: c.memberPasswordResetRequestResponseSchema,
      notes: "邮箱不存在时回答也一样，不会透露谁有账号。"
    }],
    ["POST /v1/member/auth/password-reset/confirm", "public", "用验证码设置新密码", {
      body: c.memberPasswordResetConfirmRequestSchema,
      response: c.memberPasswordResetConfirmResponseSchema,
      notes: "成功后所有设备都要重新登录。"
    }],
    ["PATCH /v1/member/profile", "member", "修改自己的资料", {
      body: c.memberSelfUpdateRequestSchema,
      response: profile,
      notes: "只发改过的字段。"
    }],
    ["DELETE /v1/member/account", "member", "注销自己的账号", {
      response: c.memberAccountDeletionResponseSchema,
      notes: "不能撤销。没收到答复时再请求一次，返回 401 就是已经注销。"
    }],
    ["POST /v1/public/account-deletion/request", "public", "在网站上请求注销账号的验证码", {
      body: c.memberAccountDeletionRequestSchema,
      response: c.memberPasswordResetRequestResponseSchema
    }],
    ["POST /v1/public/account-deletion/confirm", "public", "在网站上用验证码确认注销", {
      body: c.memberAccountDeletionConfirmRequestSchema,
      response: c.memberAccountDeletionResponseSchema
    }]
  ]),
  ...operations("通知", [
    ["PUT /v1/app/devices/push-token", "public", "登记访客设备，接收公开通知", {
      body: c.upsertGuestPushDeviceRequestSchema,
      response: c.memberPushDeviceResponseSchema
    }],
    ["POST /v1/app/devices/push-token/revoke", "public", "取消访客设备的登记", {
      body: c.revokeGuestPushDeviceRequestSchema,
      response: c.revokeMemberPushDeviceResponseSchema
    }],
    ["PUT /v1/member/devices/push-token", "member", "把设备登记给当前会友", {
      body: c.upsertMemberPushDeviceRequestSchema,
      response: c.memberPushDeviceResponseSchema,
      notes: "登录后、推送凭证变化后都要再登记。"
    }],
    ["POST /v1/member/devices/push-token/revoke", "member", "取消当前会友的设备登记", {
      body: c.revokeMemberPushDeviceRequestSchema,
      response: c.revokeMemberPushDeviceResponseSchema,
      notes: "退出登录之前先调用。"
    }],
    ["GET /v1/member/notifications", "member", "读取收件箱", {
      query: c.memberNotificationListQuerySchema,
      response: c.memberNotificationListResponseSchema
    }],
    ["PATCH /v1/member/notifications/:notificationId/read", "member", "把一条通知标为已读", {
      response: c.memberNotificationItemResponseSchema
    }],
    ["PATCH /v1/member/notifications/read-all", "member", "全部标为已读", {
      response: c.memberNotificationReadAllResponseSchema
    }],
    ["PATCH /v1/member/notifications/:notificationId/archive", "member", "移除一条通知", {
      response: c.memberNotificationItemResponseSchema
    }],
    ["PATCH /v1/member/notifications/archive-all", "member", "移除全部通知", {
      response: c.memberNotificationArchiveAllResponseSchema
    }],
    ["PATCH /v1/member/preferences/notifications", "member", "修改想收哪些通知", {
      body: c.memberNotificationSettingsUpdateRequestSchema,
      response: profile
    }]
  ]),
  ...operations("教会通讯录", [
    ["GET /v1/directory", "member", "读取通讯录：姓名、城市、照片编号", {
      response: c.memberDirectoryResponseSchema,
      notes: "只有同意公开的人。不要长期存在手机里。关闭时返回 `409 feature_disabled`。"
    }],
    ["GET /v1/directory/households/:householdId", "member", "打开一家，读取电话和邮箱", {
      response: c.memberDirectoryHouseholdDetailSchema,
      notes: "每位会友每小时最多 60 家，超过返回 429。没公开的项目是 null。"
    }],
    ["GET /v1/directory/photos/:photoId", "member", "读取通讯录照片", {
      response: null,
      file: "image/*",
      notes: "要带登录凭证，不能把网址直接交给不带凭证的图片控件。"
    }],
    ["GET /v1/me/directory", "member", "读取自己在通讯录里的资料", {
      response: c.myDirectoryEntryResponseSchema,
      notes: "同工还没关联账号时 `entry` 是 null。"
    }],
    ["PATCH /v1/me/directory", "member", "隐藏或显示自己的电话、邮箱", {
      body: c.myDirectoryPrivacyRequestSchema,
      response: c.myDirectoryEntryResponseSchema
    }]
  ]),
  ...operations("奉献记录", [
    ["GET /v1/member/giving/transactions", "member", "读取自己的奉献记录和合计", {
      query: c.memberGivingTransactionListQuerySchema,
      response: c.memberGivingTransactionListResponseSchema
    }],
    ["GET /v1/member/giving/statements", "member", "读取自己的年度证明列表", {
      query: c.memberGivingStatementListQuerySchema,
      response: z.object({
        items: z.array(c.givingStatementViewSchema),
        nextCursor: z.string().nullable()
      })
    }],
    ["GET /v1/member/giving/statements/:year", "member", "读取某一年的年度证明", {
      response: c.givingStatementViewSchema,
      notes: "还没生成时返回 `404 statement_not_ready`。"
    }],
    ["GET /v1/member/giving/statements/:year/download", "member", "下载年度证明（CSV 和 PDF）", {
      response: c.givingExportResponseSchema,
      notes: "`pdfBase64` 是 PDF 内容。属于财务资料，只放临时文件夹，用完删除。"
    }]
  ])
];
