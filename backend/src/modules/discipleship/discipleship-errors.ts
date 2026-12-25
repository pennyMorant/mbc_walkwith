import { appError } from "../../shared/http/app-error.js";
import { clientRequestConflict } from "../../shared/idempotency/client_request.js";

export function discipleshipJourneyNotFound(journeyId: string) {
  return appError({
    code: "discipleship_journey_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Discipleship journey not found.",
    recoverable: true,
    retryable: false,
    evidence: { journeyId },
    nextAction: "refresh"
  });
}

export function discipleshipAssignmentNotFound(assignmentId: string) {
  return appError({
    code: "discipleship_assignment_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Discipleship assignment not found.",
    recoverable: true,
    retryable: false,
    evidence: { assignmentId },
    nextAction: "refresh"
  });
}

export function discipleshipAssignmentClosed(
  journeyId: string,
  status: string
) {
  return appError({
    code: "discipleship_assignment_closed",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "This discipleship journey is not open for assignment.",
    recoverable: true,
    retryable: false,
    evidence: { journeyId, status },
    nextAction: "review_request"
  });
}

export function discipleshipStageNotFound(stageId: string) {
  return appError({
    code: "discipleship_stage_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Discipleship stage not found.",
    recoverable: true,
    retryable: false,
    evidence: { stageId },
    nextAction: "refresh"
  });
}

export function discipleshipTaskNotFound(taskId: string) {
  return appError({
    code: "discipleship_task_not_found",
    category: "not_found",
    sourceLayer: "feature",
    statusCode: 404,
    message: "Discipleship task not found.",
    recoverable: true,
    retryable: false,
    evidence: { taskId },
    nextAction: "refresh"
  });
}

export function discipleshipReferenceInvalid(
  referenceType: string,
  referenceId: string
) {
  return appError({
    code: "discipleship_reference_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Discipleship task reference is invalid.",
    recoverable: true,
    retryable: false,
    evidence: { referenceType, referenceId },
    nextAction: "review_request"
  });
}

export function discipleshipSourceInvalid(
  sourceType: string,
  sourceId: string | null | undefined,
  userId: string
) {
  return appError({
    code: "discipleship_source_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 409,
    message: "Discipleship assignment source is invalid.",
    recoverable: true,
    retryable: false,
    evidence: { sourceType, sourceId: sourceId ?? null, userId },
    nextAction: "review_request"
  });
}

/**
 * A new journey, stage, task or assignment sent with the clientRequestId of
 * an earlier one that asked for other details. That request created the
 * record evidence names, which this one does not change.
 */
export function discipleshipCreateRequestConflict(
  kind: "journey" | "stage" | "task" | "assignment",
  evidence: Record<string, string>
) {
  return clientRequestConflict(
    `This ${kind} form was already submitted with other details, and that ${kind} was created. Refresh the page to see it before creating another.`,
    evidence
  );
}

export function discipleshipAssigneeInvalid(assigneeAdminUserId: string) {
  return appError({
    code: "discipleship_assignee_invalid",
    category: "validation_error",
    sourceLayer: "domain",
    statusCode: 400,
    message: "Discipleship assignee must be an existing administrator.",
    recoverable: true,
    retryable: false,
    evidence: { assigneeAdminUserId },
    nextAction: "select_valid_assignee"
  });
}
