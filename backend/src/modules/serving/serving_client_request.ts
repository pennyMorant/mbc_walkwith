import type {
  ServingAdminAssignmentCreateRequest,
  ServingAvailabilityUpsertRequest,
  ServingRoleCreateRequest,
  ServingTeamCreateRequest
} from "@mbc/api-contracts";

import {
  canonicalTime,
  keyedCreate
} from "../../shared/idempotency/keyed_create.js";

export type ServingTeamCreateRecord = ReturnType<
  typeof servingTeamCreateRecord
>;
export type ServingRoleCreateRecord = ReturnType<
  typeof servingRoleCreateRecord
>;
export type ServingAssignmentCreateRecord = ReturnType<
  typeof servingAssignmentCreateRecord
>;
export type ServingAvailabilityCreateRecord = ReturnType<
  typeof servingAvailabilityCreateRecord
>;

// Each create as it is stored, with its client request. An availability
// record's id is unique for its member; the other ids are unique among all
// of their kind, because a role or an assignment can move to another team.

export function servingTeamCreateRecord(input: ServingTeamCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    name: input.name.trim(),
    description: input.description.trim(),
    status: input.status
  });
}

export function servingRoleCreateRecord(input: ServingRoleCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    teamId: input.teamId,
    name: input.name.trim(),
    description: input.description.trim(),
    status: input.status
  });
}

/**
 * The member's name and email are stored too but not hashed: a retry asks
 * for the same assignment although the member changed them since.
 */
export function servingAssignmentCreateRecord(
  input: ServingAdminAssignmentCreateRequest,
  member: { displayName: string; email: string }
) {
  return {
    ...keyedCreate(input.clientRequestId, {
      teamId: input.teamId,
      roleId: input.roleId,
      userId: input.userId,
      title: input.title.trim(),
      startsAt: canonicalTime(input.startsAt),
      endsAt: canonicalTime(input.endsAt),
      location: input.location.trim(),
      status: input.status,
      note: input.note.trim()
    }),
    memberDisplayName: member.displayName.trim(),
    memberEmail: member.email.trim()
  };
}

export function servingAvailabilityCreateRecord(
  userId: string,
  input: ServingAvailabilityUpsertRequest
) {
  return {
    ...keyedCreate(input.clientRequestId, {
      startsAt: canonicalTime(input.startsAt),
      endsAt: canonicalTime(input.endsAt),
      status: input.status,
      note: input.note.trim()
    }),
    userId
  };
}
