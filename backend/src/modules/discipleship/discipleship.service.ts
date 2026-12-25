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

import { mapListPage } from "../../shared/pagination/list_cursor.js";
import {
  discipleshipAssignmentClosed,
  discipleshipAssignmentNotFound,
  discipleshipJourneyNotFound,
  discipleshipReferenceInvalid,
  discipleshipSourceInvalid,
  discipleshipStageNotFound,
  discipleshipTaskNotFound
} from "./discipleship-errors.js";
import type {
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
import type { DiscipleshipRepository } from "./discipleship.repository.js";

export class DiscipleshipService {
  constructor(
    private readonly repository: DiscipleshipRepository,
    private readonly references: DiscipleshipReferenceDirectory,
    private readonly sources: DiscipleshipSourceDirectory
  ) {}

  listJourneys(query: DiscipleshipJourneyListQuery) {
    return this.repository.listJourneys(query);
  }

  createJourney(
    input: DiscipleshipJourneyCreateRequest,
    actorAdminUserId: string | null
  ) {
    return this.repository.createJourney(input, (journey) =>
      journeyAudit(actorAdminUserId, "discipleship.journey.create", journey)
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
    return this.repository.createStage(journeyId, input, (stage) =>
      stageCreateAudit(actorAdminUserId, stage)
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
    if (input.stageId) {
      const stage = await this.repository.getStageById(input.stageId);
      if (!stage || stage.journeyId !== journeyId) {
        throw discipleshipStageNotFound(input.stageId);
      }
    }
    await this.assertTaskReference(input);
    return this.repository.createTask(journeyId, input, (task) =>
      taskCreateAudit(actorAdminUserId, task)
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
    const requireAssignable = (journey: DiscipleshipJourney | null) => {
      if (!journey) {
        throw discipleshipJourneyNotFound(input.journeyId);
      }
      assertJourneyCanBeAssigned(journey);
    };
    requireAssignable(await this.repository.getJourneyById(input.journeyId));
    if (!(await this.sources.exists(input))) {
      throw discipleshipSourceInvalid(
        input.sourceType,
        input.sourceId,
        input.userId
      );
    }
    return this.repository.createAssignment(
      input,
      requireAssignable,
      (assignment) => assignmentCreateAudit(actorAdminUserId, assignment)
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

  private async assertTaskReference(input: DiscipleshipTaskCreateRequest) {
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
