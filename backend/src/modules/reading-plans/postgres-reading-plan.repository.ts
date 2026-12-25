import type {
  ReadingPlan,
  ReadingPlanAssignment,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentStatus,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanDay,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanListQuery,
  ReadingPlanMyAssignmentListQuery,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type {
  AppDb,
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  readingPlanDays,
  readingPlans
} from "../../shared/db/schema/reading_plans.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  ReadingPlanAssignmentPage,
  ReadingPlanDayProgressWriteResult,
  ReadingPlanDraft,
  ReadingPlanRepository,
  ReadingPlanStructure,
  ReadingPlanStructureValidator,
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

  async listPlans(query: ReadingPlanListQuery): Promise<ListPage<ReadingPlan>> {
    const filters = [
      query.status ? eq(readingPlans.status, query.status) : undefined,
      query.visibility
        ? eq(readingPlans.visibility, query.visibility)
        : undefined,
      query.locale ? eq(readingPlans.locale, query.locale) : undefined,
      query.query
        ? or(
            containsText(readingPlans.title, query.query),
            containsText(readingPlans.description, query.query)
          )
        : undefined,
      afterListCursor(
        readingPlans.updatedAt,
        readingPlans.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(readingPlans)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(readingPlans.updatedAt), desc(readingPlans.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      planFromRow
    );
  }

  async getPlanById(id: string): Promise<ReadingPlan | null> {
    const [row] = await this.db
      .select()
      .from(readingPlans)
      .where(eq(readingPlans.id, id))
      .limit(1);
    return row ? planFromRow(row) : null;
  }

  async createPlan(
    draft: ReadingPlanDraft,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ClientRequestResult<ReadingPlan>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's plan once it commits.
      await lockClientRequest(
        transaction,
        "reading_plan.create",
        clientRequest.id
      );
      const [earlier] = await transaction
        .select()
        .from(readingPlans)
        .where(eq(readingPlans.clientRequestId, clientRequest.id))
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: planFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      const [row] = await transaction
        .insert(readingPlans)
        .values({
          ...draft,
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash,
          updatedAt: new Date()
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create reading plan.");
      }
      const plan = planFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(plan));
      return { status: "created" as const, value: plan };
    });
  }

  async updatePlan(
    id: string,
    input: ReadingPlanUpdateRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ReadingPlan | null> {
    return this.db.transaction(async (transaction) => {
      const structure = await this.lockStructure(transaction, id);
      if (!structure) {
        return null;
      }
      validate(structure);
      const existing = structure.plan;
      const [row] = await transaction
        .update(readingPlans)
        .set({
          title:
            input.title === undefined ? existing.title : input.title.trim(),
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
      if (!row) {
        throw new Error("Reading plan update returned no row.");
      }
      const plan = planFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(plan));
      return plan;
    });
  }

  listDays(planId: string): Promise<ReadingPlanDay[]> {
    return selectDays(this.db, planId);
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
    input: ReadingPlanDayUpsertRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlanDay>
  ): Promise<ReadingPlanDay | null> {
    return this.db.transaction(async (transaction) => {
      const structure = await this.lockStructure(transaction, planId);
      if (!structure) {
        return null;
      }
      validate(structure);
      const now = new Date();
      const [row] = await transaction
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
      const day = dayFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(day));
      return day;
    });
  }

  // The plan's lock holds back other changes to its structure and new
  // assignments (which take a shared lock) until this change commits.
  private async lockStructure(
    transaction: AppTransaction,
    planId: string
  ): Promise<ReadingPlanStructure | null> {
    const [row] = await transaction
      .select()
      .from(readingPlans)
      .where(eq(readingPlans.id, planId))
      .for("update");
    if (!row) {
      return null;
    }
    return {
      plan: planFromRow(row),
      days: await selectDays(transaction, planId),
      hasAssignments: await this.assignments.hasAssignments(
        transaction,
        planId
      )
    };
  }

  listAssignments(
    query: ReadingPlanAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    return this.assignments.listAssignments(query);
  }

  listAssignmentsForViewer(
    viewer: ReadingPlanViewer,
    query: ReadingPlanMyAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    return this.assignments.listAssignmentsForViewer(viewer, query);
  }

  getAssignmentById(id: string): Promise<ReadingPlanAssignment | null> {
    return this.assignments.getAssignmentById(id);
  }

  createAssignment(
    input: ReadingPlanAssignmentCreateRequest,
    validate: (plan: ReadingPlan) => void,
    audit: AuditLogBuilder<ReadingPlanAssignment> | null
  ): Promise<ReadingPlanAssignment | null> {
    return this.assignments.createAssignment(input, validate, audit);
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

async function selectDays(
  db: AppDbOrTransaction,
  planId: string
): Promise<ReadingPlanDay[]> {
  const rows = await db
    .select()
    .from(readingPlanDays)
    .where(eq(readingPlanDays.planId, planId))
    .orderBy(readingPlanDays.dayNumber);
  return rows.map(dayFromRow);
}
