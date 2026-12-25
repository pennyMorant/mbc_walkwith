import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { contentStatuses } from "./enums.js";

export const sermons = pgTable(
  "sermons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    speaker: text("speaker").notNull(),
    sermonDate: timestamp("sermon_date", { withTimezone: true }).notNull(),
    series: text("series"),
    primaryReference: text("primary_reference"),
    summary: text("summary"),
    thumbnailUrl: text("thumbnail_url"),
    audioStoragePath: text("audio_storage_path"),
    audioUrl: text("audio_url"),
    audioFileName: text("audio_file_name"),
    audioMimeType: text("audio_mime_type"),
    audioSizeBytes: integer("audio_size_bytes").notNull().default(0),
    audioStatus: text("audio_status", {
      enum: ["missing", "ready", "failed"]
    })
      .notNull()
      .default("missing"),
    audioUploadedAt: timestamp("audio_uploaded_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    revision: integer("revision").notNull().default(0),
    sourceLocale: text("source_locale").notNull().default("zh-Hans"),
    reviewMarkdown: text("review_markdown"),
    processingMetadata: jsonb("processing_metadata"),
    status: text("status", { enum: contentStatuses }).notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    // The admin form submission that created the draft: its id and the hash
    // of the draft it asked for, so a retry returns this sermon and the
    // same id with another draft is refused.
    clientRequestId: uuid("client_request_id"),
    clientRequestHash: text("client_request_hash"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_sermons_client_request").on(
      table.clientRequestId
    ),
    clientRequestCheck: check(
      "sermons_client_request_check",
      sql`(${table.clientRequestId} is null) = (${table.clientRequestHash} is null)`
    ),
    sermonDateIdx: index("idx_sermons_sermon_date").on(table.sermonDate),
    speakerIdx: index("idx_sermons_speaker").on(table.speaker),
    seriesIdx: index("idx_sermons_series").on(table.series),
    statusIdx: index("idx_sermons_status").on(table.status)
  })
);

export const sermonOutlines = pgTable(
  "sermon_outlines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    startSeconds: integer("start_seconds").notNull(),
    position: integer("position").notNull()
  },
  (table) => ({
    sermonPositionIdx: index("idx_sermon_outlines_sermon_position").on(
      table.sermonId,
      table.position
    )
  })
);

export const sermonReferences = pgTable(
  "sermon_references",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" }),
    verseId: text("verse_id").notNull(),
    referenceText: text("reference_text").notNull(),
    note: text("note"),
    startSeconds: integer("start_seconds")
  },
  (table) => ({
    verseIdx: index("idx_sermon_references_verse_id").on(table.verseId)
  })
);

export const sermonTopics = pgTable(
  "sermon_topics",
  {
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" }),
    topic: text("topic").notNull()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.sermonId, table.topic] }),
    topicIdx: index("idx_sermon_topics_topic").on(table.topic)
  })
);

export const sermonTranscripts = pgTable(
  "sermon_transcripts",
  {
    sermonId: uuid("sermon_id")
      .primaryKey()
      .references(() => sermons.id, { onDelete: "cascade" }),
    text: text("text").notNull().default(""),
    source: text("source"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  }
);

export const sermonPlaybackProgress = pgTable(
  "sermon_playback_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sermonId: uuid("sermon_id")
      .notNull()
      .references(() => sermons.id, { onDelete: "cascade" }),
    userType: text("user_type", { enum: ["member", "external"] }).notNull(),
    userId: text("user_id").notNull(),
    positionSeconds: integer("position_seconds").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    sermonUserIdx: uniqueIndex(
      "idx_sermon_playback_progress_sermon_user"
    ).on(table.sermonId, table.userType, table.userId),
    userIdx: index("idx_sermon_playback_progress_user").on(
      table.userType,
      table.userId,
      table.updatedAt
    )
  })
);

export const sermonAudioCleanupTasks = pgTable(
  "sermon_audio_cleanup_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sermonId: uuid("sermon_id").notNull(),
    storagePath: text("storage_path").notNull(),
    reason: text("reason", {
      enum: [
        "audio_replaced",
        "audio_removed",
        "sermon_deleted",
        "unbound_upload"
      ]
    }).notNull(),
    status: text("status", { enum: ["pending", "failed", "succeeded"] })
      .notNull()
      .default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // When the retry scheduler attempts the task next; a pending upload's
    // is the end of its binding window.
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Set while an attempt runs (object_cleanup_task.ts).
    claimedUntil: timestamp("claimed_until", { withTimezone: true }),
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
    storagePathIdx: uniqueIndex(
      "idx_sermon_audio_cleanup_storage_path"
    ).on(table.storagePath),
    openNextAttemptIdx: index("idx_sermon_audio_cleanup_open_next_attempt")
      .on(table.nextAttemptAt)
      .where(sql`${table.status} <> 'succeeded'`),
    statusUpdatedIdx: index("idx_sermon_audio_cleanup_status_updated").on(
      table.status,
      table.updatedAt,
      table.id
    ),
    sermonIdx: index("idx_sermon_audio_cleanup_sermon").on(table.sermonId)
  })
);
