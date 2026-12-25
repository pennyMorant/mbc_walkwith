import type {
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipJourneyCreateRequest,
  DiscipleshipStageCreateRequest,
  DiscipleshipTaskCreateRequest
} from "@mbc/api-contracts";

import { keyedCreate } from "../../shared/idempotency/keyed_create.js";

export type JourneyCreateRecord = ReturnType<typeof journeyCreateRecord>;
export type StageCreateRecord = ReturnType<typeof stageCreateRecord>;
export type TaskCreateRecord = ReturnType<typeof taskCreateRecord>;
export type AssignmentCreateRecord = ReturnType<typeof assignmentCreateRecord>;

// Each create as it is stored, with its client request. A stage's or task's
// id is unique in its journey, the other ids among all of their kind.

export function journeyCreateRecord(input: DiscipleshipJourneyCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    title: input.title.trim(),
    description: input.description.trim(),
    status: input.status
  });
}

export function stageCreateRecord(input: DiscipleshipStageCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    title: input.title.trim(),
    description: input.description.trim(),
    position: input.position
  });
}

export function taskCreateRecord(input: DiscipleshipTaskCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    stageId: input.stageId ?? null,
    title: input.title.trim(),
    description: input.description.trim(),
    referenceType: input.referenceType,
    referenceId: input.referenceId.trim(),
    required: input.required,
    position: input.position
  });
}

export function assignmentCreateRecord(
  input: DiscipleshipAssignmentCreateRequest
) {
  return keyedCreate(input.clientRequestId, {
    journeyId: input.journeyId,
    userId: input.userId.trim(),
    sourceType: input.sourceType,
    sourceId: input.sourceId ?? null,
    assigneeAdminUserId: input.assigneeAdminUserId ?? null,
    assigneeName: input.assigneeName.trim()
  });
}
