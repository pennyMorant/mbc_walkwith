import type {
  DiscipleshipAssignment,
  DiscipleshipAssignmentListQuery,
  DiscipleshipJourney,
  DiscipleshipJourneyListQuery,
  DiscipleshipJourneyUpdateRequest,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskProgress,
  DiscipleshipTaskProgressUpdateRequest
} from "@mbc/api-contracts";
import { and, asc, count, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb, AppDbOrTransaction } from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  discipleshipAssignments,
  discipleshipJourneys,
  discipleshipStages,
  discipleshipTaskProgress,
  discipleshipTasks
} from "../../shared/db/schema/discipleship.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { DiscipleshipRepository } from "./discipleship.repository.js";
import type {
  AssignmentCreateRecord,
  JourneyCreateRecord,
  StageCreateRecord,
  TaskCreateRecord
} from "./discipleship_client_request.js";
import { resolveAssignmentStateAfterProgress } from "./discipleship_status_rules.js";

export class PostgresDiscipleshipRepository
  implements DiscipleshipRepository
{
  constructor(private readonly db: AppDb) {}

  async listJourneys(
    query: DiscipleshipJourneyListQuery
  ): Promise<ListPage<DiscipleshipJourney>> {
    const filters = [
      query.status ? eq(discipleshipJourneys.status, query.status) : undefined,
      query.query
        ? or(
            containsText(discipleshipJourneys.title, query.query),
            containsText(discipleshipJourneys.description, query.query)
          )
        : undefined,
      afterListCursor(
        discipleshipJourneys.updatedAt,
        discipleshipJourneys.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(discipleshipJourneys)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(discipleshipJourneys.updatedAt), desc(discipleshipJourneys.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      journeyFromRow
    );
  }

  async getJourneyById(id: string): Promise<DiscipleshipJourney | null> {
    const [row] = await this.db
      .select()
      .from(discipleshipJourneys)
      .where(eq(discipleshipJourneys.id, id))
      .limit(1);
    return row ? journeyFromRow(row) : null;
  }

  async createJourney(
    input: JourneyCreateRecord,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<ClientRequestResult<DiscipleshipJourney>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: discipleshipJourneys,
        request: clientRequest,
        toRecord: journeyFromRow,
        create: async (requestValues) => {
          const [row] = await transaction
            .insert(discipleshipJourneys)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create discipleship journey.");
          }
          const created = journeyFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(created));
          return created;
        }
      })
    );
  }

  async updateJourney(
    id: string,
    input: DiscipleshipJourneyUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney | null> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .update(discipleshipJourneys)
        .set({
          title: input.title?.trim(),
          description: input.description?.trim(),
          status: input.status,
          updatedAt: new Date()
        })
        .where(eq(discipleshipJourneys.id, id))
        .returning();
      if (!row) {
        return null;
      }
      const journey = journeyFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(journey));
      return journey;
    });
  }

  async createStage(
    journeyId: string,
    input: StageCreateRecord,
    audit: AuditLogBuilder<DiscipleshipStage>
  ): Promise<ClientRequestResult<DiscipleshipStage>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: discipleshipStages,
        within: eq(discipleshipStages.journeyId, journeyId),
        request: clientRequest,
        toRecord: stageFromRow,
        create: async (requestValues) => {
          const [row] = await transaction
            .insert(discipleshipStages)
            .values({
              ...details,
              ...requestValues,
              journeyId,
              updatedAt: new Date()
            })
            .returning();
          if (!row) {
            throw new Error("Failed to create discipleship stage.");
          }
          const created = stageFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(created));
          return created;
        }
      })
    );
  }

  async getStageById(id: string): Promise<DiscipleshipStage | null> {
    const [row] = await this.db
      .select()
      .from(discipleshipStages)
      .where(eq(discipleshipStages.id, id))
      .limit(1);
    return row ? stageFromRow(row) : null;
  }

  async listStagesForJourney(journeyId: string): Promise<DiscipleshipStage[]> {
    const rows = await this.db
      .select()
      .from(discipleshipStages)
      .where(eq(discipleshipStages.journeyId, journeyId))
      .orderBy(
        asc(discipleshipStages.position),
        asc(discipleshipStages.createdAt),
        asc(discipleshipStages.id)
      );
    return rows.map(stageFromRow);
  }

  async createTask(
    journeyId: string,
    input: TaskCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<DiscipleshipTask>
  ): Promise<ClientRequestResult<DiscipleshipTask>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: discipleshipTasks,
        within: eq(discipleshipTasks.journeyId, journeyId),
        request: clientRequest,
        toRecord: taskFromRow,
        create: async (requestValues) => {
          requireAllowed();
          const [row] = await transaction
            .insert(discipleshipTasks)
            .values({
              ...details,
              ...requestValues,
              journeyId,
              updatedAt: new Date()
            })
            .returning();
          if (!row) {
            throw new Error("Failed to create discipleship task.");
          }
          const created = taskFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(created));
          return created;
        }
      })
    );
  }

  async getTaskById(id: string): Promise<DiscipleshipTask | null> {
    const [row] = await this.db
      .select()
      .from(discipleshipTasks)
      .where(eq(discipleshipTasks.id, id))
      .limit(1);
    return row ? taskFromRow(row) : null;
  }

  async listTasksForJourney(journeyId: string): Promise<DiscipleshipTask[]> {
    const rows = await this.db
      .select()
      .from(discipleshipTasks)
      .where(eq(discipleshipTasks.journeyId, journeyId))
      .orderBy(
        asc(discipleshipTasks.position),
        asc(discipleshipTasks.createdAt),
        asc(discipleshipTasks.id)
      );
    return rows.map(taskFromRow);
  }

  async listAssignments(
    query: DiscipleshipAssignmentListQuery
  ): Promise<ListPage<DiscipleshipAssignment>> {
    const filters = [
      query.status
        ? eq(discipleshipAssignments.status, query.status)
        : undefined,
      query.userId ? eq(discipleshipAssignments.userId, query.userId) : undefined,
      query.journeyId
        ? eq(discipleshipAssignments.journeyId, query.journeyId)
        : undefined,
      afterListCursor(
        discipleshipAssignments.updatedAt,
        discipleshipAssignments.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(discipleshipAssignments)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(discipleshipAssignments.updatedAt), desc(discipleshipAssignments.id))
      .limit(query.limit + 1);
    const page = listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      (row) => row
    );
    return {
      items: await Promise.all(
        page.items.map((row) => assignmentFromRow(this.db, row))
      ),
      nextCursor: page.nextCursor
    };
  }

  async getAssignmentById(
    id: string
  ): Promise<DiscipleshipAssignment | null> {
    const [row] = await this.db
      .select()
      .from(discipleshipAssignments)
      .where(eq(discipleshipAssignments.id, id))
      .limit(1);
    return row ? assignmentFromRow(this.db, row) : null;
  }

  async createAssignment(
    input: AssignmentCreateRecord,
    requireAssignable: (journey: DiscipleshipJourney | null) => void,
    audit: AuditLogBuilder<DiscipleshipAssignment>
  ): Promise<ClientRequestResult<DiscipleshipAssignment>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: discipleshipAssignments,
        request: clientRequest,
        toRecord: (row) => assignmentFromRow(transaction, row),
        create: async (requestValues) => {
          // Held until commit, so the journey cannot be paused in between;
          // assignments of the same journey do not wait for each other.
          const [journey] = await transaction
            .select()
            .from(discipleshipJourneys)
            .where(eq(discipleshipJourneys.id, details.journeyId))
            .for("share");
          requireAssignable(journey ? journeyFromRow(journey) : null);
          const [row] = await transaction
            .insert(discipleshipAssignments)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create discipleship assignment.");
          }
          const created = await assignmentFromRow(transaction, row);
          await new PostgresAuditRepository(transaction).record(audit(created));
          return created;
        }
      })
    );
  }

  async upsertTaskProgress(
    assignmentId: string,
    taskId: string,
    input: DiscipleshipTaskProgressUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipTaskProgress>
  ): Promise<DiscipleshipTaskProgress | null> {
    return this.db.transaction(async (transaction) => {
      // Updates of one assignment take turns, so each derives the status
      // from every task the earlier ones completed.
      const [locked] = await transaction
        .select()
        .from(discipleshipAssignments)
        .where(eq(discipleshipAssignments.id, assignmentId))
        .for("update");
      if (!locked) {
        return null;
      }
      const now = new Date();
      const values = {
        status: input.status,
        note: input.note.trim(),
        completedAt: input.status === "completed" ? now : null,
        updatedAt: now
      };
      const [row] = await transaction
        .insert(discipleshipTaskProgress)
        .values({ assignmentId, taskId, ...values })
        .onConflictDoUpdate({
          target: [
            discipleshipTaskProgress.assignmentId,
            discipleshipTaskProgress.taskId
          ],
          set: values
        })
        .returning();
      if (!row) {
        throw new Error("Failed to update discipleship task progress.");
      }
      const assignment = await assignmentFromRow(transaction, locked);
      const state = resolveAssignmentStateAfterProgress({
        current: {
          status: assignment.status,
          startedAt: assignment.startedAt,
          completedAt: assignment.completedAt
        },
        taskTotalCount: assignment.taskTotalCount,
        completedTaskCount: assignment.completedTaskCount,
        now: now.toISOString()
      });
      await transaction
        .update(discipleshipAssignments)
        .set({
          status: state.status,
          startedAt: state.startedAt ? new Date(state.startedAt) : null,
          completedAt: state.completedAt ? new Date(state.completedAt) : null,
          updatedAt: now
        })
        .where(eq(discipleshipAssignments.id, assignmentId));
      const progress = progressFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(progress));
      return progress;
    });
  }
}

