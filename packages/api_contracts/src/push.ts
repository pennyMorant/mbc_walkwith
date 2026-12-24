import { z } from "zod";

export const pushDevicePlatformSchema = z.enum(["ios", "android"]);
export const pushDeviceProviderSchema = z.enum(["fcm"]);
export const pushPermissionStatusSchema = z.enum([
  "authorized",
  "denied",
  "provisional",
  "not_determined"
]);
/**
 * The business event a notification announces: every type the backend sends.
 * The App opens the screen for a notification from its type and the ids in
 * its data (`sermonId`, `lifePostId`); `route` is only a hint it accepts when
 * it names one of the App's own screens.
 */
export const notificationTypeSchema = z.enum([
  "sermon_published",
  "life_post_published",
  "weekly_bulletin_published",
  "prayer_update_published"
]);
export const notificationAudienceSchema = z.enum([
  "public",
  "members",
  "member_specific"
]);

export const memberPushDeviceSchema = z.object({
  id: z.string(),
  installationId: z.string(),
  platform: pushDevicePlatformSchema,
  provider: pushDeviceProviderSchema.default("fcm"),
  pushToken: z.string(),
  permissionStatus: pushPermissionStatusSchema,
  locale: z.string().default("en"),
  appVersion: z.string().nullable().default(null),
  lastSeenAt: z.string(),
  updatedAt: z.string(),
  revokedAt: z.string().nullable().default(null)
});

export const upsertMemberPushDeviceRequestSchema = z.object({
  installationId: z.string().trim().min(1).max(200),
  platform: pushDevicePlatformSchema,
  provider: pushDeviceProviderSchema.default("fcm"),
  pushToken: z.string().trim().min(16).max(4096),
  permissionStatus: pushPermissionStatusSchema,
  locale: z.string().trim().min(2).max(32).default("en"),
  appVersion: z.string().trim().min(1).max(64).nullable().optional()
});

export const revokeMemberPushDeviceRequestSchema = z.object({
  installationId: z.string().trim().min(1).max(200)
});

export const upsertGuestPushDeviceRequestSchema =
  upsertMemberPushDeviceRequestSchema;

export const revokeGuestPushDeviceRequestSchema =
  revokeMemberPushDeviceRequestSchema;

export const memberPushDeviceResponseSchema = z.object({
  accepted: z.boolean(),
  device: memberPushDeviceSchema
});

export const revokeMemberPushDeviceResponseSchema = z.object({
  accepted: z.boolean()
});

export const memberNotificationItemSchema = z.object({
  id: z.string(),
  messageId: z.string(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  route: z.string().nullable().default(null),
  data: z.record(z.string()).default({}),
  readAt: z.string().nullable().default(null),
  archivedAt: z.string().nullable().default(null),
  createdAt: z.string()
});

export const memberNotificationListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export const memberNotificationListResponseSchema = z.object({
  items: z.array(memberNotificationItemSchema),
  unreadCount: z.number().int().nonnegative()
});

export const memberNotificationItemResponseSchema = z.object({
  item: memberNotificationItemSchema.nullable()
});

export const memberNotificationReadAllResponseSchema = z.object({
  updatedCount: z.number().int().nonnegative()
});

export const memberNotificationArchiveAllResponseSchema = z.object({
  updatedCount: z.number().int().nonnegative()
});

export const notificationDeliveryStatusSchema = z.enum([
  "queued",
  "sent",
  "failed",
  "retrying",
  "cancelled"
]);

export const notificationPushMessageSchema = z.object({
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  route: z.string().optional(),
  data: z.record(z.string()).optional()
});

/**
 * FCM `data` key naming the account a push was sent to: `guest` for a guest
 * registration, `member:<userId>` for a member's (the App's local account key
 * format). The App keeps a push in its local inbox only for that account.
 */
export const pushRecipientAccountDataKey = "recipientAccount";

export const pushRecipientAccountSchema = z
  .string()
  .regex(/^(guest|member:.+)$/);

/**
 * FCM `data` key naming the recipient member's inbox item for the push
 * (`memberNotificationItemSchema.id`), so a tap on the push marks that item
 * read (`PATCH /v1/member/notifications/:notificationId/read`). A member's
 * push carries it when the member has an inbox item for the notification; a
 * guest's push never does.
 */
export const pushInboxItemIdDataKey = "inboxItemId";

/**
 * The FCM `data` map sent with each push: the message type and route, the
 * business keys of the message, the recipient account of that device and,
 * for a member, that member's inbox item.
 */
export const pushDeliveryDataSchema = z
  .object({
    type: notificationTypeSchema,
    route: z.string().optional(),
    [pushRecipientAccountDataKey]: pushRecipientAccountSchema,
    [pushInboxItemIdDataKey]: z.string().min(1).optional()
  })
  .catchall(z.string())
  .refine(
    (data) =>
      data[pushInboxItemIdDataKey] === undefined ||
      data[pushRecipientAccountDataKey] !== "guest",
    {
      message: "A guest push names no inbox item.",
      path: [pushInboxItemIdDataKey]
    }
  );

export const notificationDeliveryTaskSchema = z.object({
  id: z.string(),
  messageId: z.string().nullable(),
  type: z.string(),
  channel: z.literal("push"),
  dedupeKey: z.string(),
  audience: notificationAudienceSchema.default("members"),
  preferenceKey: z.string().nullable().default(null),
  recipientUserIds: z.array(z.string()).default([]),
  status: notificationDeliveryStatusSchema,
  payload: notificationPushMessageSchema,
  recipientCount: z.number().int().nonnegative(),
  attempts: z.number().int().nonnegative(),
  providerEvidence: z.record(z.unknown()).default({}),
  lastErrorCode: z.string().nullable(),
  lastErrorMessage: z.string().nullable(),
  nextAttemptAt: z.string().nullable(),
  sentAt: z.string().nullable(),
  failedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const adminNotificationDeliveryListResponseSchema = z.object({
  items: z.array(notificationDeliveryTaskSchema),
  nextCursor: z.string().nullable()
});

export const adminNotificationDeliveryListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  status: notificationDeliveryStatusSchema.optional(),
  type: z.string().trim().min(1).optional(),
  cursor: z
    .string()
    .trim()
    .regex(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z~[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    )
    .optional()
});

export const adminNotificationRetryDueRequestSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20)
});

