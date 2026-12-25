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
import { randomUUID } from "node:crypto";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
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
import type {
  AssignmentCreateRecord,
  JourneyCreateRecord,
  StageCreateRecord,
  TaskCreateRecord
} from "./discipleship_client_request.js";
import { resolveAssignmentStateAfterProgress } from "./discipleship_status_rules.js";

export class InMemoryDiscipleshipRepository
  implements DiscipleshipRepository
{
  private journeys = new Map<string, DiscipleshipJourney>();
  private stages = new Map<string, DiscipleshipStage>();
  private tasks = new Map<string, DiscipleshipTask>();
  private assignments = new Map<string, DiscipleshipAssignment>();
  private progress = new Map<string, DiscipleshipTaskProgress>();
  private clientRequests = new InMemoryClientRequests();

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
    input: JourneyCreateRecord,
    audit: AuditLogBuilder<DiscipleshipJourney>
  ): Promise<ClientRequestResult<DiscipleshipJourney>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const journey: DiscipleshipJourney = {
      id: randomUUID(),
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.saveOnce("journey", clientRequest, this.journeys, journey, audit);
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
    input: StageCreateRecord,
    audit: AuditLogBuilder<DiscipleshipStage>
  ): Promise<ClientRequestResult<DiscipleshipStage>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const stage: DiscipleshipStage = {
      id: randomUUID(),
      journeyId,
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.saveOnce(
      `stage:${journeyId}`,
      clientRequest,
      this.stages,
      stage,
      audit
    );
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
    input: TaskCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<DiscipleshipTask>
  ): Promise<ClientRequestResult<DiscipleshipTask>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const task: DiscipleshipTask = {
      id: randomUUID(),
      journeyId,
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.saveOnce(
      `task:${journeyId}`,
      clientRequest,
      this.tasks,
      task,
      audit,
      requireAllowed
    );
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
    input: AssignmentCreateRecord,
    requireAssignable: (journey: DiscipleshipJourney | null) => void,
    audit: AuditLogBuilder<DiscipleshipAssignment>
  ): Promise<ClientRequestResult<DiscipleshipAssignment>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const assignment: DiscipleshipAssignment = {
      id: randomUUID(),
      ...details,
      status: "not_started",
      startedAt: null,
      completedAt: null,
      taskTotalCount: this.taskCountForJourney(details.journeyId),
      completedTaskCount: 0,
      progress: [],
      createdAt: now,
      updatedAt: now
    };
    const result = await this.saveOnce(
      "assignment",
      clientRequest,
      this.assignments,
      assignment,
      audit,
      () => requireAssignable(this.journeys.get(details.journeyId) ?? null)
    );
    return { ...result, value: this.withProgress(result.value) };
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

  // The record an earlier submission with the id made in scope, or the new
  // one, saved once requireAllowed did not refuse it.
  private saveOnce<T extends { id: string }>(
    scope: string,
    request: ClientRequest,
    records: Map<string, T>,
    record: T,
    audit: AuditLogBuilder<T>,
    requireAllowed: () => void = () => {}
  ): Promise<ClientRequestResult<T>> {
    return this.clientRequests.createOnce(
      scope,
      request,
      records,
      record.id,
      async () => {
        requireAllowed();
        return this.save(records, record, audit(record));
      }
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
