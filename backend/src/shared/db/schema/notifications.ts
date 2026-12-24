import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { adminUsers } from "./admin.js";
import { users } from "./members.js";

export const memberDeviceTokens = pgTable(
  "member_device_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "cascade"
    }),
    installationId: text("installation_id").notNull(),
    platform: text("platform", { enum: ["ios", "android"] }).notNull(),
    provider: text("provider", { enum: ["fcm"] }).notNull().default("fcm"),
    pushToken: text("push_token").notNull(),
    permissionStatus: text("permission_status", {
      enum: ["authorized", "denied", "provisional", "not_determined"]
    })
      .notNull()
      .default("not_determined"),
    locale: text("locale").notNull().default("en"),
    appVersion: text("app_version"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    userIdx: index("idx_member_device_tokens_user").on(table.userId),
    tokenIdx: uniqueIndex("idx_member_device_tokens_push_token").on(
      table.pushToken
    ),
    installationIdx: uniqueIndex("idx_member_device_tokens_installation").on(
      table.userId,
      table.installationId
    ),
    guestInstallationIdx: uniqueIndex(
      "idx_member_device_tokens_guest_installation"
    )
      .on(table.installationId)
      .where(sql`${table.userId} is null`),
    revokedIdx: index("idx_member_device_tokens_revoked_at").on(table.revokedAt)
  })
);

export const notificationMessages = pgTable(
  "notification_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    audience: text("audience", {
      enum: ["public", "members", "member_specific"]
    })
      .notNull()
      .default("members"),
    route: text("route"),
    data: jsonb("data").notNull().default({}),
    sourceType: text("source_type"),
    sourceId: text("source_id"),
    dedupeKey: text("dedupe_key").notNull(),
    createdByAdminUserId: uuid("created_by_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    dedupeIdx: uniqueIndex("idx_notification_messages_dedupe").on(
      table.dedupeKey
    ),
    typeIdx: index("idx_notification_messages_type").on(table.type),
    sourceIdx: index("idx_notification_messages_source").on(
      table.sourceType,
      table.sourceId
    ),
    createdAtIdx: index("idx_notification_messages_created_at").on(
      table.createdAt
    ),
    audienceIdx: index("idx_notification_messages_audience").on(
      table.audience
    )
  })
);

export const memberNotificationItems = pgTable(
  "member_notification_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => notificationMessages.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    route: text("route"),
    data: jsonb("data").notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    messageUserIdx: uniqueIndex("idx_member_notification_items_message_user").on(
      table.messageId,
      table.userId
    ),
    userCreatedIdx: index("idx_member_notification_items_user_created").on(
      table.userId,
      table.createdAt
    ),
    unreadIdx: index("idx_member_notification_items_unread").on(
      table.userId,
      table.readAt
    ),
    archivedIdx: index("idx_member_notification_items_archived").on(
      table.userId,
      table.archivedAt
    )
  })
);

export const notificationDeliveryTasks = pgTable(
  "notification_delivery_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    messageId: uuid("message_id").references(() => notificationMessages.id, {
      onDelete: "set null"
    }),
    type: text("type").notNull(),
    channel: text("channel", { enum: ["push"] }).notNull().default("push"),
    dedupeKey: text("dedupe_key").notNull(),
    audience: text("audience", {
      enum: ["public", "members", "member_specific"]
    })
      .notNull()
      .default("members"),
    preferenceKey: text("preference_key"),
    recipientUserIds: jsonb("recipient_user_ids").notNull().default([]),
    status: text("status", {
      enum: ["queued", "sent", "failed", "retrying", "cancelled"]
    })
      .notNull()
      .default("queued"),
    payload: jsonb("payload").notNull().default({}),
    recipientCount: integer("recipient_count").notNull().default(0),
    pendingDeviceIds: jsonb("pending_device_ids").notNull().default([]),
    attempts: integer("attempts").notNull().default(0),
    providerEvidence: jsonb("provider_evidence").notNull().default({}),
    lastErrorCode: text("last_error_code"),
    lastErrorMessage: text("last_error_message"),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    leaseId: text("lease_id"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    // Whole milliseconds, the precision of the list cursor that names a task
    // by its creation time and id.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    dedupeIdx: uniqueIndex("idx_notification_delivery_tasks_dedupe").on(
      table.dedupeKey
    ),
    statusIdx: index("idx_notification_delivery_tasks_status").on(table.status),
    audienceIdx: index("idx_notification_delivery_tasks_audience").on(
      table.audience
    ),
    retryIdx: index("idx_notification_delivery_tasks_retry").on(
      table.status,
      table.nextAttemptAt
    )
  })
);
