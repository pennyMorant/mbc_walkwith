import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { adminUsers } from "./admin.js";
import { clientRequestColumns } from "./client_request_columns.js";

export const newcomerProfiles = pgTable(
  "newcomer_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    externalUserId: text("external_user_id"),
    linkedMemberUserId: text("linked_member_user_id"),
    displayName: text("display_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    preferredLanguage: text("preferred_language").notNull().default(""),
    source: text("source").notNull().default("app"),
    interest: text("interest").notNull().default(""),
    status: text("status", {
      enum: [
        "new",
        "assigned",
        "contacted",
        "visited",
        "invited_to_group",
        "invited_to_course",
        "in_discipleship",
        "converted_to_member",
        "paused",
        "closed"
      ]
    })
      .notNull()
      .default("new"),
    assigneeAdminUserId: uuid("assignee_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    assigneeName: text("assignee_name").notNull().default(""),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    conversionStatus: text("conversion_status", {
      enum: [
        "none",
        "linked_existing_member",
        "created_member",
        "declined"
      ]
    })
      .notNull()
      .default("none"),
    // The submission's id and the hash of what it asked for: a retry gets
    // the first answer, and the same id with other details is refused.
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    updatedIdx: index("idx_newcomer_profiles_updated").on(
      table.updatedAt,
      table.id
    ),
    statusIdx: index("idx_newcomer_profiles_status").on(table.status),
    // Guests have no account to scope a submission id by: it is unique.
    clientRequestIdx: uniqueIndex("uq_newcomer_profiles_client_request").on(
      table.clientRequestId
    ),
    assigneeIdx: index("idx_newcomer_profiles_assignee").on(
      table.assigneeAdminUserId
    ),
    externalUserIdx: index("idx_newcomer_profiles_external_user").on(
      table.externalUserId
    ),
    emailIdx: index("idx_newcomer_profiles_email").on(table.email)
  })
);

export const newcomerFollowUps = pgTable(
  "newcomer_follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    newcomerId: uuid("newcomer_id")
      .notNull()
      .references(() => newcomerProfiles.id, { onDelete: "cascade" }),
    authorAdminUserId: uuid("author_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    authorName: text("author_name").notNull().default(""),
    note: text("note").notNull(),
    status: text("status", {
      enum: ["planned", "completed", "missed", "cancelled"]
    })
      .notNull()
      .default("completed"),
    plannedAt: timestamp("planned_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_newcomer_follow_ups_client_request").on(
      table.newcomerId,
      table.clientRequestId
    ),
    newcomerIdx: index("idx_newcomer_follow_ups_newcomer").on(
      table.newcomerId
    ),
    statusIdx: index("idx_newcomer_follow_ups_status").on(table.status)
  })
);
