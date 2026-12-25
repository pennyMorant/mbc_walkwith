import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { adminUsers } from "./admin.js";

export const careRequests = pgTable(
  "care_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    memberDisplayName: text("member_display_name").notNull().default(""),
    memberEmail: text("member_email").notNull().default(""),
    title: text("title").notNull(),
    body: text("body").notNull(),
    status: text("status", {
      enum: ["submitted", "assigned", "in_progress", "resolved", "archived"]
    })
      .notNull()
      .default("submitted"),
    privacyLevel: text("privacy_level", {
      enum: ["pastoral_only", "assigned_team", "admin_restricted"]
    })
      .notNull()
      .default("pastoral_only"),
    assigneeAdminUserId: uuid("assignee_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    assigneeName: text("assignee_name").notNull().default(""),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    internalNote: text("internal_note").notNull().default(""),
    version: integer("version").notNull().default(1),
    // The member's submission id and the hash of what it asked for: a retry
    // returns this row, and the same id with other details is refused.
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
    updatedIdx: index("idx_care_requests_updated").on(
      table.updatedAt,
      table.id
    ),
    userUpdatedIdx: index("idx_care_requests_user_updated").on(
      table.userId,
      table.updatedAt,
      table.id
    ),
    // One request per submission id for each member.
    clientRequestIdx: uniqueIndex("uq_care_requests_client_request").on(
      table.userId,
      table.clientRequestId
    ),
    statusIdx: index("idx_care_requests_status").on(table.status),
    assigneeIdx: index("idx_care_requests_assignee").on(
      table.assigneeAdminUserId
    )
  })
);

export const careFollowUps = pgTable(
  "care_follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    careRequestId: uuid("care_request_id")
      .notNull()
      .references(() => careRequests.id, { onDelete: "cascade" }),
    authorAdminUserId: uuid("author_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    authorName: text("author_name").notNull().default(""),
    note: text("note").notNull(),
    status: text("status", { enum: ["planned", "completed", "cancelled"] })
      .notNull()
      .default("completed"),
    plannedAt: timestamp("planned_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // The admin form submission that added it: its id, unique per care
    // request, and the hash of the follow-up it asked for, so a retry
    // returns this row and the same id with another follow-up is refused.
    clientRequestId: uuid("client_request_id"),
    clientRequestHash: text("client_request_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    requestIdx: index("idx_care_follow_ups_request").on(table.careRequestId),
    clientRequestIdx: uniqueIndex("uq_care_follow_ups_client_request").on(
      table.careRequestId,
      table.clientRequestId
    ),
    clientRequestCheck: check(
      "care_follow_ups_client_request_check",
      sql`(${table.clientRequestId} is null) = (${table.clientRequestHash} is null)`
    )
  })
);
