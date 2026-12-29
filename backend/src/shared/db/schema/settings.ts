import { sql } from "drizzle-orm";
import { customType, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * A value as it was stored. Drizzle's own `jsonb` parses a text once more when
 * it is read, which made a phone number of digits only a number.
 */
const storedJson = customType<{ data: unknown; driverData: unknown }>({
  dataType: () => "jsonb",
  toDriver: (value) => JSON.stringify(value)
});

export const appSettings = pgTable(
  "app_settings",
  {
    key: text("key").primaryKey(),
    category: text("category").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    value: storedJson("value").notNull().default(sql`'{}'::jsonb`),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    categoryIdx: index("idx_app_settings_category").on(table.category)
  })
);
