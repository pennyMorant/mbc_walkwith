import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const appSettings = pgTable(
  "app_settings",
  {
    key: text("key").primaryKey(),
    category: text("category").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    value: jsonb("value").notNull().default({}),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    categoryIdx: index("idx_app_settings_category").on(table.category)
  })
);
