import {
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";

import { adminUsers } from "./admin.js";

export const prayerRequests = pgTable(
  "prayer_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorUserId: text("author_user_id"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    visibility: text("visibility", {
      enum: ["private", "public", "group", "members"]
    })
      .notNull()
      .default("private"),
    groupId: text("group_id"),
    status: text("status", {
      enum: ["pending", "approved", "hidden", "archived"]
    })
      .notNull()
      .default("pending"),
    submitterName: text("submitter_name").notNull().default(""),
    submitterEmail: text("submitter_email"),
    moderationNote: text("moderation_note").notNull().default(""),
    moderatedAt: timestamp("moderated_at", { withTimezone: true }),
    moderatedByAdminUserId: uuid("moderated_by_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    // The submission's id and the hash of what it asked for: a retry returns
    // this row, and the same id with other details is refused.
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    authorIdx: index("idx_prayer_requests_author").on(table.authorUserId),
    statusIdx: index("idx_prayer_requests_status").on(table.status),
    visibilityIdx: index("idx_prayer_requests_visibility").on(
      table.visibility
    ),
    groupIdx: index("idx_prayer_requests_group").on(table.groupId),
    createdAtIdx: index("idx_prayer_requests_created_at").on(table.createdAt),
    // One request per submission id for each member, and one among guests,
    // who have no account to scope it by (a null author is one scope).
    clientRequestUnique: unique("uq_prayer_requests_client_request")
      .on(table.authorUserId, table.clientRequestId)
      .nullsNotDistinct()
  })
);
