import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { users } from "./members.js";

/** A family, or one person living alone, in the church's own directory. */
export const churchDirectoryHouseholds = pgTable("church_directory_households", {
  id: uuid("id").primaryKey(),
  city: text("city").notNull().default(""),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

/** The people co-workers entered; few of them need an account. */
export const churchDirectoryPeople = pgTable(
  "church_directory_people",
  {
    id: uuid("id").primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => churchDirectoryHouseholds.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    nameZh: text("name_zh").notNull().default(""),
    nameEn: text("name_en").notNull().default(""),
    isChild: boolean("is_child").notNull().default(false),
    isShown: boolean("is_shown").notNull().default(false),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    showsPhone: boolean("shows_phone").notNull().default(true),
    showsEmail: boolean("shows_email").notNull().default(true),
    // The person's own choices in the App, once an account is linked.
    hidesPhone: boolean("hides_phone").notNull().default(false),
    hidesEmail: boolean("hides_email").notNull().default(false),
    linkedUserId: uuid("linked_user_id").references(() => users.id, {
      onDelete: "set null"
    })
  },
  (table) => ({
    householdIdx: index("idx_church_directory_people_household").on(
      table.householdId,
      table.position
    ),
    linkedUserIdx: uniqueIndex("uq_church_directory_people_linked_user").on(
      table.linkedUserId
    ),
    nameCheck: check(
      "church_directory_people_name_check",
      sql`${table.nameZh} <> '' or ${table.nameEn} <> ''`
    ),
    childCheck: check(
      "church_directory_people_child_check",
      sql`not ${table.isChild} or (${table.phone} = '' and ${table.email} = '' and ${table.linkedUserId} is null)`
    )
  })
);

/** Private photos: of the family (no person) or of one adult. */
export const churchDirectoryPhotos = pgTable(
  "church_directory_photos",
  {
    id: uuid("id").primaryKey(),
    householdId: uuid("household_id")
      .notNull()
      .references(() => churchDirectoryHouseholds.id, { onDelete: "cascade" }),
    personId: uuid("person_id").references(() => churchDirectoryPeople.id, {
      onDelete: "cascade"
    }),
    storageKey: text("storage_key").notNull(),
    mimeType: text("mime_type").notNull()
  },
  (table) => ({
    storageKeyIdx: uniqueIndex("uq_church_directory_photos_storage_key").on(
      table.storageKey
    ),
    familyIdx: uniqueIndex("uq_church_directory_photos_family")
      .on(table.householdId)
      .where(sql`${table.personId} is null`),
    personIdx: uniqueIndex("uq_church_directory_photos_person").on(
      table.personId
    )
  })
);

/** Finished imports, so that one sent again adds nothing. */
export const churchDirectoryImports = pgTable("church_directory_imports", {
  id: uuid("id").primaryKey(),
  // What it asked for (client_request.ts).
  requestHash: text("request_hash").notNull(),
  householdCount: integer("household_count").notNull(),
  personCount: integer("person_count").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});
