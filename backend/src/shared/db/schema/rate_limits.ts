import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Fixed-window counters shared by every API process. `key_hash` is a SHA-256
// of the limiter key, so no email, IP, or installation id is stored.
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    keyHash: text("key_hash").primaryKey(),
    count: integer("count").notNull(),
    resetAt: timestamp("reset_at", { withTimezone: true }).notNull()
  },
  (table) => ({
    resetAtIdx: index("idx_rate_limit_buckets_reset_at").on(table.resetAt)
  })
);
