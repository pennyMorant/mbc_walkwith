import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { clientRequestColumns } from "./client_request_columns.js";

export const servingTeams = pgTable(
  "serving_teams",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", { enum: ["active", "paused", "archived"] })
      .notNull()
      .default("active"),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_serving_teams_client_request").on(
      table.clientRequestId
    ),
    statusIdx: index("idx_serving_teams_status").on(table.status)
  })
);

export const servingRoles = pgTable(
  "serving_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => servingTeams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", { enum: ["active", "paused", "archived"] })
      .notNull()
      .default("active"),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_serving_roles_client_request").on(
      table.clientRequestId
    ),
    teamIdx: index("idx_serving_roles_team").on(table.teamId),
    statusIdx: index("idx_serving_roles_status").on(table.status)
  })
);

export const servingAssignments = pgTable(
  "serving_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => servingTeams.id, { onDelete: "restrict" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => servingRoles.id, { onDelete: "restrict" }),
    userId: text("user_id").notNull(),
    memberDisplayName: text("member_display_name").notNull().default(""),
    memberEmail: text("member_email").notNull().default(""),
    title: text("title").notNull(),
    // Whole milliseconds: the list cursor names a row by this time.
    startsAt: timestamp("starts_at", {
      withTimezone: true,
      precision: 3
    }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    location: text("location").notNull().default(""),
    status: text("status", {
      enum: [
        "scheduled",
        "confirmed",
        "declined",
        "swap_requested",
        "covered",
        "cancelled"
      ]
    })
      .notNull()
      .default("scheduled"),
    note: text("note").notNull().default(""),
    responseNote: text("response_note").notNull().default(""),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_serving_assignments_client_request").on(
      table.clientRequestId
    ),
    startsIdx: index("idx_serving_assignments_starts").on(
      table.startsAt,
      table.id
    ),
    userIdx: index("idx_serving_assignments_user").on(
      table.userId,
      table.startsAt,
      table.id
    ),
    statusIdx: index("idx_serving_assignments_status").on(table.status),
    teamIdx: index("idx_serving_assignments_team").on(table.teamId)
  })
);

export const servingAvailabilityRecords = pgTable(
  "serving_availability_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    // Whole milliseconds: the list cursor names a row by this time.
    startsAt: timestamp("starts_at", {
      withTimezone: true,
      precision: 3
    }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: text("status", {
      enum: ["available", "unavailable", "preferred"]
    }).notNull(),
    note: text("note").notNull().default(""),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_serving_availability_records_client_request").on(
      table.userId,
      table.clientRequestId
    ),
    startsIdx: index("idx_serving_availability_starts").on(
      table.startsAt,
      table.id
    ),
    userTimeIdx: index("idx_serving_availability_user_time").on(
      table.userId,
      table.startsAt,
      table.id
    ),
    statusIdx: index("idx_serving_availability_status").on(table.status)
  })
);

export const servingCheckIns = pgTable(
  "serving_check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => servingAssignments.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    status: text("status", {
      enum: ["pending", "checked_in", "missed"]
    })
      .notNull()
      .default("pending"),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    updatedIdx: index("idx_serving_check_ins_updated").on(
      table.updatedAt,
      table.id
    ),
    assignmentIdx: uniqueIndex("uq_serving_check_ins_assignment").on(
      table.assignmentId
    ),
    userUpdatedIdx: index("idx_serving_check_ins_user_updated").on(
      table.userId,
      table.updatedAt,
      table.id
    ),
    statusIdx: index("idx_serving_check_ins_status").on(table.status)
  })
);
