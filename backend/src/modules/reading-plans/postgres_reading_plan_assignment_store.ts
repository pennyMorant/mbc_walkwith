import type {
  ReadingPlanAssignment,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentStatus,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanMyAssignmentListQuery
} from "@mbc/api-contracts";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  notInArray,
  or,
  sql
} from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import {
  readingPlanAssignments,
  readingPlanDayProgress,
  readingPlans
} from "../../shared/db/schema/reading_plans.js";
import type {
  ReadingPlanAssignmentCreateInput,
  ReadingPlanAssignmentPage,
  ReadingPlanDayProgressWriteResult,
  ReadingPlanViewer
} from "./reading-plan.repository.js";
import { progressFromRow } from "./postgres_reading_plan_mappers.js";
import {
  decodeReadingPlanAssignmentCursor,
  encodeReadingPlanAssignmentCursor,
  readingPlanAssignmentKey,
  type ReadingPlanAssignmentKey
} from "./reading_plan_assignment_page.js";
import {
  isReadingPlanProgressWritable,
  resolveReadingPlanAssignmentStateAfterProgress
} from "./reading_plan_status_rules.js";

export class PostgresReadingPlanAssignmentStore {
  constructor(private readonly db: AppDb) {}

  async listAssignments(
    query: ReadingPlanAssignmentListQuery
  ): Promise<ReadingPlanAssignment[]> {
    const filters = [
      query.planId
        ? eq(readingPlanAssignments.planId, query.planId)
        : undefined,
      query.userType
        ? eq(readingPlanAssignments.userType, query.userType)
        : undefined,
      query.userId ? eq(readingPlanAssignments.userId, query.userId) : undefined,
      query.status
        ? eq(readingPlanAssignments.status, query.status)
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(readingPlanAssignments)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(readingPlanAssignments.updatedAt))
      .limit(query.limit);
    return Promise.all(rows.map((row) => this.assignmentFromRow(row)));
  }

  listAssignmentsForViewer(
    viewer: ReadingPlanViewer,
    query: ReadingPlanMyAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    return this.listAssignmentPageForViewer(viewer, query);
  }

  async getAssignmentById(
    id: string
  ): Promise<ReadingPlanAssignment | null> {
    const [row] = await this.db
      .select()
      .from(readingPlanAssignments)
      .where(eq(readingPlanAssignments.id, id))
      .limit(1);
    return row ? this.assignmentFromRow(row) : null;
  }

