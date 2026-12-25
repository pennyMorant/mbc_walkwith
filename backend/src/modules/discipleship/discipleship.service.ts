import type {
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipAssignmentListQuery,
  DiscipleshipJourney,
  DiscipleshipJourneyCreateRequest,
  DiscipleshipJourneyListQuery,
  DiscipleshipJourneyUpdateRequest,
  DiscipleshipAssignment,
  MemberDiscipleshipAssignment,
  DiscipleshipStageCreateRequest,
  DiscipleshipTaskCreateRequest,
  DiscipleshipTaskProgressUpdateRequest,
  MemberDiscipleshipAssignmentListQuery
} from "@mbc/api-contracts";

import {
  heldRefusal,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import { mapListPage } from "../../shared/pagination/list_cursor.js";
import {
  discipleshipAssigneeInvalid,
  discipleshipAssignmentClosed,
  discipleshipAssignmentNotFound,
  discipleshipCreateRequestConflict,
  discipleshipJourneyNotFound,
  discipleshipReferenceInvalid,
  discipleshipSourceInvalid,
  discipleshipStageNotFound,
  discipleshipTaskNotFound
} from "./discipleship-errors.js";
import type {
  DiscipleshipAssigneeDirectory,
  DiscipleshipAssignmentSource,
  DiscipleshipReferenceDirectory,
  DiscipleshipSourceDirectory
} from "./discipleship_directories.js";
import {
  assignmentCreateAudit,
  journeyAudit,
  stageCreateAudit,
  taskCreateAudit,
  taskProgressUpdateAudit
} from "./discipleship_audit.js";
import {
  assignmentCreateRecord,
  journeyCreateRecord,
  stageCreateRecord,
  taskCreateRecord
} from "./discipleship_client_request.js";
import type { DiscipleshipRepository } from "./discipleship.repository.js";

/**
 * A create's clientRequestId makes it idempotent: the same submission again
 * returns the record the first one made, as it is now, and the same id with
 * other details is refused with idempotency_conflict.
 */
export class DiscipleshipService {
  constructor(
    private readonly repository: DiscipleshipRepository,
    private readonly references: DiscipleshipReferenceDirectory,
    private readonly sources: DiscipleshipSourceDirectory,
    private readonly admins: DiscipleshipAssigneeDirectory
  ) {}

  listJourneys(query: DiscipleshipJourneyListQuery) {
    return this.repository.listJourneys(query);
  }

  async createJourney(
    input: DiscipleshipJourneyCreateRequest,
    actorAdminUserId: string | null
  ) {
    const record = journeyCreateRecord(input);
    const result = await this.repository.createJourney(record, (journey) =>
      journeyAudit(actorAdminUserId, "discipleship.journey.create", journey)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      discipleshipCreateRequestConflict("journey", { journeyId: earlier.id })
    );
  }

  async updateJourney(
    id: string,
    input: DiscipleshipJourneyUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const journey = await this.repository.updateJourney(id, input, (updated) =>
      journeyAudit(actorAdminUserId, "discipleship.journey.update", updated)
    );
    if (!journey) {
      throw discipleshipJourneyNotFound(id);
    }
    return journey;
  }

  async createStage(
    journeyId: string,
    input: DiscipleshipStageCreateRequest,
    actorAdminUserId: string | null
  ) {
    await this.requireJourney(journeyId);
    const record = stageCreateRecord(input);
    const result = await this.repository.createStage(
      journeyId,
      record,
      (stage) => stageCreateAudit(actorAdminUserId, stage)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      discipleshipCreateRequestConflict("stage", {
        journeyId,
        stageId: earlier.id
      })
    );
  }

  async listStagesForJourney(journeyId: string) {
    await this.requireJourney(journeyId);
    return this.repository.listStagesForJourney(journeyId);
  }

  async createTask(
    journeyId: string,
    input: DiscipleshipTaskCreateRequest,
    actorAdminUserId: string | null
  ) {
    await this.requireJourney(journeyId);
    const record = taskCreateRecord(input);
    const result = await this.repository.createTask(
      journeyId,
      record,
      await heldRefusal(() => this.assertTaskAllowed(journeyId, input)),
      (task) => taskCreateAudit(actorAdminUserId, task)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      discipleshipCreateRequestConflict("task", {
        journeyId,
        taskId: earlier.id
      })
    );
  }

  async listTasksForJourney(journeyId: string) {
    await this.requireJourney(journeyId);
    return this.repository.listTasksForJourney(journeyId);
  }

  listAssignments(query: DiscipleshipAssignmentListQuery) {
    return this.repository.listAssignments(query);
  }

  async listMemberAssignments(
    userId: string,
    query: MemberDiscipleshipAssignmentListQuery
  ) {
    const page = await this.repository.listAssignments({ ...query, userId });
    const journeyTitles = new Map(
      await Promise.all(
        [...new Set(page.items.map((assignment) => assignment.journeyId))].map(
          async (journeyId) => {
            const journey = await this.requireJourney(journeyId);
            return [journeyId, journey.title] as const;
          }
        )
      )
    );
    return mapListPage(page, (assignment) =>
      toMemberDiscipleshipAssignment(
        assignment,
        journeyTitles.get(assignment.journeyId)!
      )
    );
  }

  async createAssignment(
    input: DiscipleshipAssignmentCreateRequest,
    actorAdminUserId: string | null
  ) {
    const record = assignmentCreateRecord(input);
    const requirePeople = await heldRefusal(async () => {
      await this.assertSource(record);
      await this.assertAssignee(record.assigneeAdminUserId);
    });
    const result = await this.repository.createAssignment(
      record,
      (journey) => {
        if (!journey) {
          throw discipleshipJourneyNotFound(record.journeyId);
        }
        assertJourneyCanBeAssigned(journey);
        requirePeople();
      },
      (assignment) => assignmentCreateAudit(actorAdminUserId, assignment)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      discipleshipCreateRequestConflict("assignment", {
        assignmentId: earlier.id
      })
    );
  }

  async updateTaskProgress(
    assignmentId: string,
    taskId: string,
    input: DiscipleshipTaskProgressUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const assignment = await this.repository.getAssignmentById(assignmentId);
    if (!assignment) {
      throw discipleshipAssignmentNotFound(assignmentId);
    }
    const task = await this.repository.getTaskById(taskId);
    if (!task || task.journeyId !== assignment.journeyId) {
      throw discipleshipTaskNotFound(taskId);
    }
    const progress = await this.repository.upsertTaskProgress(
      assignmentId,
      taskId,
      input,
      (updated) => taskProgressUpdateAudit(actorAdminUserId, updated)
    );
    if (!progress) {
      throw discipleshipAssignmentNotFound(assignmentId);
    }
    return progress;
  }

  private async requireJourney(journeyId: string) {
    const journey = await this.repository.getJourneyById(journeyId);
    if (!journey) {
      throw discipleshipJourneyNotFound(journeyId);
    }
    return journey;
  }

  private async assertSource(source: DiscipleshipAssignmentSource) {
    if (!(await this.sources.exists(source))) {
      throw discipleshipSourceInvalid(
        source.sourceType,
        source.sourceId,
        source.userId
      );
    }
  }

  private async assertAssignee(assigneeAdminUserId: string | null) {
    if (
      assigneeAdminUserId &&
      !(await this.admins.userExists(assigneeAdminUserId))
    ) {
      throw discipleshipAssigneeInvalid(assigneeAdminUserId);
    }
  }

  private async assertTaskAllowed(
    journeyId: string,
    input: DiscipleshipTaskCreateRequest
  ) {
    if (input.stageId) {
      const stage = await this.repository.getStageById(input.stageId);
      if (!stage || stage.journeyId !== journeyId) {
        throw discipleshipStageNotFound(input.stageId);
      }
    }
    if (
      input.referenceType !== "manual_review" &&
      (input.referenceId.trim().length === 0 ||
        !(await this.references.exists(
          input.referenceType,
          input.referenceId.trim()
        )))
    ) {
      throw discipleshipReferenceInvalid(
        input.referenceType,
        input.referenceId
      );
    }
  }
}

function toMemberDiscipleshipAssignment(
  assignment: DiscipleshipAssignment,
  journeyTitle: string
): MemberDiscipleshipAssignment {
  return {
    id: assignment.id,
    journeyId: assignment.journeyId,
    journeyTitle,
    assigneeName: assignment.assigneeName,
    status: assignment.status,
    startedAt: assignment.startedAt,
    completedAt: assignment.completedAt,
    taskTotalCount: assignment.taskTotalCount,
    completedTaskCount: assignment.completedTaskCount,
    progress: assignment.progress.map(({ note: _note, ...progress }) => progress),
    createdAt: assignment.createdAt,
    updatedAt: assignment.updatedAt
  };
}

function assertJourneyCanBeAssigned(journey: DiscipleshipJourney) {
  if (journey.status !== "active") {
    throw discipleshipAssignmentClosed(journey.id, journey.status);
  }
}
