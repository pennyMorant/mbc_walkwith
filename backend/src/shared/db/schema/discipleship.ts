import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";

import { adminUsers } from "./admin.js";
import { clientRequestColumns } from "./client_request_columns.js";

export const discipleshipJourneys = pgTable(
  "discipleship_journeys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", {
      enum: ["draft", "active", "paused", "archived"]
    })
      .notNull()
      .default("draft"),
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
    clientRequestIdx: uniqueIndex("uq_discipleship_journeys_client_request").on(
      table.clientRequestId
    ),
    statusIdx: index("idx_discipleship_journeys_status").on(table.status)
  })
);

export const discipleshipStages = pgTable(
  "discipleship_stages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journeyId: uuid("journey_id")
      .notNull()
      .references(() => discipleshipJourneys.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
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
    clientRequestIdx: uniqueIndex("uq_discipleship_stages_client_request").on(
      table.journeyId,
      table.clientRequestId
    ),
    journeyPositionIdx: index("idx_discipleship_stages_journey_position").on(
      table.journeyId,
      table.position
    )
  })
);

export const discipleshipTasks = pgTable(
  "discipleship_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journeyId: uuid("journey_id")
      .notNull()
      .references(() => discipleshipJourneys.id, { onDelete: "cascade" }),
    stageId: uuid("stage_id").references(() => discipleshipStages.id, {
      onDelete: "set null"
    }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    referenceType: text("reference_type", {
      enum: [
        "reading_plan",
        "sermon",
        "sermon_discussion_guide",
        "course",
        "group_application",
        "serving_assignment",
        "event_registration",
        "care_request",
        "manual_review"
      ]
    }).notNull(),
    referenceId: text("reference_id").notNull().default(""),
    required: boolean("required").notNull().default(true),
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
    clientRequestIdx: uniqueIndex("uq_discipleship_tasks_client_request").on(
      table.journeyId,
      table.clientRequestId
    ),
    journeyPositionIdx: index("idx_discipleship_tasks_journey_position").on(
      table.journeyId,
      table.position
    ),
    stageIdx: index("idx_discipleship_tasks_stage").on(table.stageId)
  })
);

export const discipleshipAssignments = pgTable(
  "discipleship_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    journeyId: uuid("journey_id")
      .notNull()
      .references(() => discipleshipJourneys.id, { onDelete: "restrict" }),
    userId: text("user_id").notNull(),
    sourceType: text("source_type", { enum: ["member", "newcomer"] })
      .notNull()
      .default("member"),
    sourceId: text("source_id"),
    assigneeAdminUserId: uuid("assignee_admin_user_id").references(
      () => adminUsers.id,
      { onDelete: "set null" }
    ),
    assigneeName: text("assignee_name").notNull().default(""),
    status: text("status", {
      enum: [
        "not_started",
        "in_progress",
        "blocked",
        "completed",
        "paused",
        "cancelled"
      ]
    })
      .notNull()
      .default("not_started"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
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
    clientRequestIdx: uniqueIndex("uq_discipleship_assignments_client_request").on(
      table.clientRequestId
    ),
    updatedIdx: index("idx_discipleship_assignments_updated").on(
      table.updatedAt,
      table.id
    ),
    userUpdatedIdx: index("idx_discipleship_assignments_user_updated").on(
      table.userId,
      table.updatedAt,
      table.id
    ),
    journeyIdx: index("idx_discipleship_assignments_journey").on(
      table.journeyId
    ),
    statusIdx: index("idx_discipleship_assignments_status").on(table.status)
  })
);

export const discipleshipTaskProgress = pgTable(
  "discipleship_task_progress",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => discipleshipAssignments.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => discipleshipTasks.id, { onDelete: "cascade" }),
    status: text("status", {
      enum: [
        "locked",
        "available",
        "in_progress",
        "completed",
        "skipped",
        "needs_review"
      ]
    })
      .notNull()
      .default("available"),
    note: text("note").notNull().default(""),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    assignmentIdx: index("idx_discipleship_task_progress_assignment").on(
      table.assignmentId
    ),
    taskIdx: index("idx_discipleship_task_progress_task").on(table.taskId),
    uniqueAssignmentTaskIdx: uniqueIndex(
      "uq_discipleship_task_progress_assignment_task"
    ).on(table.assignmentId, table.taskId)
  })
);
