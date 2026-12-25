import type {
  MemberServingAssignmentListQuery,
  ServingAssignment,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest,
  ServingAssignmentUpsertRequest,
  ServingAvailabilityListQuery,
  ServingAvailabilityRecord,
  ServingAvailabilityUpsertRequest,
  ServingCheckInListQuery,
  ServingCheckInRecord,
  ServingCheckInUpsertRequest,
  ServingListQuery,
  ServingRole,
  ServingRoleUpdateRequest,
  ServingRoleUpsertRequest,
  ServingTeam,
  ServingTeamUpdateRequest,
  ServingTeamUpsertRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

/**
 * Every change records the row audit builds from its result in the change's
 * transaction: the change and its audit commit or roll back together.
 */
export interface ServingRepository {
  listTeams(query: ServingListQuery): Promise<ServingTeam[]>;
  getTeamById(teamId: string): Promise<ServingTeam | null>;
  createTeam(
    input: ServingTeamUpsertRequest,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ServingTeam>;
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
    input: ServingRoleUpsertRequest,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ServingRole | null>;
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
    input: ServingAssignmentUpsertRequest,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ServingAssignment>;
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
    userId: string,
    input: ServingAvailabilityUpsertRequest,
    decide: ServingAvailabilityWriteDecision,
    audit: AuditLogBuilder<ServingAvailabilityRecord>
  ): Promise<ServingAvailabilityRecord>;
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
