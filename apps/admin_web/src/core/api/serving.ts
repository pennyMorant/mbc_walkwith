import {
  servingAdminAssignmentCreateRequestSchema,
  servingAdminAssignmentUpdateRequestSchema,
  servingAdminAvailabilityCreateRequestSchema,
  servingAssignmentListResponseSchema,
  servingAssignmentSchema,
  servingAvailabilityListResponseSchema,
  servingAvailabilityRecordSchema,
  servingCheckInListResponseSchema,
  servingCheckInRecordSchema,
  servingCheckInUpsertRequestSchema,
  servingMemberListResponseSchema,
  servingRoleListResponseSchema,
  servingRoleSchema,
  servingRoleUpdateRequestSchema,
  servingRoleCreateRequestSchema,
  servingTeamListResponseSchema,
  servingTeamSchema,
  servingTeamUpdateRequestSchema,
  servingTeamCreateRequestSchema,
  type MemberListQuery,
  type ServingAdminAssignmentCreateRequest,
  type ServingAdminAssignmentUpdateRequest,
  type ServingAdminAvailabilityCreateRequest,
  type ServingAssignment,
  type ServingAssignmentListQuery,
  type ServingAvailabilityListQuery,
  type ServingAvailabilityRecord,
  type ServingCheckInListQuery,
  type ServingCheckInRecord,
  type ServingCheckInUpsertRequest,
  type ServingMemberOption,
  type ServingRole,
  type ServingRoleUpdateRequest,
  type ServingRoleCreateRequest,
  type ServingListQuery,
  type ServingStatus,
  type ServingTeam,
  type ServingTeamUpdateRequest,
  type ServingTeamCreateRequest
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import type { AdminListPage } from "./list_pages";
import { pathSegment } from "./path_segments";

export type ServingFilters = QueryWithSelectAll<ServingListQuery, "status">;

export type ServingRoleFilters = ServingFilters & {
  teamId?: string;
};

export type ServingAssignmentFilters = QueryWithSelectAll<
  ServingAssignmentListQuery,
  "status"
>;

export type ServingMemberFilters = QueryWithSelectAll<
  MemberListQuery,
  "status"
>;

export type ServingAvailabilityFilters = QueryWithSelectAll<
  ServingAvailabilityListQuery,
  "status"
>;

export type ServingCheckInFilters = QueryWithSelectAll<
  ServingCheckInListQuery,
  "status"
>;

export async function listServingMembers(
  filters: ServingMemberFilters = {}
): Promise<AdminListPage<ServingMemberOption>> {
  const params = buildParams(filters, 100);
  return apiClient.getData(
    `/admin/serving/members?${params.toString()}`,
    servingMemberListResponseSchema
  );
}

export async function listServingTeams(
  filters: ServingFilters = {}
): Promise<ServingTeam[]> {
  const params = buildParams(filters, 100);
  return (
    await apiClient.getData(
      `/admin/serving/teams?${params.toString()}`,
      servingTeamListResponseSchema
    )
  ).items;
}

export async function createServingTeam(
  input: ServingTeamCreateRequest
): Promise<ServingTeam> {
  const payload = servingTeamCreateRequestSchema.parse(input);
  return apiClient.postData("/admin/serving/teams", payload, servingTeamSchema);
}

export async function updateServingTeam(
  teamId: string,
  input: ServingTeamUpdateRequest
): Promise<ServingTeam> {
  const payload = servingTeamUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/serving/teams/${pathSegment(teamId)}`,
    payload,
    servingTeamSchema
  );
}

export async function listServingRoles(
  filters: ServingRoleFilters = {}
): Promise<ServingRole[]> {
  const params = buildParams(filters, 100);
  appendParam(params, "teamId", filters.teamId);
  return (
    await apiClient.getData(
      `/admin/serving/roles?${params.toString()}`,
      servingRoleListResponseSchema
    )
  ).items;
}

export async function createServingRole(
  input: ServingRoleCreateRequest
): Promise<ServingRole> {
  const payload = servingRoleCreateRequestSchema.parse(input);
  return apiClient.postData("/admin/serving/roles", payload, servingRoleSchema);
}

export async function updateServingRole(
  roleId: string,
  input: ServingRoleUpdateRequest
): Promise<ServingRole> {
  const payload = servingRoleUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/serving/roles/${pathSegment(roleId)}`,
    payload,
    servingRoleSchema
  );
}

export async function listServingAssignments(
  filters: ServingAssignmentFilters = {}
): Promise<AdminListPage<ServingAssignment>> {
  const params = buildParams(filters, 100);
  appendParam(params, "userId", filters.userId);
  return apiClient.getData(
    `/admin/serving/assignments?${params.toString()}`,
    servingAssignmentListResponseSchema
  );
}

export async function createServingAssignment(
  input: ServingAdminAssignmentCreateRequest
): Promise<ServingAssignment> {
  const payload = servingAdminAssignmentCreateRequestSchema.parse(input);
  return apiClient.postData(
    "/admin/serving/assignments",
    payload,
    servingAssignmentSchema
  );
}

export async function updateServingAssignment(
  assignmentId: string,
  input: ServingAdminAssignmentUpdateRequest
): Promise<ServingAssignment> {
  const payload = servingAdminAssignmentUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/serving/assignments/${pathSegment(assignmentId)}`,
    payload,
    servingAssignmentSchema
  );
}

export async function listServingAvailability(
  filters: ServingAvailabilityFilters = {}
): Promise<AdminListPage<ServingAvailabilityRecord>> {
  const params = buildParams(filters, 100);
  appendParam(params, "userId", filters.userId);
  appendParam(params, "from", filters.from);
  appendParam(params, "to", filters.to);
  return apiClient.getData(
    `/admin/serving/availability?${params.toString()}`,
    servingAvailabilityListResponseSchema
  );
}

export async function createServingAvailability(
  input: ServingAdminAvailabilityCreateRequest
): Promise<ServingAvailabilityRecord> {
  const payload = servingAdminAvailabilityCreateRequestSchema.parse(input);
  return apiClient.postData(
    "/admin/serving/availability",
    payload,
    servingAvailabilityRecordSchema
  );
}

export async function listServingCheckIns(
  filters: ServingCheckInFilters = {}
): Promise<AdminListPage<ServingCheckInRecord>> {
  const params = buildParams(filters, 100);
  appendParam(params, "assignmentId", filters.assignmentId);
  appendParam(params, "userId", filters.userId);
  return apiClient.getData(
    `/admin/serving/check-ins?${params.toString()}`,
    servingCheckInListResponseSchema
  );
}

export async function updateServingCheckIn(
  assignmentId: string,
  input: ServingCheckInUpsertRequest
): Promise<ServingCheckInRecord> {
  const payload = servingCheckInUpsertRequestSchema.parse(input);
  return apiClient.postData(
    `/admin/serving/assignments/${pathSegment(assignmentId)}/check-in`,
    payload,
    servingCheckInRecordSchema
  );
}

function buildParams(
  filters: {
    query?: string | undefined;
    status?: string | undefined;
    limit?: number | undefined;
    cursor?: string | undefined;
  },
  defaultLimit: number
) {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? defaultLimit));
  appendParam(params, "query", filters.query);
  appendParam(params, "status", filters.status);
  appendParam(params, "cursor", filters.cursor);
  return params;
}

function appendParam(
  params: URLSearchParams,
  key: string,
  value: string | null | undefined
) {
  const clean = value?.trim();
  if (clean) {
    params.set(key, clean);
  }
}