  async hasAssignments(planId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: readingPlanAssignments.id })
      .from(readingPlanAssignments)
      .where(eq(readingPlanAssignments.planId, planId))
      .limit(1);
    return row !== undefined;
  }

  async createAssignment(
    input: ReadingPlanAssignmentCreateInput
  ): Promise<ReadingPlanAssignment> {
    const viewer = {
      userType: input.userType,
      userId: input.userId.trim()
    };
    const existing = await this.findOpenAssignmentForViewer(
      input.planId,
      viewer
    );
    if (existing) {
      return existing;
    }
    const [attempt] = await this.db
      .select({ value: max(readingPlanAssignments.attemptNumber) })
      .from(readingPlanAssignments)
      .where(
        and(
          eq(readingPlanAssignments.planId, input.planId),
          eq(readingPlanAssignments.userType, input.userType),
          eq(readingPlanAssignments.userId, input.userId.trim())
        )
      );
    const [row] = await this.db
      .insert(readingPlanAssignments)
      .values({
        planId: input.planId,
        userType: input.userType,
        userId: input.userId.trim(),
        sourceType: input.sourceType,
        sourceId: input.sourceId ?? null,
        planTitle: input.planTitle,
        planDurationDays: input.planDurationDays,
        attemptNumber: (attempt?.value ?? 0) + 1,
        updatedAt: new Date()
      })
      .onConflictDoNothing()
      .returning();
    if (!row) {
      const concurrentAssignment = await this.findOpenAssignmentForViewer(
        input.planId,
        viewer
      );
      if (concurrentAssignment) {
        return concurrentAssignment;
      }
      throw new Error("Failed to create reading plan assignment.");
    }
    return this.assignmentFromRow(row);
  }

  async findOpenAssignmentForViewer(
    planId: string,
    viewer: ReadingPlanViewer
  ): Promise<ReadingPlanAssignment | null> {
    const [row] = await this.db
      .select()
      .from(readingPlanAssignments)
      .where(
        and(
          eq(readingPlanAssignments.planId, planId),
          eq(readingPlanAssignments.userType, viewer.userType),
          eq(readingPlanAssignments.userId, viewer.userId),
          inArray(readingPlanAssignments.status, [
            "not_started",
            "active",
            "paused"
          ])
        )
      )
      .limit(1);
    return row ? this.assignmentFromRow(row) : null;
  }

  async updateAssignmentStatus(
    assignmentId: string,
    expectedStatus: ReadingPlanAssignmentStatus,
    status: ReadingPlanAssignmentStatus
  ): Promise<ReadingPlanAssignment | null> {
    const now = new Date();
    const row = await this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(readingPlanAssignments)
        .where(eq(readingPlanAssignments.id, assignmentId))
        .for("update")
        .limit(1);
      if (!existing || existing.status !== expectedStatus) {
        return null;
      }
      const [updated] = await transaction
        .update(readingPlanAssignments)
        .set({
          status,
          startedAt:
            status === "active"
              ? (existing.startedAt ?? now)
              : existing.startedAt,
          completedAt: null,
          endedAt: status === "abandoned" ? now : null,
          updatedAt: now
        })
        .where(eq(readingPlanAssignments.id, assignmentId))
        .returning();
      return updated ?? null;
    });
    return row ? this.assignmentFromRow(row) : null;
  }

  async upsertDayProgress(
    assignmentId: string,
    dayId: string,
    input: ReadingPlanDayProgressUpdateRequest
  ): Promise<ReadingPlanDayProgressWriteResult> {
    const now = new Date();
    const completedAt = input.status === "completed" ? now : null;
    return this.db.transaction(async (transaction) => {
      const [assignment] = await transaction
        .select()
        .from(readingPlanAssignments)
        .where(eq(readingPlanAssignments.id, assignmentId))
        .for("update")
        .limit(1);
      if (!assignment) {
        return { kind: "missing" };
      }
      const [plan] = await transaction
        .select()
        .from(readingPlans)
        .where(eq(readingPlans.id, assignment.planId))
        .for("update")
        .limit(1);
      if (
        !plan ||
        !isReadingPlanProgressWritable(plan.status, assignment.status)
      ) {
        return { kind: "closed" };
      }
      const [row] = await transaction
        .insert(readingPlanDayProgress)
        .values({
          assignmentId,
          dayId,
          status: input.status,
          note: input.note.trim(),
          completedAt,
          updatedAt: now
        })
        .onConflictDoUpdate({
          target: [
            readingPlanDayProgress.assignmentId,
            readingPlanDayProgress.dayId
          ],
          set: {
            status: input.status,
            note: input.note.trim(),
            completedAt,
            updatedAt: now
          }
        })
        .returning();
      if (!row) {
        throw new Error("Failed to update reading plan day progress.");
      }
      const progressRows = await transaction
        .select({ status: readingPlanDayProgress.status })
        .from(readingPlanDayProgress)
        .where(eq(readingPlanDayProgress.assignmentId, assignmentId));
      const state = resolveReadingPlanAssignmentStateAfterProgress({
        current: {
          status: assignment.status,
          startedAt: assignment.startedAt?.toISOString() ?? null,
          completedAt: assignment.completedAt?.toISOString() ?? null,
          endedAt: assignment.endedAt?.toISOString() ?? null
        },
        durationDays: assignment.planDurationDays,
        completedDayCount: progressRows.filter(
          (item) => item.status === "completed"
        ).length,
        now: now.toISOString()
      });
      await transaction
        .update(readingPlanAssignments)
        .set({
          status: state.status,
          startedAt: state.startedAt ? new Date(state.startedAt) : null,
          completedAt: state.completedAt ? new Date(state.completedAt) : null,
          endedAt: state.endedAt ? new Date(state.endedAt) : null,
          updatedAt: now
        })
        .where(eq(readingPlanAssignments.id, assignmentId));
      return { kind: "updated", progress: progressFromRow(row) };
    });
  }

  private async assignmentFromRow(
    row: typeof readingPlanAssignments.$inferSelect
  ): Promise<ReadingPlanAssignment> {
    return {
      id: row.id,
      planId: row.planId,
      planTitle: row.planTitle,
      planDurationDays: row.planDurationDays,
      attemptNumber: row.attemptNumber,
      userType: row.userType,
      userId: row.userId,
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      status: row.status,
      startedAt: row.startedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
      endedAt: row.endedAt?.toISOString() ?? null,
      progress: await this.progressForAssignment(row.id),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    };
  }

  // Open plans first, then by end time, update time and id, all newest
  // first (reading_plan_assignment_page.ts); the cursor names the last plan.
  private async listAssignmentPageForViewer(
    viewer: ReadingPlanViewer,
    input: ReadingPlanMyAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    const openStatuses: ReadingPlanAssignmentStatus[] = [
      "not_started",
      "active",
      "paused"
    ];
    const scopeFilter =
      input.scope === "active"
        ? inArray(readingPlanAssignments.status, openStatuses)
        : input.scope === "history"
          ? notInArray(readingPlanAssignments.status, openStatuses)
          : undefined;
    const rows = await this.db
      .select()
      .from(readingPlanAssignments)
      .where(
        and(
          eq(readingPlanAssignments.userType, viewer.userType),
          eq(readingPlanAssignments.userId, viewer.userId),
          scopeFilter,
          input.cursor
            ? afterAssignmentCursor(
                decodeReadingPlanAssignmentCursor(input.cursor)
              )
            : undefined
        )
      )
      .orderBy(
        sql`${readingPlanAssignments.endedAt} desc nulls first`,
        desc(readingPlanAssignments.updatedAt),
        desc(readingPlanAssignments.id)
      )
      .limit(input.limit + 1);
    const pageRows = rows.slice(0, input.limit);
    const last = pageRows.at(-1);
    return {
      items: await Promise.all(
        pageRows.map((row) => this.assignmentFromRow(row))
      ),
      nextCursor:
        rows.length > input.limit && last
          ? encodeReadingPlanAssignmentCursor(readingPlanAssignmentKey(last))
          : null
    };
  }

  private async progressForAssignment(assignmentId: string) {
    const rows = await this.db
      .select()
      .from(readingPlanDayProgress)
      .where(eq(readingPlanDayProgress.assignmentId, assignmentId));
    return rows.map(progressFromRow);
  }
}

/**
 * The plans after [cursor] in the viewer's list: after an open plan, the
 * open plans changed earlier (or at once with a smaller id) and every ended
 * plan; after an ended plan, the plans that ended earlier, or at once and
 * changed earlier, or at once with a smaller id. The id compares as text in
 * byte order, the uuid column's order.
 */
function afterAssignmentCursor(cursor: ReadingPlanAssignmentKey) {
  const updatedAt = new Date(cursor.updatedAt);
  const changedBefore = or(
    lt(readingPlanAssignments.updatedAt, updatedAt),
    and(
      eq(readingPlanAssignments.updatedAt, updatedAt),
      sql`${readingPlanAssignments.id}::text collate "C" < ${cursor.id}`
    )
  );
  if (cursor.endedAt === null) {
    return or(
      and(isNull(readingPlanAssignments.endedAt), changedBefore),
      isNotNull(readingPlanAssignments.endedAt)
    );
  }
  const endedAt = new Date(cursor.endedAt);
  return or(
    lt(readingPlanAssignments.endedAt, endedAt),
    and(eq(readingPlanAssignments.endedAt, endedAt), changedBefore)
  );
}
