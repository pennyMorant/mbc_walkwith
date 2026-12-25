import {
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

import { clientRequestColumns } from "./client_request_columns.js";
import { visibilityLevels } from "./enums.js";

export const ministryGroups = pgTable(
  "ministry_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    meetingTime: text("meeting_time").notNull().default(""),
    location: text("location").notNull().default(""),
    leaderName: text("leader_name").notNull().default(""),
    visibility: text("visibility", { enum: visibilityLevels })
      .notNull()
      .default("members"),
    status: text("status", {
      enum: ["draft", "active", "paused", "archived"]
    })
      .notNull()
      .default("draft"),
    capacity: integer("capacity"),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_ministry_groups_client_request").on(
      table.clientRequestId
    ),
    statusIdx: index("idx_ministry_groups_status").on(table.status),
    visibilityIdx: index("idx_ministry_groups_visibility").on(table.visibility)
  })
);

export const groupApplications = pgTable(
  "group_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => ministryGroups.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    memberDisplayName: text("member_display_name").notNull().default(""),
    memberEmail: text("member_email").notNull().default(""),
    status: text("status", {
      enum: ["submitted", "approved", "declined", "withdrawn"]
    })
      .notNull()
      .default("submitted"),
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
    groupUpdatedIdx: index("idx_group_applications_group_updated").on(
      table.groupId,
      table.updatedAt,
      table.id
    ),
    userIdx: index("idx_group_applications_user").on(table.userId),
    statusIdx: index("idx_group_applications_status").on(table.status),
    uniqueActiveUserIdx: uniqueIndex("uq_group_applications_active_user").on(
      table.groupId,
      table.userId
    ).where(sql`${table.status} = 'submitted'`)
  })
);

export const groupMemberships = pgTable(
  "group_memberships",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => ministryGroups.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    status: text("status", { enum: ["active", "inactive", "leader"] })
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.groupId, table.userId] }),
    userIdx: index("idx_group_memberships_user").on(table.userId),
    statusIdx: index("idx_group_memberships_status").on(table.status)
  })
);

export const groupMaterialAssignments = pgTable(
  "group_material_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => ministryGroups.id, { onDelete: "cascade" }),
    materialType: text("material_type", {
      enum: ["reading_plan", "sermon_discussion_guide", "course", "manual"]
    }).notNull(),
    materialId: text("material_id").notNull(),
    title: text("title").notNull(),
    status: text("status", {
      enum: ["assigned", "in_progress", "completed", "needs_follow_up"]
    })
      .notNull()
      .default("assigned"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_group_material_assignments_client_request").on(
      table.groupId,
      table.clientRequestId
    ),
    groupIdx: index("idx_group_material_assignments_group").on(table.groupId),
    materialIdx: index("idx_group_material_assignments_material").on(
      table.materialType,
      table.materialId
    ),
    statusIdx: index("idx_group_material_assignments_status").on(table.status)
  })
);

export const groupAttendanceRecords = pgTable(
  "group_attendance_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => ministryGroups.id, { onDelete: "cascade" }),
    // Whole milliseconds: the list cursor names a row by this time.
    meetingDate: timestamp("meeting_date", {
      withTimezone: true,
      precision: 3
    }).notNull(),
    memberUserId: text("member_user_id").notNull(),
    memberDisplayName: text("member_display_name").notNull().default(""),
    status: text("status", { enum: ["present", "absent", "excused"] })
      .notNull()
      .default("present"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    groupMeetingIdx: index("idx_group_attendance_records_group_meeting").on(
      table.groupId,
      table.meetingDate,
      table.id
    ),
    uniqueMemberMeetingIdx: uniqueIndex(
      "uq_group_attendance_records_member_meeting"
    ).on(table.groupId, table.meetingDate, table.memberUserId),
    statusIdx: index("idx_group_attendance_records_status").on(table.status)
  })
);
