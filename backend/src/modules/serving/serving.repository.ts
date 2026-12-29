import type {
  MemberServingAssignmentListQuery,
  ServingAssignment,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest,
  ServingAvailabilityListQuery,
  ServingAvailabilityRecord,
  ServingCheckInListQuery,
  ServingCheckInRecord,
  ServingCheckInUpsertRequest,
  ServingListQuery,
  ServingRole,
  ServingRoleUpdateRequest,
  ServingTeam,
  ServingTeamUpdateRequest
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type {
  ServingAssignmentCreateRecord,
  ServingAvailabilityCreateRecord,
  ServingRoleCreateRecord,
  ServingTeamCreateRecord
} from "./serving_client_request.js";

/**
 * Every change records the row audit builds from its result in the change's
 * transaction: the change and its audit commit or roll back together. A create
 * first looks, under a lock on its submission's id, for the record an earlier
 * submission with the id made (an availability record's for its member), and
 * returns that as it is now with that submission's hash, before it checks for
 * overlaps, writing and auditing nothing.
 */
export interface ServingRepository {
  listTeams(query: ServingListQuery): Promise<ServingTeam[]>;
  getTeamById(teamId: string): Promise<ServingTeam | null>;
  createTeam(
    input: ServingTeamCreateRecord,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ClientRequestResult<ServingTeam>>;
  updateTeam(
    teamId: string,
    input: ServingTeamUpdateRequest,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ServingTeam | null>;
  listRoles(
    query: ServingListQuery & { teamId?: string | undefined }
  ): Promise<ServingRole[]>;
  getRoleById(roleId: string): Promise<ServingRole | null>;
  // Null when there is no such team.
  createRole(
    input: ServingRoleCreateRecord,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ClientRequestResult<ServingRole> | null>;
  updateRole(
    roleId: string,
    input: ServingRoleUpdateRequest,
    decide: ServingRoleWriteDecision,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ServingRole | null>;
  listAssignments(
    query: ServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>>;
  /** The member's assignments, without cancelled ones. */
  listAssignmentsForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>>;
  getAssignmentById(assignmentId: string): Promise<ServingAssignment | null>;
  createAssignment(
    input: ServingAssignmentCreateRecord,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ClientRequestResult<ServingAssignment>>;
  updateAssignment(
    assignmentId: string,
    input: ServingAssignmentUpdateRequest,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ServingAssignment | null>;
  listAvailability(
    query: ServingAvailabilityListQuery
  ): Promise<ListPage<ServingAvailabilityRecord>>;
  createAvailability(
    input: ServingAvailabilityCreateRecord,
    decide: ServingAvailabilityWriteDecision,
    audit: AuditLogBuilder<ServingAvailabilityRecord>
  ): Promise<ClientRequestResult<ServingAvailabilityRecord>>;
  listCheckIns(query: ServingCheckInListQuery): Promise<ListPage<ServingCheckInRecord>>;
  upsertCheckIn(
    assignmentId: string,
    input: ServingCheckInUpsertRequest,
    decide: ServingCheckInWriteDecision,
    audit: AuditLogBuilder<ServingCheckInRecord>
  ): Promise<ServingCheckInRecord | null>;
}

export type ServingAssignmentScheduleState = Pick<
  ServingAssignment,
  "id" | "userId" | "startsAt" | "endsAt" | "status"
>;

export type ServingRoleWriteContext = {
  roleId: string;
  currentTeamId: string;
  nextTeamId: string;
  nextTeamExists: boolean;
  assignmentIds: string[];
};

export type ServingRoleWriteDecision = (
  context: ServingRoleWriteContext
) => void;

export type ServingAssignmentWriteContext = {
  current: ServingAssignmentScheduleState | null;
  next: ServingAssignmentScheduleState;
  nextTeamId: string;
  nextRoleId: string;
  nextRoleTeamId: string | null;
  conflictingAssignmentIds: string[];
};

export type ServingAssignmentWriteDecision = (
  context: ServingAssignmentWriteContext
) => void;

export type ServingAvailabilityWriteContext = {
  userId: string;
  startsAt: string;
  endsAt: string;
  conflictingRecordIds: string[];
};

export type ServingAvailabilityWriteDecision = (
  context: ServingAvailabilityWriteContext
) => void;

export type ServingCheckInWriteContext = {
  assignment: ServingAssignmentScheduleState;
  current: ServingCheckInRecord | null;
  nextStatus: ServingCheckInRecord["status"];
};

export type ServingCheckInWriteDecision = (
  context: ServingCheckInWriteContext
) => void;
