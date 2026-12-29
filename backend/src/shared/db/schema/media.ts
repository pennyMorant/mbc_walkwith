import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

const mediaAssetKinds = ["image", "audio", "document", "release"] as const;
const mediaVisibilities = ["public", "private"] as const;
const mediaConsentStatuses = ["pending", "approved", "restricted"] as const;

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: mediaAssetKinds }).notNull(),
    visibility: text("visibility", { enum: mediaVisibilities })
      .notNull()
      .default("public"),
    consentStatus: text("consent_status", { enum: mediaConsentStatuses })
      .notNull()
      .default("pending"),
    storageKey: text("storage_key").notNull(),
    publicUrl: text("public_url").notNull(),
    // A public image's small copy for lists and photo walls, stored beside
    // it. An image that stops being public loses it.
    previewStorageKey: text("preview_storage_key"),
    previewUrl: text("preview_url"),
    originalFileName: text("original_file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    focalX: integer("focal_x").notNull().default(50),
    focalY: integer("focal_y").notNull().default(50),
    altText: text("alt_text").notNull().default(""),
    caption: text("caption").notNull().default(""),
    copyrightSource: text("copyright_source"),
    // The clientRequestId of the admin upload that created this asset, and
    // a hash of what it asked for (client_request.ts).
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_media_assets_client_request").on(
      table.clientRequestId
    ),
    storageKeyIdx: uniqueIndex("idx_media_assets_storage_key").on(
      table.storageKey
    ),
    kindCreatedAtIdx: index("idx_media_assets_kind_created_at").on(
      table.kind,
      table.createdAt,
      table.id
    ),
    visibilityIdx: index("idx_media_assets_visibility").on(table.visibility)
  })
);

export const mediaObjectCleanupTasks = pgTable(
  "media_object_cleanup_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mediaAssetId: uuid("media_asset_id").notNull(),
    storageKey: text("storage_key").notNull(),
    reason: text("reason", {
      enum: ["unbound_upload", "relocated_source"]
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
    storageKeyIdx: uniqueIndex("idx_media_object_cleanup_storage_key").on(
      table.storageKey
    ),
    openNextAttemptIdx: index("idx_media_object_cleanup_open_next_attempt")
      .on(table.nextAttemptAt)
      .where(sql`${table.status} <> 'succeeded'`),
    statusUpdatedIdx: index("idx_media_object_cleanup_status_updated").on(
      table.status,
      table.updatedAt,
      table.id
    ),
    mediaAssetIdx: index("idx_media_object_cleanup_media_asset").on(
      table.mediaAssetId
    )
  })
);
