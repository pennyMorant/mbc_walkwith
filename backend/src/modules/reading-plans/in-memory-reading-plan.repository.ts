import type {
  ReadingPlan,
  ReadingPlanAssignment,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentScope,
  ReadingPlanAssignmentStatus,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanDay,
  ReadingPlanDayProgress,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanListQuery,
  ReadingPlanMyAssignmentListQuery,
  ReadingPlanUpdateRequest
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
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  ReadingPlanAssignmentPage,
  ReadingPlanDayProgressWriteResult,
  ReadingPlanDraft,
  ReadingPlanRepository,
  ReadingPlanStructure,
  ReadingPlanStructureValidator,
  ReadingPlanViewer
} from "./reading-plan.repository.js";
import { pageReadingPlanAssignments } from "./reading_plan_assignment_page.js";
import {
  isReadingPlanProgressWritable,
  resolveReadingPlanAssignmentStateAfterProgress
} from "./reading_plan_status_rules.js";

export class InMemoryReadingPlanRepository
  implements ReadingPlanRepository
{
  private plans = new Map<string, ReadingPlan>();
  // The unique index on reading_plans.client_request_id.
  private planRequests = new InMemoryClientRequests();
  private days = new Map<string, ReadingPlanDay>();
  private assignments = new Map<string, ReadingPlanAssignment>();
  private progress = new Map<string, ReadingPlanDayProgress>();

  constructor(private readonly audit: AuditLogWriter) {}

  async listPlans(query: ReadingPlanListQuery): Promise<ListPage<ReadingPlan>> {
    const needle = query.query?.trim().toLowerCase();
    const plans = [...this.plans.values()].filter((plan) => {
      if (query.status && plan.status !== query.status) {
        return false;
      }
      if (query.visibility && plan.visibility !== query.visibility) {
        return false;
      }
      if (query.locale && plan.locale !== query.locale) {
        return false;
      }
      return needle
        ? `${plan.title} ${plan.description}`.toLowerCase().includes(needle)
        : true;
    });
    return pageAfterListCursor(
      plans,
      (plan) => ({ at: plan.updatedAt, id: plan.id }),
      query
    );
  }

  async getPlanById(id: string): Promise<ReadingPlan | null> {
    return this.plans.get(id) ?? null;
  }

  async createPlan(
    draft: ReadingPlanDraft,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ClientRequestResult<ReadingPlan>> {
    const earlier = this.planRequests.earlier("", clientRequest.id, this.plans);
    if (earlier) {
      return earlier;
    }
    const now = new Date().toISOString();
    const plan: ReadingPlan = {
      id: randomUUID(),
      ...draft,
      createdAt: now,
      updatedAt: now
    };
    this.planRequests.remember("", clientRequest, plan.id);
    return {
      status: "created",
      value: await this.audited(this.plans, plan, audit)
    };
  }

  async updatePlan(
    id: string,
    input: ReadingPlanUpdateRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlan>
  ): Promise<ReadingPlan | null> {
    const structure = this.structure(id);
    if (!structure) {
      return null;
    }
    validate(structure);
    const existing = structure.plan;
    const updated: ReadingPlan = {
      ...existing,
      title: input.title === undefined ? existing.title : input.title.trim(),
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      status: input.status ?? existing.status,
      visibility: input.visibility ?? existing.visibility,
      locale: input.locale === undefined ? existing.locale : input.locale.trim(),
      durationDays: input.durationDays ?? existing.durationDays,
      updatedAt: new Date().toISOString()
    };
    return this.audited(this.plans, updated, audit);
  }

  async listDays(planId: string): Promise<ReadingPlanDay[]> {
    return this.daysOf(planId);
  }

  async getDayById(dayId: string): Promise<ReadingPlanDay | null> {
    return this.days.get(dayId) ?? null;
  }

  async upsertDay(
    planId: string,
    input: ReadingPlanDayUpsertRequest,
    validate: ReadingPlanStructureValidator,
    audit: AuditLogBuilder<ReadingPlanDay>
  ): Promise<ReadingPlanDay | null> {
    const structure = this.structure(planId);
    if (!structure) {
      return null;
    }
    validate(structure);
    const existing = [...this.days.values()].find(
      (day) => day.planId === planId && day.dayNumber === input.dayNumber
    );
    const now = new Date().toISOString();
    const day: ReadingPlanDay = {
      id: existing?.id ?? randomUUID(),
      planId,
      dayNumber: input.dayNumber,
      title: input.title.trim(),
      description: input.description.trim(),
      references: input.references,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    return this.audited(this.days, day, audit);
  }

  async listAssignments(
    query: ReadingPlanAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    const assignments = [...this.assignments.values()]
      .map((assignment) => this.withProgress(assignment))
      .filter((assignment) => {
        if (query.planId && assignment.planId !== query.planId) {
          return false;
        }
        if (query.userType && assignment.userType !== query.userType) {
          return false;
        }
        if (query.userId && assignment.userId !== query.userId) {
          return false;
        }
        if (query.status && assignment.status !== query.status) {
          return false;
        }
        return true;
      });
    return pageAfterListCursor(
      assignments,
      (assignment) => ({ at: assignment.updatedAt, id: assignment.id }),
      query
    );
  }

  async listAssignmentsForViewer(
    viewer: ReadingPlanViewer,
    query: ReadingPlanMyAssignmentListQuery
  ): Promise<ReadingPlanAssignmentPage> {
    return pageReadingPlanAssignments(
      [...this.assignments.values()]
        .filter(
          (assignment) =>
            assignment.userType === viewer.userType &&
            assignment.userId === viewer.userId &&
            matchesScope(assignment.status, query.scope)
        )
        .map((assignment) => this.withProgress(assignment)),
      query
    );
  }

  async getAssignmentById(
    id: string
  ): Promise<ReadingPlanAssignment | null> {
    const assignment = this.assignments.get(id);
    return assignment ? this.withProgress(assignment) : null;
  }

  async createAssignment(
    input: ReadingPlanAssignmentCreateRequest,
    validate: (plan: ReadingPlan) => void,
    audit: AuditLogBuilder<ReadingPlanAssignment> | null
  ): Promise<ReadingPlanAssignment | null> {
    const plan = this.plans.get(input.planId);
    if (!plan) {
      return null;
    }
    validate(plan);
    const existing = [...this.assignments.values()].find(
      (assignment) =>
        sameAssignmentOwner(assignment, input) &&
        isOpenAssignment(assignment.status)
    );
    if (existing) {
      return this.withProgress(existing);
    }
    const previousAttempts = [...this.assignments.values()].filter(
      (assignment) => sameAssignmentOwner(assignment, input)
    );
    const now = new Date().toISOString();
    const assignment: ReadingPlanAssignment = {
      id: randomUUID(),
      planId: input.planId,
      planTitle: plan.title,
      planDurationDays: plan.durationDays,
      attemptNumber:
        Math.max(0, ...previousAttempts.map((item) => item.attemptNumber)) + 1,
      userType: input.userType,
      userId: input.userId.trim(),
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      status: "not_started",
      startedAt: null,
      completedAt: null,
      endedAt: null,
      progress: [],
      createdAt: now,
      updatedAt: now
    };
    return this.audited(this.assignments, assignment, audit);
  }

  async findOpenAssignmentForViewer(
    planId: string,
    viewer: ReadingPlanViewer
  ): Promise<ReadingPlanAssignment | null> {
    const assignment = [...this.assignments.values()].find(
      (item) =>
        item.planId === planId &&
        item.userType === viewer.userType &&
        item.userId === viewer.userId &&
        isOpenAssignment(item.status)
    );
    return assignment ? this.withProgress(assignment) : null;
  }

  async updateAssignmentStatus(
    assignmentId: string,
    expectedStatus: ReadingPlanAssignmentStatus,
    status: ReadingPlanAssignmentStatus
  ): Promise<ReadingPlanAssignment | null> {
    const assignment = this.assignments.get(assignmentId);
    if (!assignment || assignment.status !== expectedStatus) {
      return null;
    }
    const now = new Date().toISOString();
    const updated: ReadingPlanAssignment = {
      ...assignment,
      status,
      startedAt:
        status === "active" ? assignment.startedAt ?? now : assignment.startedAt,
      completedAt: null,
      endedAt: status === "abandoned" ? now : null,
      updatedAt: now
    };
    this.assignments.set(assignmentId, updated);
    return this.withProgress(updated);
  }

  async upsertDayProgress(
    assignmentId: string,
    dayId: string,
    input: ReadingPlanDayProgressUpdateRequest
  ): Promise<ReadingPlanDayProgressWriteResult> {
    const assignment = this.assignments.get(assignmentId);
    if (!assignment) {
      return { kind: "missing" };
    }
    const plan = this.plans.get(assignment.planId);
    if (
      !plan ||
      !isReadingPlanProgressWritable(plan.status, assignment.status)
    ) {
      return { kind: "closed" };
    }
    const key = progressKey(assignmentId, dayId);
    const now = new Date().toISOString();
    const existing = this.progress.get(key);
    const progress: ReadingPlanDayProgress = {
      id: existing?.id ?? randomUUID(),
      assignmentId,
      dayId,
      status: input.status,
      note: input.note.trim(),
      completedAt: input.status === "completed" ? now : null,
      updatedAt: now
    };
    this.progress.set(key, progress);
    const state = resolveReadingPlanAssignmentStateAfterProgress({
      current: {
        status: assignment.status,
        startedAt: assignment.startedAt,
        completedAt: assignment.completedAt,
        endedAt: assignment.endedAt
      },
      durationDays: assignment.planDurationDays,
      completedDayCount: this.completedDayCountForAssignment(assignmentId),
      now
    });
    this.assignments.set(assignmentId, {
      ...assignment,
      ...state,
      updatedAt: now
    });
    return { kind: "updated", progress };
  }

  // Like the Postgres transaction: the audit row is written only once the
  // entry was saved, and a failed audit puts back what was there.
  private audited<T extends { id: string }>(
    entries: Map<string, T>,
    entry: T,
    audit: AuditLogBuilder<T> | null
  ): Promise<T> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        entries.set(entry.id, entry);
        if (audit) {
          await writer.record(audit(entry));
        }
        return entry;
      },
      rememberEntries(entries, (_, id) => id === entry.id)
    );
  }

  private structure(planId: string): ReadingPlanStructure | null {
    const plan = this.plans.get(planId);
    return plan
      ? {
          plan,
          days: this.daysOf(planId),
          hasAssignments: [...this.assignments.values()].some(
            (assignment) => assignment.planId === planId
          )
        }
      : null;
  }

  private daysOf(planId: string): ReadingPlanDay[] {
    return [...this.days.values()]
      .filter((day) => day.planId === planId)
      .sort((a, b) => a.dayNumber - b.dayNumber);
  }

  private withProgress(
    assignment: ReadingPlanAssignment
  ): ReadingPlanAssignment {
    return {
      ...assignment,
      progress: [...this.progress.values()].filter(
        (item) => item.assignmentId === assignment.id
      )
    };
  }

  private completedDayCountForAssignment(assignmentId: string) {
    return [...this.progress.values()].filter(
      (item) => item.assignmentId === assignmentId && item.status === "completed"
    ).length;
  }
}

function isOpenAssignment(status: ReadingPlanAssignmentStatus) {
  return status === "not_started" || status === "active" || status === "paused";
}

function matchesScope(
  status: ReadingPlanAssignmentStatus,
  scope: ReadingPlanAssignmentScope
) {
  if (scope === "all") {
    return true;
  }
  return scope === "active" ? isOpenAssignment(status) : !isOpenAssignment(status);
}

function sameAssignmentOwner(
  assignment: ReadingPlanAssignment,
  input: ReadingPlanAssignmentCreateRequest
) {
  return (
    assignment.planId === input.planId &&
    assignment.userType === input.userType &&
    assignment.userId === input.userId.trim()
  );
}

function progressKey(assignmentId: string, dayId: string) {
  return `${assignmentId}:${dayId}`;
}
