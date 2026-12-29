import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    beforeJson: jsonb("before_json"),
    afterJson: jsonb("after_json"),
    // Whole milliseconds, as the API serialises them and the list cursor
    // carries them, and the time each row is written: rows written in one
    // transaction do not share its start time.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .default(sql`clock_timestamp()`)
  },
  (table) => ({
    actorIdx: index("idx_audit_logs_actor").on(table.actorUserId),
    createdAtIdx: index("idx_audit_logs_created_at").on(table.createdAt)
  })
);
