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

export const readingPlans = pgTable(
  "reading_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", {
      enum: ["draft", "published", "paused", "archived"]
    })
      .notNull()
      .default("draft"),
    visibility: text("visibility", { enum: ["public", "members"] })
      .notNull()
      .default("public"),
    locale: text("locale").notNull().default("zh-Hans"),
    durationDays: integer("duration_days").notNull().default(1),
    // The clientRequestId of the admin request that created this plan, and
    // a hash of what it asked for (client_request.ts).
    clientRequestId: uuid("client_request_id").notNull(),
    clientRequestHash: text("client_request_hash").notNull(),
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
    clientRequestIdx: uniqueIndex("uq_reading_plans_client_request").on(
      table.clientRequestId
    ),
    statusIdx: index("idx_reading_plans_status").on(table.status),
    visibilityIdx: index("idx_reading_plans_visibility").on(table.visibility),
    localeIdx: index("idx_reading_plans_locale").on(table.locale)
  })
);

export const readingPlanDays = pgTable(
  "reading_plan_days",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => readingPlans.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    title: text("title").notNull().default(""),
    description: text("description").notNull().default(""),
    references: jsonb("references").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    planDayIdx: uniqueIndex("idx_reading_plan_days_plan_day").on(
      table.planId,
      table.dayNumber
    )
  })
);

export const readingPlanAssignments = pgTable(
  "reading_plan_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => readingPlans.id, { onDelete: "restrict" }),
    userType: text("user_type", { enum: ["member", "external"] }).notNull(),
    userId: text("user_id").notNull(),
    sourceType: text("source_type", {
      enum: ["self", "admin", "group", "course", "discipleship"]
    })
      .notNull()
      .default("self"),
    sourceId: text("source_id"),
    planTitle: text("plan_title").notNull().default(""),
    planDurationDays: integer("plan_duration_days").notNull().default(1),
    attemptNumber: integer("attempt_number").notNull().default(1),
    status: text("status", {
      enum: ["not_started", "active", "completed", "paused", "abandoned"]
    })
      .notNull()
      .default("not_started"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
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
    planUserAttemptIdx: uniqueIndex(
      "idx_reading_plan_assignments_plan_user_attempt"
    ).on(
      table.planId,
      table.userType,
      table.userId,
      table.attemptNumber
    ),
    openPlanUserIdx: uniqueIndex(
      "idx_reading_plan_assignments_open_plan_user"
    )
      .on(table.planId, table.userType, table.userId)
      .where(
        sql`${table.status} in ('not_started', 'active', 'paused')`
      ),
    userEndedAtIdx: index("idx_reading_plan_assignments_user_ended_at").on(
      table.userType,
      table.userId,
      table.endedAt
    ),
    userIdx: index("idx_reading_plan_assignments_user").on(
      table.userType,
      table.userId
    ),
    statusIdx: index("idx_reading_plan_assignments_status").on(table.status),
    updatedAtIdx: index("idx_reading_plan_assignments_updated_at").on(
      table.updatedAt,
      table.id
    ),
    planUpdatedAtIdx: index("idx_reading_plan_assignments_plan_updated_at").on(
      table.planId,
      table.updatedAt,
      table.id
    )
  })
);

export const readingPlanDayProgress = pgTable(
  "reading_plan_day_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => readingPlanAssignments.id, { onDelete: "cascade" }),
    dayId: uuid("day_id")
      .notNull()
      .references(() => readingPlanDays.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["available", "completed", "missed"] })
      .notNull()
      .default("available"),
    note: text("note").notNull().default(""),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    assignmentDayIdx: uniqueIndex(
      "idx_reading_plan_day_progress_assignment_day"
    ).on(table.assignmentId, table.dayId),
    statusIdx: index("idx_reading_plan_day_progress_status").on(table.status)
  })
);
