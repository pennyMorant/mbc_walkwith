import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";

import { adminUsers } from "./admin.js";
import { clientRequestColumns } from "./client_request_columns.js";
import { users } from "./members.js";

export const bibleVerseNotes = pgTable(
  "bible_verse_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    verseId: text("verse_id").notNull(),
    bookId: text("book_id").notNull(),
    chapter: integer("chapter").notNull(),
    verse: integer("verse").notNull(),
    content: text("content").notNull(),
    authorType: text("author_type", { enum: ["member", "external"] })
      .notNull()
      .default("external"),
    authorDisplayName: text("author_display_name").notNull().default("访客"),
    memberUserId: uuid("member_user_id").references(() => users.id, {
      onDelete: "cascade"
    }),
    externalUserId: text("external_user_id"),
    externalDisplayName: text("external_display_name"),
    status: text("status", {
      enum: ["published", "hidden", "deleted"]
    })
      .notNull()
      .default("published"),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    hiddenByAdminUserId: uuid("hidden_by_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    hiddenReason: text("hidden_reason"),
    ...clientRequestColumns(),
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
    // One note per submission id for each author: a member, or the
    // installation a guest writes from. The other one is null.
    clientRequestUnique: unique("uq_bible_verse_notes_client_request")
      .on(table.memberUserId, table.externalUserId, table.clientRequestId)
      .nullsNotDistinct(),
    verseStatusIdx: index("idx_bible_verse_notes_verse_status").on(
      table.verseId,
      table.status,
      table.createdAt,
      table.id
    ),
    memberIdx: index("idx_bible_verse_notes_member").on(table.memberUserId),
    externalIdx: index("idx_bible_verse_notes_external").on(
      table.externalUserId
    ),
    createdAtIdx: index("idx_bible_verse_notes_created_at").on(
      table.createdAt,
      table.id
    )
  })
);
