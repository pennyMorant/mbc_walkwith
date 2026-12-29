import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { clientRequestColumns } from "./client_request_columns.js";
import { visibilityLevels } from "./enums.js";

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    teacherName: text("teacher_name").notNull().default(""),
    location: text("location").notNull().default(""),
    scheduleText: text("schedule_text").notNull().default(""),
    visibility: text("visibility", { enum: visibilityLevels })
      .notNull()
      .default("members"),
    status: text("status", {
      enum: ["draft", "open", "closed", "in_progress", "completed", "archived"]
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
    clientRequestIdx: uniqueIndex("uq_courses_client_request").on(
      table.clientRequestId
    ),
    statusIdx: index("idx_courses_status").on(table.status),
    visibilityIdx: index("idx_courses_visibility").on(table.visibility)
  })
);

export const courseLessons = pgTable(
  "course_lessons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    status: text("status", { enum: ["scheduled", "published", "completed"] })
      .notNull()
      .default("scheduled"),
    position: integer("position").notNull().default(0),
    ...clientRequestColumns(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    clientRequestIdx: uniqueIndex("uq_course_lessons_client_request").on(
      table.courseId,
      table.clientRequestId
    ),
    coursePositionIdx: index("idx_course_lessons_course_position").on(
      table.courseId,
      table.position
    ),
    statusIdx: index("idx_course_lessons_status").on(table.status)
  })
);

export const courseEnrollments = pgTable(
  "course_enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    memberDisplayName: text("member_display_name").notNull().default(""),
    memberEmail: text("member_email").notNull().default(""),
    status: text("status", {
      enum: ["submitted", "enrolled", "waitlisted", "cancelled", "completed"]
    })
      .notNull()
      .default("enrolled"),
    note: text("note").notNull().default(""),
    completedLessonCount: integer("completed_lesson_count")
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Whole milliseconds: the list cursor names a row by this time.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    courseUpdatedIdx: index("idx_course_enrollments_course_updated").on(
      table.courseId,
      table.updatedAt,
      table.id
    ),
    userIdx: index("idx_course_enrollments_user").on(table.userId),
    statusIdx: index("idx_course_enrollments_status").on(table.status),
    uniqueActiveUserIdx: uniqueIndex("uq_course_enrollments_active_user").on(
      table.courseId,
      table.userId
    ).where(sql`${table.status} in ('submitted', 'enrolled', 'waitlisted')`)
  })
);
