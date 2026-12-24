import type {
  ReadingPlan,
  ReadingPlanAssignment,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentScope,
  ReadingPlanAssignmentStatus,
  ReadingPlanCreateRequest,
  ReadingPlanDay,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanListQuery,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, ilike, or } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import {
  readingPlanDays,
  readingPlans
} from "../../shared/db/schema/reading_plans.js";
import type {
  ReadingPlanAssignmentCreateInput,
  ReadingPlanAssignmentPage,
  ReadingPlanDayProgressWriteResult,
  ReadingPlanRepository,
  ReadingPlanViewer
} from "./reading-plan.repository.js";
import { PostgresReadingPlanAssignmentStore } from "./postgres_reading_plan_assignment_store.js";
import { dayFromRow, planFromRow } from "./postgres_reading_plan_mappers.js";

export class PostgresReadingPlanRepository
  implements ReadingPlanRepository
{
  private readonly assignments: PostgresReadingPlanAssignmentStore;

  constructor(private readonly db: AppDb) {
    this.assignments = new PostgresReadingPlanAssignmentStore(db);
  }

  async listPlans(query: ReadingPlanListQuery): Promise<ReadingPlan[]> {
    const filters = [
      query.status ? eq(readingPlans.status, query.status) : undefined,
      query.visibility
        ? eq(readingPlans.visibility, query.visibility)
        : undefined,
      query.locale ? eq(readingPlans.locale, query.locale) : undefined,
      query.query
        ? or(
            ilike(readingPlans.title, `%${query.query}%`),
            ilike(readingPlans.description, `%${query.query}%`)
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(readingPlans)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(readingPlans.updatedAt))
      .limit(query.limit);
    return rows.map(planFromRow);
  }

  async getPlanById(id: string): Promise<ReadingPlan | null> {
    const [row] = await this.db
      .select()
      .from(readingPlans)
      .where(eq(readingPlans.id, id))
      .limit(1);
    return row ? planFromRow(row) : null;
  }

  async createPlan(input: ReadingPlanCreateRequest): Promise<ReadingPlan> {
    const [row] = await this.db
      .insert(readingPlans)
      .values({
        title: input.title.trim(),
        description: input.description.trim(),
        status: input.status,
        visibility: input.visibility,
        locale: input.locale.trim(),
        durationDays: input.durationDays,
        updatedAt: new Date()
      })
      .returning();
    if (!row) {
      throw new Error("Failed to create reading plan.");
    }
    return planFromRow(row);
  }

  async updatePlan(
    id: string,
    input: ReadingPlanUpdateRequest
  ): Promise<ReadingPlan | null> {
    const existing = await this.getPlanById(id);
    if (!existing) {
      return null;
    }
    const [row] = await this.db
      .update(readingPlans)
      .set({
        title: input.title === undefined ? existing.title : input.title.trim(),
        description:
          input.description === undefined
            ? existing.description
            : input.description.trim(),
        status: input.status ?? existing.status,
        visibility: input.visibility ?? existing.visibility,
        locale:
          input.locale === undefined ? existing.locale : input.locale.trim(),
        durationDays: input.durationDays ?? existing.durationDays,
        updatedAt: new Date()
      })
      .where(eq(readingPlans.id, id))
      .returning();
    return row ? planFromRow(row) : null;
  }

  async listDays(planId: string): Promise<ReadingPlanDay[]> {
    const rows = await this.db
      .select()
      .from(readingPlanDays)
      .where(eq(readingPlanDays.planId, planId))
      .orderBy(readingPlanDays.dayNumber);
    return rows.map(dayFromRow);
  }

  async getDayById(dayId: string): Promise<ReadingPlanDay | null> {
    const [row] = await this.db
      .select()
      .from(readingPlanDays)
      .where(eq(readingPlanDays.id, dayId))
      .limit(1);
    return row ? dayFromRow(row) : null;
  }

  async upsertDay(
    planId: string,
    input: ReadingPlanDayUpsertRequest
  ): Promise<ReadingPlanDay> {
    const now = new Date();
    const [row] = await this.db
      .insert(readingPlanDays)
      .values({
        planId,
        dayNumber: input.dayNumber,
        title: input.title.trim(),
        description: input.description.trim(),
        references: input.references,
        updatedAt: now
      })
      .onConflictDoUpdate({
        target: [readingPlanDays.planId, readingPlanDays.dayNumber],
        set: {
          title: input.title.trim(),
          description: input.description.trim(),
          references: input.references,
          updatedAt: now
        }
      })
      .returning();
    if (!row) {
      throw new Error("Failed to upsert reading plan day.");
    }
    return dayFromRow(row);
  }

  listAssignments(
    query: ReadingPlanAssignmentListQuery
  ): Promise<ReadingPlanAssignment[]> {
    return this.assignments.listAssignments(query);
  }

  listAssignmentsForViewer(
    viewer: ReadingPlanViewer,
    input: {
      scope: ReadingPlanAssignmentScope;
      limit: number;
      cursor: number;
    }
  ): Promise<ReadingPlanAssignmentPage> {
    return this.assignments.listAssignmentsForViewer(viewer, input);
  }

  getAssignmentById(id: string): Promise<ReadingPlanAssignment | null> {
    return this.assignments.getAssignmentById(id);
  }

  hasAssignments(planId: string): Promise<boolean> {
    return this.assignments.hasAssignments(planId);
  }

  createAssignment(
    input: ReadingPlanAssignmentCreateInput
  ): Promise<ReadingPlanAssignment> {
    return this.assignments.createAssignment(input);
  }

  findOpenAssignmentForViewer(
    planId: string,
    viewer: ReadingPlanViewer
  ): Promise<ReadingPlanAssignment | null> {
    return this.assignments.findOpenAssignmentForViewer(planId, viewer);
  }

  updateAssignmentStatus(
    assignmentId: string,
    expectedStatus: ReadingPlanAssignmentStatus,
    status: ReadingPlanAssignmentStatus
  ): Promise<ReadingPlanAssignment | null> {
    return this.assignments.updateAssignmentStatus(
      assignmentId,
      expectedStatus,
      status
    );
  }

  upsertDayProgress(
    assignmentId: string,
    dayId: string,
    input: ReadingPlanDayProgressUpdateRequest
  ): Promise<ReadingPlanDayProgressWriteResult> {
    return this.assignments.upsertDayProgress(assignmentId, dayId, input);
  }
}
