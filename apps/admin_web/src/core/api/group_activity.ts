import {
  groupAttendanceSaveRequestSchema,
  groupAttendanceSchema,
  groupMaterialAssignmentCreateRequestSchema,
  groupMaterialAssignmentListResponseSchema,
  groupMaterialAssignmentSchema,
  groupMaterialAssignmentUpdateRequestSchema,
  groupMaterialTypeSchema,
  groupMeetingListResponseSchema,
  groupTaskStatusSchema,
  type GroupAttendance,
  type GroupAttendanceSaveRequest,
  type GroupMaterialAssignment,
  type GroupMaterialAssignmentCreateRequest,
  type GroupMaterialAssignmentListQuery,
  type GroupMaterialAssignmentUpdateRequest,
  type GroupMeetingListResponse
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import type { AdminListPage } from "./list_pages";
import { pathSegment } from "./path_segments";

export type GroupMaterialFilters = QueryWithSelectAll<
  QueryWithSelectAll<GroupMaterialAssignmentListQuery, "status">,
  "materialType"
>;

export const groupMaterialTypeOptions = groupMaterialTypeSchema.options;
export const groupTaskStatusOptions = groupTaskStatusSchema.options;

export async function listGroupMaterials(
  groupId: string,
  filters: GroupMaterialFilters = {}
): Promise<AdminListPage<GroupMaterialAssignment>> {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? 100));
  appendParam(params, "status", filters.status);
  appendParam(params, "materialType", filters.materialType);
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/groups/${pathSegment(groupId)}/materials?${params.toString()}`,
    groupMaterialAssignmentListResponseSchema
  );
}

export async function createGroupMaterial(
  groupId: string,
  input: GroupMaterialAssignmentCreateRequest
): Promise<GroupMaterialAssignment> {
  const payload = groupMaterialAssignmentCreateRequestSchema.parse(input);
  return apiClient.postData(
    `/admin/groups/${pathSegment(groupId)}/materials`,
    payload,
    groupMaterialAssignmentSchema
  );
}

export async function updateGroupMaterial(
  groupId: string,
  assignmentId: string,
  input: GroupMaterialAssignmentUpdateRequest
): Promise<GroupMaterialAssignment> {
  const payload = groupMaterialAssignmentUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/groups/${pathSegment(groupId)}/materials/${pathSegment(assignmentId)}`,
    payload,
    groupMaterialAssignmentSchema
  );
}

export async function listGroupMeetings(
  groupId: string,
  cursor?: string
): Promise<GroupMeetingListResponse> {
  const params = new URLSearchParams();
  params.set("limit", "20");
  appendParam(params, "cursor", cursor);
  return apiClient.getData(
    `/admin/groups/${pathSegment(groupId)}/attendance?${params.toString()}`,
    groupMeetingListResponseSchema
  );
}

export async function getGroupAttendance(
  groupId: string,
  date: string
): Promise<GroupAttendance> {
  return apiClient.getData(
    `/admin/groups/${pathSegment(groupId)}/attendance/${pathSegment(date)}`,
    groupAttendanceSchema
  );
}

export async function saveGroupAttendance(
  groupId: string,
  date: string,
  input: GroupAttendanceSaveRequest
): Promise<GroupAttendance> {
  const payload = groupAttendanceSaveRequestSchema.parse(input);
  return apiClient.putData(
    `/admin/groups/${pathSegment(groupId)}/attendance/${pathSegment(date)}`,
    payload,
    groupAttendanceSchema
  );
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
