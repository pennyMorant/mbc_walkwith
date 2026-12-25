import type {
  DiscipleshipAssignment,
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipAssignmentListQuery,
  DiscipleshipJourney,
  DiscipleshipJourneyCreateRequest,
  DiscipleshipJourneyListQuery,
  DiscipleshipJourneyUpdateRequest,
  DiscipleshipStage,
  DiscipleshipStageCreateRequest,
  DiscipleshipTask,
  DiscipleshipTaskCreateRequest,
  DiscipleshipTaskProgress,
  DiscipleshipTaskProgressUpdateRequest
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogInput,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type { DiscipleshipRepository } from "./discipleship.repository.js";
import { resolveAssignmentStateAfterProgress } from "./discipleship_status_rules.js";

export class InMemoryDiscipleshipRepository
  implements DiscipleshipRepository
{
  private journeys = new Map<string, DiscipleshipJourney>();
  private stages = new Map<string, DiscipleshipStage>();
  private tasks = new Map<string, DiscipleshipTask>();
  private assignments = new Map<string, DiscipleshipAssignment>();
  private progress = new Map<string, DiscipleshipTaskProgress>();

  constructor(private readonly audit: AuditLogWriter) {}

  async listJourneys(
    query: DiscipleshipJourneyListQuery
  ): Promise<ListPage<DiscipleshipJourney>> {
    const needle = query.query?.trim().toLowerCase();
    const journeys = [...this.journeys.values()].filter((journey) => {
      if (query.status && journey.status !== query.status) {
        return false;
      }
      return needle
        ? `${journey.title} ${journey.description}`
            .toLowerCase()
            .includes(needle)
        : true;
    });
    return pageAfterListCursor(journeys, updatedKey, query);
  }

  async getJourneyById(id: string): Promise<DiscipleshipJourney | null> {
    return this.journeys.get(id) ?? null;
  }

  async createJourney(
    input: DiscipleshipJourneyCreateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney> {
    const now = new Date().toISOString();
    const journey: DiscipleshipJourney = {
      id: randomUUID(),
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status,
      createdAt: now,
      updatedAt: now
    };
    return this.save(this.journeys, journey, audit(journey));
  }

  async updateJourney(
    id: string,
    input: DiscipleshipJourneyUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<DiscipleshipJourney | null> {
    const existing = this.journeys.get(id);
    if (!existing) {
      return null;
    }
    const updated: DiscipleshipJourney = {
      ...existing,
      title: input.title === undefined ? existing.title : input.title.trim(),
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      status: input.status ?? existing.status,
      updatedAt: new Date().toISOString()
    };
    return this.save(this.journeys, updated, audit(updated));
  }

  async createStage(
    journeyId: string,
    input: DiscipleshipStageCreateRequest,
    audit: AuditLogBuilder<DiscipleshipStage>
  ): Promise<DiscipleshipStage> {
    const now = new Date().toISOString();
    const stage: DiscipleshipStage = {
      id: randomUUID(),
      journeyId,
      title: input.title.trim(),
      description: input.description.trim(),
      position: input.position,
      createdAt: now,
      updatedAt: now
    };
    return this.save(this.stages, stage, audit(stage));
  }

  async getStageById(id: string): Promise<DiscipleshipStage | null> {
    return this.stages.get(id) ?? null;
  }

  async listStagesForJourney(journeyId: string): Promise<DiscipleshipStage[]> {
    return [...this.stages.values()]
      .filter((stage) => stage.journeyId === journeyId)
      .sort(compareDiscipleshipItemOrder);
  }

  async createTask(
    journeyId: string,
    input: DiscipleshipTaskCreateRequest,
    audit: AuditLogBuilder<DiscipleshipTask>
  ): Promise<DiscipleshipTask> {
    const now = new Date().toISOString();
    const task: DiscipleshipTask = {
      id: randomUUID(),
      journeyId,
      stageId: input.stageId ?? null,
      title: input.title.trim(),
      description: input.description.trim(),
      referenceType: input.referenceType,
      referenceId: input.referenceId.trim(),
      required: input.required,
      position: input.position,
      createdAt: now,
      updatedAt: now
    };
    return this.save(this.tasks, task, audit(task));
  }

  async getTaskById(id: string): Promise<DiscipleshipTask | null> {
    return this.tasks.get(id) ?? null;
  }

  async listTasksForJourney(journeyId: string): Promise<DiscipleshipTask[]> {
    return [...this.tasks.values()]
      .filter((task) => task.journeyId === journeyId)
      .sort(compareDiscipleshipItemOrder);
  }

  async listAssignments(
    query: DiscipleshipAssignmentListQuery
  ): Promise<ListPage<DiscipleshipAssignment>> {
    const assignments = [...this.assignments.values()]
      .map((assignment) => this.withProgress(assignment))
      .filter((assignment) => {
        if (query.status && assignment.status !== query.status) {
          return false;
        }
        if (query.userId && assignment.userId !== query.userId) {
          return false;
        }
        if (query.journeyId && assignment.journeyId !== query.journeyId) {
          return false;
        }
        return true;
      });
    return pageAfterListCursor(assignments, updatedKey, query);
  }

  async getAssignmentById(
    id: string
  ): Promise<DiscipleshipAssignment | null> {
    const assignment = this.assignments.get(id);
    return assignment ? this.withProgress(assignment) : null;
  }

  async createAssignment(
    input: DiscipleshipAssignmentCreateRequest,
    requireAssignable: (journey: DiscipleshipJourney | null) => void,
    audit: AuditLogBuilder<DiscipleshipAssignment>
  ): Promise<DiscipleshipAssignment> {
    requireAssignable(this.journeys.get(input.journeyId) ?? null);
    const now = new Date().toISOString();
    const assignment: DiscipleshipAssignment = {
      id: randomUUID(),
      journeyId: input.journeyId,
      userId: input.userId.trim(),
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      assigneeAdminUserId: input.assigneeAdminUserId ?? null,
      assigneeName: input.assigneeName.trim(),
      status: "not_started",
      startedAt: null,
      completedAt: null,
      taskTotalCount: this.taskCountForJourney(input.journeyId),
      completedTaskCount: 0,
      progress: [],
      createdAt: now,
      updatedAt: now
    };
    return this.save(this.assignments, assignment, audit(assignment));
  }

  async upsertTaskProgress(
    assignmentId: string,
    taskId: string,
    input: DiscipleshipTaskProgressUpdateRequest,
    audit: AuditLogBuilder<DiscipleshipTaskProgress>
  ): Promise<DiscipleshipTaskProgress | null> {
    const assignment = this.assignments.get(assignmentId);
    if (!assignment) {
      return null;
    }
    const key = progressKey(assignmentId, taskId);
    const now = new Date().toISOString();
    const progress: DiscipleshipTaskProgress = {
      id: this.progress.get(key)?.id ?? randomUUID(),
      assignmentId,
      taskId,
      status: input.status,
      note: input.note.trim(),
      completedAt: input.status === "completed" ? now : null,
      updatedAt: now
    };
    const rollbacks = [
      rememberEntries(this.assignments, (_, id) => id === assignmentId),
      rememberEntries(this.progress, (_, id) => id === key)
    ];
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        this.progress.set(key, progress);
        const state = resolveAssignmentStateAfterProgress({
          current: {
            status: assignment.status,
            startedAt: assignment.startedAt,
            completedAt: assignment.completedAt
          },
          taskTotalCount: this.taskCountForJourney(assignment.journeyId),
          completedTaskCount:
            this.completedTaskCountForAssignment(assignmentId),
          now
        });
        this.assignments.set(assignmentId, {
          ...assignment,
          ...state,
          updatedAt: now
        });
        await writer.record(audit(progress));
        return progress;
      },
      () => rollbacks.forEach((rollback) => rollback())
    );
  }

  // Like the Postgres transaction: the record is stored with its audit row,
  // and a failed audit write takes it back.
  private save<T extends { id: string }>(
    records: Map<string, T>,
    record: T,
    auditRow: AuditLogInput
  ): Promise<T> {
    const rollback = rememberEntries(records, (_, id) => id === record.id);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        records.set(record.id, record);
        await writer.record(auditRow);
        return record;
      },
      rollback
    );
  }

  private withProgress(
    assignment: DiscipleshipAssignment
  ): DiscipleshipAssignment {
    const progress = [...this.progress.values()].filter(
      (item) => item.assignmentId === assignment.id
    );
    return {
      ...assignment,
      taskTotalCount: this.taskCountForJourney(assignment.journeyId),
      completedTaskCount: progress.filter((item) => item.status === "completed")
        .length,
      progress
    };
  }

  private taskCountForJourney(journeyId: string) {
    return [...this.tasks.values()].filter((task) => task.journeyId === journeyId)
      .length;
  }

  private completedTaskCountForAssignment(assignmentId: string) {
    return [...this.progress.values()].filter(
      (item) => item.assignmentId === assignmentId && item.status === "completed"
    ).length;
  }
}

function progressKey(assignmentId: string, taskId: string) {
  return `${assignmentId}:${taskId}`;
}

function compareDiscipleshipItemOrder(
  left: DiscipleshipStage | DiscipleshipTask,
  right: DiscipleshipStage | DiscipleshipTask
) {
  return (
    left.position - right.position ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id)
  );
}

function updatedKey(row: { id: string; updatedAt: string }) {
  return { at: row.updatedAt, id: row.id };
}
