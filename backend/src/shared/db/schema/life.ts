import {
  boolean,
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
import { lifePostStatuses, lifePostTypes } from "@mbc/shared-types";

import { adminUsers } from "./admin.js";
import { visibilityLevels } from "./enums.js";
import { mediaAssets } from "./media.js";

export const publicPosts = pgTable(
  "public_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    revision: integer("revision").notNull().default(0),
    sourceLocale: text("source_locale").notNull().default("zh-Hans"),
    type: text("type", { enum: lifePostTypes }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    meta: text("meta").notNull().default(""),
    // Where it takes place, in the church's own words; "" when not given.
    location: text("location").notNull().default(""),
    iconName: text("icon_name").notNull().default("church"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    visibility: text("visibility", { enum: visibilityLevels })
      .notNull()
      .default("public"),
    imageMediaId: uuid("image_media_id").references(() => mediaAssets.id, {
      onDelete: "set null"
    }),
    sort: integer("sort").notNull().default(0),
    ctaLabel: text("cta_label"),
    ctaUrl: text("cta_url"),
    registrationEnabled: boolean("registration_enabled").notNull().default(false),
    registrationCapacity: integer("registration_capacity"),
    registrationDeadline: timestamp("registration_deadline", {
      withTimezone: true
    }),
    registrationAllowCancellation: boolean("registration_allow_cancellation")
      .notNull()
      .default(true),
    registrationMaxPartySize: integer("registration_max_party_size")
      .notNull()
      .default(1),
    status: text("status", { enum: lifePostStatuses }).notNull().default("draft"),
    // The clientRequestId of the admin request that created this post, and
    // a hash of what it asked for (client_request.ts).
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_public_posts_client_request").on(
      table.clientRequestId
    ),
    typeCheck: check(
      "public_posts_type_check",
      sql`${table.type} in ('weekly_bulletin', 'sunday', 'announcement', 'event', 'fellowship', 'group', 'course', 'serving', 'prayer', 'care', 'giving')`
    ),
    visibilityIdx: index("idx_public_posts_visibility").on(table.visibility),
    statusIdx: index("idx_public_posts_status").on(table.status),
    sortIdx: index("idx_public_posts_sort").on(
      table.sort
    ),
    startsAtIdx: index("idx_public_posts_starts_at").on(table.startsAt),
    registrationIdx: index("idx_public_posts_registration").on(
      table.registrationEnabled
    )
  })
);

export const eventRegistrations = pgTable(
  "event_registrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lifePostId: uuid("life_post_id")
      .notNull()
      .references(() => publicPosts.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    attendeeName: text("attendee_name").notNull().default(""),
    attendeeEmail: text("attendee_email"),
    partySize: integer("party_size").notNull().default(1),
    status: text("status", {
      enum: ["confirmed", "cancelled", "checked_in", "absent"]
    })
      .notNull()
      .default("confirmed"),
    note: text("note").notNull().default(""),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    checkInMethod: text("check_in_method", {
      enum: ["member_self", "onsite_qr", "admin_manual"]
    }),
    checkedInByAdminUserId: uuid("checked_in_by_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    // An offline registration an admin created: the submission's id and the
    // hash of what it asked for, so a retry returns this row and the same id
    // with other details is refused. Null for member registrations.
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
    eventIdx: index("idx_event_registrations_event").on(table.lifePostId),
    clientRequestIdx: uniqueIndex("uq_event_registrations_client_request").on(
      table.lifePostId,
      table.clientRequestId
    ),
    clientRequestCheck: check(
      "event_registrations_client_request_check",
      sql`(${table.clientRequestId} is null) = (${table.clientRequestHash} is null)`
    ),
    userIdx: index("idx_event_registrations_user").on(table.userId),
    statusIdx: index("idx_event_registrations_status").on(table.status),
    checkedInAtIdx: index("idx_event_registrations_checked_in_at").on(
      table.checkedInAt
    ),
    checkInMethodIdx: index("idx_event_registrations_check_in_method").on(
      table.checkInMethod
    ),
    uniqueActiveUserIdx: uniqueIndex("uq_event_registrations_active_user").on(
      table.lifePostId,
      table.userId
    ).where(sql`${table.status} in ('confirmed', 'checked_in')`)
  })
);

export const eventCheckInCodes = pgTable(
  "event_check_in_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lifePostId: uuid("life_post_id")
      .notNull()
      .references(() => publicPosts.id, { onDelete: "cascade" }),
    qrPayload: text("qr_payload").notNull(),
    shortCode: text("short_code").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdByAdminUserId: uuid("created_by_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    lifePostIdx: index("idx_event_check_in_codes_life_post").on(
      table.lifePostId
    ),
    expiresAtIdx: index("idx_event_check_in_codes_expires_at").on(
      table.expiresAt
    ),
    disabledAtIdx: index("idx_event_check_in_codes_disabled_at").on(
      table.disabledAt
    ),
    qrPayloadIdx: uniqueIndex("uq_event_check_in_codes_qr_payload").on(
      table.qrPayload
    ),
    shortCodeIdx: uniqueIndex("uq_event_check_in_codes_short_code").on(
      table.shortCode
    )
  })
);

export const lifePostReads = pgTable(
  "life_post_reads",
  {
    lifePostId: uuid("life_post_id")
      .notNull()
      .references(() => publicPosts.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    readAt: timestamp("read_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.lifePostId, table.userId] }),
    userIdx: index("idx_life_post_reads_user").on(table.userId),
    readAtIdx: index("idx_life_post_reads_read_at").on(table.readAt)
  })
);
