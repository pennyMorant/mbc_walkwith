import type {
  GroupMaterialAssignmentCreateRequest,
  MinistryGroupCreateRequest
} from "@mbc/api-contracts";

import {
  canonicalTime,
  keyedCreate
} from "../../shared/idempotency/keyed_create.js";

export type GroupCreateRecord = ReturnType<typeof groupCreateRecord>;
export type GroupMaterialCreateRecord = ReturnType<
  typeof groupMaterialCreateRecord
>;

/** An admin's new group as it is stored, with its client request. */
export function groupCreateRecord(input: MinistryGroupCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    name: input.name.trim(),
    description: input.description.trim(),
    meetingTime: input.meetingTime.trim(),
    location: input.location.trim(),
    leaderName: input.leaderName.trim(),
    visibility: input.visibility,
    status: input.status,
    capacity: input.capacity ?? null
  });
}

/** A new group material as it is stored; its id is unique in the group. */
export function groupMaterialCreateRecord(
  input: GroupMaterialAssignmentCreateRequest
) {
  return keyedCreate(input.clientRequestId, {
    materialType: input.materialType,
    materialId: input.materialId.trim(),
    title: input.title.trim(),
    status: input.status,
    dueAt: canonicalTime(input.dueAt)
  });
}
