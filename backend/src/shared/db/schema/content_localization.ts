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

import { publicPosts } from "./life.js";
import { sermonDiscussionGuides } from "./sermon_discussion_guides.js";
import { sermons } from "./sermons.js";

function translationColumns() {
  return {
    id: uuid("id").primaryKey().defaultRandom(),
    locale: text("locale").notNull(),
    sourceVersion: integer("source_version").notNull(),
    source: text("source", { enum: ["admin", "ai"] }).notNull(),
    fields: jsonb("fields").notNull().default({}),
    provider: text("provider"),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  };
}

export const lifePostTranslations = pgTable(
  "life_post_translations",
  {
    ...translationColumns(),
    lifePostId: uuid("life_post_id")
      .notNull()
      .references(() => publicPosts.id, { onDelete: "cascade" })
  },
  (table) => ({
    resourceLocaleIdx: uniqueIndex("idx_life_post_translations_resource_locale").on(
      table.lifePostId,
      table.locale
    ),
    resourceIdx: index("idx_life_post_translations_resource").on(table.lifePostId)
  })
);

export const sermonTranslations = pgTable(
  "sermon_translations",
  {
    ...translationColumns(),
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" })
  },
  (table) => ({
    resourceLocaleIdx: uniqueIndex("idx_sermon_translations_resource_locale").on(
      table.sermonId,
      table.locale
    ),
    resourceIdx: index("idx_sermon_translations_resource").on(table.sermonId)
  })
);

export const sermonDiscussionGuideTranslations = pgTable(
  "sermon_discussion_guide_translations",
  {
    ...translationColumns(),
    sermonDiscussionGuideId: uuid("sermon_discussion_guide_id")
      .notNull()
      .references(() => sermonDiscussionGuides.id, { onDelete: "cascade" })
  },
  (table) => ({
    resourceLocaleIdx: uniqueIndex("idx_sermon_guide_translations_resource_locale").on(
      table.sermonDiscussionGuideId,
      table.locale
    ),
    resourceIdx: index("idx_sermon_guide_translations_resource").on(
      table.sermonDiscussionGuideId
    )
  })
);

export const contentTranslationChunks = pgTable(
  "content_translation_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    locale: text("locale").notNull(),
    sourceVersion: integer("source_version").notNull(),
    field: text("field").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    sourceText: text("source_text").notNull(),
    translatedText: text("translated_text"),
    status: text("status", { enum: ["pending", "succeeded", "failed"] })
      .notNull()
      .default("pending"),
    provider: text("provider"),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    resourceIdx: index("idx_content_translation_chunks_resource").on(
      table.resourceType,
      table.resourceId,
      table.locale,
      table.sourceVersion
    ),
    chunkIdx: uniqueIndex("idx_content_translation_chunks_unique").on(
      table.resourceType,
      table.resourceId,
      table.locale,
      table.sourceVersion,
      table.field,
      table.chunkIndex
    )
  })
);
