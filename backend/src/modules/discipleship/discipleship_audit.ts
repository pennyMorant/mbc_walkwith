import type {
  DiscipleshipAssignment,
  DiscipleshipJourney,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskProgress
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// Discipleship audit rows record metadata only: whether a progress note or
// task reference exists, never its text.

export function journeyAudit(
  actorAdminUserId: string | null,
  action: "discipleship.journey.create" | "discipleship.journey.update",
  journey: DiscipleshipJourney
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "discipleship_journey",
    resourceId: journey.id,
    afterJson: { id: journey.id, status: journey.status }
  };
}

export function stageCreateAudit(
  actorAdminUserId: string | null,
  stage: DiscipleshipStage
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "discipleship.stage.create",
    resourceType: "discipleship_stage",
    resourceId: stage.id,
    afterJson: {
      id: stage.id,
      journeyId: stage.journeyId,
      position: stage.position
    }
  };
}

export function taskCreateAudit(
  actorAdminUserId: string | null,
  task: DiscipleshipTask
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "discipleship.task.create",
    resourceType: "discipleship_task",
    resourceId: task.id,
    afterJson: {
      id: task.id,
      journeyId: task.journeyId,
      stageId: task.stageId,
      referenceType: task.referenceType,
      hasReferenceId: task.referenceId.trim().length > 0,
      required: task.required,
      position: task.position
    }
  };
}

export function assignmentCreateAudit(
  actorAdminUserId: string | null,
  assignment: DiscipleshipAssignment
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "discipleship.assignment.create",
    resourceType: "discipleship_assignment",
    resourceId: assignment.id,
    afterJson: {
      id: assignment.id,
      journeyId: assignment.journeyId,
      userId: assignment.userId,
      status: assignment.status,
      assigneeAdminUserId: assignment.assigneeAdminUserId
    }
  };
}

export function taskProgressUpdateAudit(
  actorAdminUserId: string | null,
  progress: DiscipleshipTaskProgress
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "discipleship.task_progress.update",
    resourceType: "discipleship_task_progress",
    resourceId: progress.id,
    afterJson: {
      id: progress.id,
      assignmentId: progress.assignmentId,
      taskId: progress.taskId,
      status: progress.status,
      hasNote: progress.note.trim().length > 0
    }
  };
}
