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

import { clientRequestColumns } from "./client_request_columns.js";
import { sermons } from "./sermons.js";

export const sermonDiscussionGuides = pgTable(
  "sermon_discussion_guides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull().default(0),
    sourceLocale: text("source_locale").notNull().default("zh-Hans"),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    status: text("status", {
      enum: ["draft", "review", "published", "archived"]
    })
      .notNull()
      .default("draft"),
    audienceType: text("audience_type", {
      enum: ["public", "group", "course", "discipleship"]
    })
      .notNull()
      .default("public"),
    audienceId: text("audience_id"),
    questions: jsonb("questions").notNull().default([]),
    actionSteps: jsonb("action_steps").notNull().default([]),
    prayerPrompts: jsonb("prayer_prompts").notNull().default([]),
    generatedMetadata: jsonb("generated_metadata").notNull().default({}),
    // The clientRequestId of the admin request that created this guide, and
    // a hash of what it asked for (client_request.ts).
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_sermon_discussion_guides_client_request").on(
      table.clientRequestId
    ),
    sermonIdx: index("idx_sermon_discussion_guides_sermon").on(table.sermonId),
    publicPublishedIdx: uniqueIndex(
      "uq_sermon_discussion_guides_public_published"
    )
      .on(table.sermonId)
      .where(
        sql`${table.status} = 'published' and ${table.audienceType} = 'public'`
      ),
    statusIdx: index("idx_sermon_discussion_guides_status").on(table.status),
    audienceIdx: index("idx_sermon_discussion_guides_audience").on(
      table.audienceType,
      table.audienceId
    )
  })
);

export const sermonDiscussionResponses = pgTable(
  "sermon_discussion_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    guideId: uuid("guide_id")
      .notNull()
      .references(() => sermonDiscussionGuides.id, { onDelete: "cascade" }),
    questionId: text("question_id"),
    userType: text("user_type", { enum: ["member", "external"] }).notNull(),
    userId: text("user_id").notNull(),
    status: text("status", {
      enum: ["private", "shared_with_group", "hidden", "archived"]
    })
      .notNull()
      .default("private"),
    content: text("content").notNull(),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    // One response per submission id for each member or guest installation.
    clientRequestIdx: uniqueIndex(
      "uq_sermon_discussion_responses_client_request"
    ).on(table.userType, table.userId, table.clientRequestId),
    guideIdx: index("idx_sermon_discussion_responses_guide").on(
      table.guideId,
      table.updatedAt,
      table.id
    ),
    userIdx: index("idx_sermon_discussion_responses_user").on(
      table.userType,
      table.userId
    ),
    statusIdx: index("idx_sermon_discussion_responses_status").on(table.status)
  })
);
