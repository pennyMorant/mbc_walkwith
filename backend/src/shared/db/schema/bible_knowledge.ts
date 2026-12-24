import {
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp
} from "drizzle-orm/pg-core";

import { contentStatuses } from "./enums.js";

export const bibleKnowledgeEntities = pgTable(
  "bible_knowledge_entities",
  {
    id: text("id").notNull(),
    type: text("type").notNull(),
    locale: text("locale").notNull().default("en"),
    translationId: text("translation_id").notNull().default("web"),
    name: text("name").notNull(),
    category: text("category").notNull(),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    sections: jsonb("sections").notNull().default([]),
    aliases: jsonb("aliases").notNull(),
    verseAliases: jsonb("verse_aliases").notNull().default({}),
    status: text("status", { enum: contentStatuses }).notNull().default("draft"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.id, table.locale, table.translationId]
    }),
    typeIdx: index("idx_bible_knowledge_type").on(table.type),
    translationIdx: index("idx_bible_knowledge_translation").on(
      table.translationId
    )
  })
);
