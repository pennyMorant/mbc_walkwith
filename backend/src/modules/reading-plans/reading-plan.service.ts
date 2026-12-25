import type {
  ReadingPlan,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanAssignmentListQuery,
  ReadingPlanAssignmentStatusUpdateRequest,
  ReadingPlanCreateRequest,
  ReadingPlanDayProgressUpdateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanListQuery,
  ReadingPlanMyAssignmentListQuery,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";

import {
  clientRequest,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import {
  readingPlanAssignmentClosed,
  readingPlanAssignmentNotFound,
  readingPlanAssignmentTransitionInvalid,
  readingPlanAssignmentUserNotFound,
  readingPlanCreateRequestConflict,
  readingPlanDayNotFound,
  readingPlanNotFound,
  readingPlanPermissionDenied,
  readingPlanProgressClosed,
  readingPlanStructureLocked,
  readingPlanUserRequired
} from "./reading-plan-errors.js";
import {
  readingPlanAssignmentAudit,
  readingPlanAudit,
  readingPlanDayAudit
} from "./reading_plan_audit.js";
import type {
  ReadingPlanRepository,
  ReadingPlanViewer
} from "./reading-plan.repository.js";
import {
  assertInitialReadingPlanStatus,
  assertReadingPlanAssignmentTransition,
  assertReadingPlanDayEditable,
  assertReadingPlanDayInRange,
  assertReadingPlanProgressWritable,
  assertReadingPlanScheduleComplete,
  assertReadingPlanUpdateAllowed,
  readingPlanUpdateChangesAssignedStructure
} from "./reading_plan_status_rules.js";
import type { ReadingPlanUserDirectory } from "./reading_plan_user_directory.js";

export class ReadingPlanService {
  constructor(
    private readonly repository: ReadingPlanRepository,
    private readonly userDirectory: ReadingPlanUserDirectory
  ) {}

  listPlans(query: ReadingPlanListQuery) {
    return this.repository.listPlans(query);
  }

  listPublishedPlans(query: ReadingPlanListQuery, viewer?: ReadingPlanViewer) {
    return this.repository.listPlans({
      ...query,
      status: "published",
      visibility: viewer?.userType === "member" ? query.visibility : "public"
    });
  }

  async getPlanDays(planId: string, viewer?: ReadingPlanViewer) {
    await this.requirePublishedPlanForViewer(planId, viewer);
    return this.repository.listDays(planId);
  }

  /**
   * A new plan, audited in its transaction, as every admin change here. Its
   * clientRequestId makes it idempotent: the same plan again (a retry after
   * a lost answer, a second click) returns the plan the first one created,
   * as it is now, without writing or auditing; the same id with another
   * plan is refused with idempotency_conflict.
   */
  async createPlan(
    input: ReadingPlanCreateRequest,
    actorAdminUserId: string | null
  ) {
    assertInitialReadingPlanStatus(input.status);
    const draft = {
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status,
      visibility: input.visibility,
      locale: input.locale.trim(),
      durationDays: input.durationDays
    };
    const submission = clientRequest(input.clientRequestId, draft);
    const result = await this.repository.createPlan(draft, submission, (plan) =>
      readingPlanAudit(actorAdminUserId, "reading_plan.create", plan)
    );
    return settleClientRequest(result, submission, (earlier) =>
      readingPlanCreateRequestConflict(earlier.id)
    );
  }

  async updatePlan(
    id: string,
    input: ReadingPlanUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const plan = await this.repository.updatePlan(
      id,
      input,
      ({ plan: existing, days, hasAssignments }) => {
        assertReadingPlanUpdateAllowed(existing, input);
        if (
          hasAssignments &&
          readingPlanUpdateChangesAssignedStructure(existing, input)
        ) {
          throw readingPlanStructureLocked(id);
        }
        if ((input.status ?? existing.status) === "published") {
          assertReadingPlanScheduleComplete(
            id,
            input.durationDays ?? existing.durationDays,
            days
          );
        }
      },
      (updated) =>
        readingPlanAudit(actorAdminUserId, "reading_plan.update", updated)
    );
    if (!plan) {
      throw readingPlanNotFound(id);
    }
    return plan;
  }

  async upsertDay(
    planId: string,
    input: ReadingPlanDayUpsertRequest,
    actorAdminUserId: string | null
  ) {
    const day = await this.repository.upsertDay(
      planId,
      input,
      ({ plan, hasAssignments }) => {
        assertReadingPlanDayEditable(plan);
        assertReadingPlanDayInRange(plan, input.dayNumber);
        if (hasAssignments) {
          throw readingPlanStructureLocked(planId);
        }
      },
      (saved) => readingPlanDayAudit(actorAdminUserId, saved)
    );
    if (!day) {
      throw readingPlanNotFound(planId);
    }
    return day;
  }

  async listAdminDays(planId: string) {
    await this.requirePlan(planId);
    return this.repository.listDays(planId);
  }

  listAssignments(query: ReadingPlanAssignmentListQuery) {
    return this.repository.listAssignments(query);
  }

  listAssignmentsForViewer(
    viewer: ReadingPlanViewer | null,
    query: ReadingPlanMyAssignmentListQuery
  ) {
    return this.repository.listAssignmentsForViewer(
      requireViewer(viewer),
      query
    );
  }

  async getAssignmentDetail(
    assignmentId: string,
    viewer: ReadingPlanViewer | null
  ) {
    const assignment = await this.requireOwnedAssignment(
      assignmentId,
      requireViewer(viewer)
    );
    const plan = await this.requirePlan(assignment.planId);
    const openAssignment = await this.repository.findOpenAssignmentForViewer(
      assignment.planId,
      { userType: assignment.userType, userId: assignment.userId }
    );
    return {
      assignment,
      days: await this.repository.listDays(assignment.planId),
      canRestart: plan.status === "published" && openAssignment === null
    };
  }

  /**
   * An admin assigns a plan. Someone who already has it open keeps that
   * assignment, and nothing is audited.
   */
  async createAssignment(
    input: ReadingPlanAssignmentCreateRequest,
    actorAdminUserId: string | null
  ) {
    const validate = (plan: ReadingPlan) =>
      assertPlanAssignableTo(plan, input.userType);
    validate(await this.requirePlan(input.planId));
    if (
      input.userType === "member" &&
      !(await this.userDirectory.memberExists(input.userId))
    ) {
      throw readingPlanAssignmentUserNotFound(input.userId);
    }
    const assignment = await this.repository.createAssignment(
      input,
      validate,
      (created) => readingPlanAssignmentAudit(actorAdminUserId, created)
    );
    if (!assignment) {
      throw readingPlanNotFound(input.planId);
    }
    return assignment;
  }

  async selfAssign(planId: string, viewer: ReadingPlanViewer | null) {
    const cleanViewer = requireViewer(viewer);
    const assignment = await this.repository.createAssignment(
      {
        planId,
        userType: cleanViewer.userType,
        userId: cleanViewer.userId,
        sourceType: "self",
        sourceId: null
      },
      (plan) => assertPlanPublishedForViewer(plan, cleanViewer),
      null
    );
    if (!assignment) {
      throw readingPlanNotFound(planId);
    }
    return assignment;
  }

  async updateAssignmentStatus(
    assignmentId: string,
    viewer: ReadingPlanViewer | null,
    input: ReadingPlanAssignmentStatusUpdateRequest
  ) {
    const assignment = await this.requireOwnedAssignment(
      assignmentId,
      requireViewer(viewer)
    );
    assertReadingPlanAssignmentTransition(assignment, input.status);
    if (input.status === "active") {
      const plan = await this.requirePlan(assignment.planId);
      assertPlanCanBeAssigned(plan);
    }
    const updated = await this.repository.updateAssignmentStatus(
      assignmentId,
      assignment.status,
      input.status
    );
    if (!updated) {
      const current = await this.requireOwnedAssignment(
        assignmentId,
        requireViewer(viewer)
      );
      assertReadingPlanAssignmentTransition(current, input.status);
      throw readingPlanAssignmentTransitionInvalid(
        assignmentId,
        current.status,
        input.status
      );
    }
    return updated;
  }

  async updateDayProgress(
    assignmentId: string,
    dayId: string,
    viewer: ReadingPlanViewer | null,
    input: ReadingPlanDayProgressUpdateRequest
  ) {
    const cleanViewer = requireViewer(viewer);
    const assignment = await this.requireOwnedAssignment(
      assignmentId,
      cleanViewer
    );
    const plan = await this.requirePlan(assignment.planId);
    assertReadingPlanProgressWritable(plan, assignment);
    const day = await this.repository.getDayById(dayId);
    if (!day || day.planId !== assignment.planId) {
      throw readingPlanDayNotFound(dayId);
    }
    const result = await this.repository.upsertDayProgress(
      assignmentId,
      dayId,
      input
    );
    if (result.kind === "updated") {
      return result.progress;
    }
    if (result.kind === "missing") {
      throw readingPlanAssignmentNotFound(assignmentId);
    }
    const currentAssignment = await this.requireOwnedAssignment(
      assignmentId,
      cleanViewer
    );
    const currentPlan = await this.requirePlan(currentAssignment.planId);
    assertReadingPlanProgressWritable(currentPlan, currentAssignment);
    throw readingPlanProgressClosed(
      currentPlan.id,
      currentAssignment.id,
      currentPlan.status,
      currentAssignment.status
    );
  }

  private async requirePlan(planId: string) {
    const plan = await this.repository.getPlanById(planId);
    if (!plan) {
      throw readingPlanNotFound(planId);
    }
    return plan;
  }

  private async requireOwnedAssignment(
    assignmentId: string,
    viewer: ReadingPlanViewer
  ) {
    const assignment = await this.repository.getAssignmentById(assignmentId);
    if (
      !assignment ||
      assignment.userType !== viewer.userType ||
      assignment.userId !== viewer.userId
    ) {
      throw readingPlanAssignmentNotFound(assignmentId);
    }
    return assignment;
  }

  private async requirePublishedPlanForViewer(
    planId: string,
    viewer?: ReadingPlanViewer
  ) {
    const plan = await this.requirePlan(planId);
    assertPlanPublishedForViewer(plan, viewer);
    return plan;
  }
}

function requireViewer(viewer: ReadingPlanViewer | null): ReadingPlanViewer {
  if (!viewer) {
    throw readingPlanUserRequired();
  }
  return viewer;
}

function assertPlanPublishedForViewer(
  plan: ReadingPlan,
  viewer?: ReadingPlanViewer
) {
  if (plan.status !== "published") {
    throw readingPlanNotFound(plan.id);
  }
  if (plan.visibility === "members" && viewer?.userType !== "member") {
    throw readingPlanPermissionDenied(plan.id);
  }
}

function assertPlanAssignableTo(
  plan: ReadingPlan,
  userType: ReadingPlanViewer["userType"]
) {
  assertPlanCanBeAssigned(plan);
  if (plan.visibility === "members" && userType !== "member") {
    throw readingPlanPermissionDenied(plan.id);
  }
}

function assertPlanCanBeAssigned(plan: ReadingPlan) {
  if (plan.status !== "published") {
    throw readingPlanAssignmentClosed(plan.id, plan.status);
  }
}