export const adminNotificationRetryDueResponseSchema = z.object({
  processed: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      attempted: z.number().int().nonnegative(),
      sent: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
      revokedTokens: z.number().int().nonnegative()
    })
  )
});

export const adminNotificationRetryOneResponseSchema = z.object({
  result: z.object({
    attempted: z.number().int().nonnegative(),
    sent: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    revokedTokens: z.number().int().nonnegative()
  })
});

export const adminNotificationCancelResponseSchema = z.object({
  task: notificationDeliveryTaskSchema
});

export type PushDevicePlatform = z.infer<typeof pushDevicePlatformSchema>;
export type PushDeviceProvider = z.infer<typeof pushDeviceProviderSchema>;
export type PushPermissionStatus = z.infer<typeof pushPermissionStatusSchema>;
export type NotificationType = z.infer<typeof notificationTypeSchema>;
export type NotificationAudience = z.infer<typeof notificationAudienceSchema>;
export type MemberPushDevice = z.infer<typeof memberPushDeviceSchema>;
export type UpsertMemberPushDeviceRequest = z.infer<
  typeof upsertMemberPushDeviceRequestSchema
>;
export type RevokeMemberPushDeviceRequest = z.infer<
  typeof revokeMemberPushDeviceRequestSchema
>;
export type UpsertGuestPushDeviceRequest = z.infer<
  typeof upsertGuestPushDeviceRequestSchema
>;
export type RevokeGuestPushDeviceRequest = z.infer<
  typeof revokeGuestPushDeviceRequestSchema
>;
export type MemberPushDeviceResponse = z.infer<
  typeof memberPushDeviceResponseSchema
>;
export type RevokeMemberPushDeviceResponse = z.infer<
  typeof revokeMemberPushDeviceResponseSchema
>;
export type MemberNotificationItem = z.infer<
  typeof memberNotificationItemSchema
>;
export type MemberNotificationListQuery = z.infer<
  typeof memberNotificationListQuerySchema
>;
export type MemberNotificationListResponse = z.infer<
  typeof memberNotificationListResponseSchema
>;
export type MemberNotificationItemResponse = z.infer<
  typeof memberNotificationItemResponseSchema
>;
export type MemberNotificationReadAllResponse = z.infer<
  typeof memberNotificationReadAllResponseSchema
>;
export type MemberNotificationArchiveAllResponse = z.infer<
  typeof memberNotificationArchiveAllResponseSchema
>;
export type NotificationDeliveryStatus = z.infer<
  typeof notificationDeliveryStatusSchema
>;
export type NotificationPushMessage = z.infer<
  typeof notificationPushMessageSchema
>;
export type PushRecipientAccount = z.infer<typeof pushRecipientAccountSchema>;
export type PushDeliveryData = z.infer<typeof pushDeliveryDataSchema>;
export type NotificationDeliveryTask = z.infer<
  typeof notificationDeliveryTaskSchema
>;
export type AdminNotificationDeliveryListResponse = z.infer<
  typeof adminNotificationDeliveryListResponseSchema
>;
export type AdminNotificationDeliveryListQuery = z.infer<
  typeof adminNotificationDeliveryListQuerySchema
>;
export type AdminNotificationRetryDueRequest = z.infer<
  typeof adminNotificationRetryDueRequestSchema
>;
export type AdminNotificationRetryDueResponse = z.infer<
  typeof adminNotificationRetryDueResponseSchema
>;
export type AdminNotificationRetryOneResponse = z.infer<
  typeof adminNotificationRetryOneResponseSchema
>;
export type AdminNotificationCancelResponse = z.infer<
  typeof adminNotificationCancelResponseSchema
>;