/** Reads the counts through db: the caller's transaction when it has one. */
async function assignmentFromRow(
  db: AppDbOrTransaction,
  row: typeof discipleshipAssignments.$inferSelect
): Promise<DiscipleshipAssignment> {
  const progressRows = await db
    .select()
    .from(discipleshipTaskProgress)
    .where(eq(discipleshipTaskProgress.assignmentId, row.id));
  const [tasks] = await db
    .select({ value: count() })
    .from(discipleshipTasks)
    .where(eq(discipleshipTasks.journeyId, row.journeyId));
  const progress = progressRows.map(progressFromRow);
  return {
    id: row.id,
    journeyId: row.journeyId,
    userId: row.userId,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    assigneeAdminUserId: row.assigneeAdminUserId,
    assigneeName: row.assigneeName,
    status: row.status,
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    taskTotalCount: Number(tasks?.value ?? 0),
    completedTaskCount: progress.filter((item) => item.status === "completed")
      .length,
    progress,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function journeyFromRow(
  row: typeof discipleshipJourneys.$inferSelect
): DiscipleshipJourney {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function stageFromRow(
  row: typeof discipleshipStages.$inferSelect
): DiscipleshipStage {
  return {
    id: row.id,
    journeyId: row.journeyId,
    title: row.title,
    description: row.description,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function taskFromRow(
  row: typeof discipleshipTasks.$inferSelect
): DiscipleshipTask {
  return {
    id: row.id,
    journeyId: row.journeyId,
    stageId: row.stageId,
    title: row.title,
    description: row.description,
    referenceType: row.referenceType,
    referenceId: row.referenceId,
    required: row.required,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function progressFromRow(
  row: typeof discipleshipTaskProgress.$inferSelect
): DiscipleshipTaskProgress {
  return {
    id: row.id,
    assignmentId: row.assignmentId,
    taskId: row.taskId,
    status: row.status,
    note: row.note,
    completedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString()
  };
}
