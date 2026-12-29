import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { publicPosts } from "./life.js";
import { mediaAssets } from "./media.js";

/** What the website shows of an event afterwards; at most one per event. */
export const eventRecaps = pgTable(
  "event_recaps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lifePostId: uuid("life_post_id")
      .notNull()
      .references(() => publicPosts.id, { onDelete: "cascade" }),
    revision: integer("revision").notNull().default(1),
    // Grows with each change of the text only: a translation of it stays
    // good while photos change and the recap is published.
    textVersion: integer("text_version").notNull().default(1),
    sourceLocale: text("source_locale").notNull(),
    body: text("body").notNull(),
    videoUrl: text("video_url"),
    albumUrl: text("album_url"),
    coverMediaId: uuid("cover_media_id").references(() => mediaAssets.id, {
      onDelete: "set null"
    }),
    status: text("status", { enum: ["draft", "published"] })
      .notNull()
      .default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    lifePostIdx: uniqueIndex("uq_event_recaps_life_post").on(table.lifePostId),
    publishedCheck: check(
      "event_recaps_published_check",
      sql`(${table.status} = 'published') = (${table.publishedAt} is not null)`
    )
  })
);

export const eventRecapPhotos = pgTable(
  "event_recap_photos",
  {
    eventRecapId: uuid("event_recap_id")
      .notNull()
      .references(() => eventRecaps.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    caption: text("caption").notNull().default("")
  },
  (table) => ({
    pk: primaryKey({ columns: [table.eventRecapId, table.mediaId] }),
    mediaIdx: index("idx_event_recap_photos_media").on(table.mediaId)
  })
);
