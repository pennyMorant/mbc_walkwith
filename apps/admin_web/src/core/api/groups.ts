import {
  groupApplicationListResponseSchema,
  groupApplicationSchema,
  groupApplicationReviewRequestSchema,
  groupMembershipAddRequestSchema,
  groupMembershipListResponseSchema,
  groupMembershipSchema,
  groupMembershipStatusSchema,
  groupMembershipUpdateRequestSchema,
  ministryGroupListResponseSchema,
  ministryGroupSchema,
  ministryGroupUpdateRequestSchema,
  ministryGroupCreateRequestSchema,
  type GroupApplication,
  type GroupApplicationListQuery,
  type GroupApplicationReviewRequest,
  type GroupMembership,
  type GroupMembershipListQuery,
  type GroupMembershipUpdateRequest,
  type MinistryGroup,
  type MinistryGroupListQuery,
  type MinistryGroupUpdateRequest,
  type MinistryGroupCreateRequest
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import type { AdminListPage } from "./list_pages";
import { pathSegment } from "./path_segments";

export type GroupListFilters = QueryWithSelectAll<
  QueryWithSelectAll<MinistryGroupListQuery, "status">,
  "visibility"
>;

export type GroupApplicationFilters = QueryWithSelectAll<
  GroupApplicationListQuery,
  "status"
>;

export type GroupMembershipFilters = QueryWithSelectAll<
  GroupMembershipListQuery,
  "status"
>;

export const groupMembershipStatusOptions =
  groupMembershipStatusSchema.options;

export async function listGroups(
  filters: GroupListFilters = {}
): Promise<AdminListPage<MinistryGroup>> {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? 50));
  appendParam(params, "query", filters.query);
  appendParam(params, "status", filters.status);
  appendParam(params, "visibility", filters.visibility);
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/groups?${params.toString()}`,
    ministryGroupListResponseSchema
  );
}

export async function createGroup(
  input: MinistryGroupCreateRequest
): Promise<MinistryGroup> {
  const payload = ministryGroupCreateRequestSchema.parse(input);
  return apiClient.postData("/admin/groups", payload, ministryGroupSchema);
}

export async function updateGroup(
  groupId: string,
  input: MinistryGroupUpdateRequest
): Promise<MinistryGroup> {
  const payload = ministryGroupUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/groups/${pathSegment(groupId)}`,
    payload,
    ministryGroupSchema
  );
}

export async function listGroupApplications(
  groupId: string,
  filters: GroupApplicationFilters = {}
): Promise<AdminListPage<GroupApplication>> {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? 100));
  appendParam(params, "query", filters.query);
  appendParam(params, "status", filters.status);
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/groups/${pathSegment(groupId)}/applications?${params.toString()}`,
    groupApplicationListResponseSchema
  );
}

export async function reviewGroupApplication(
  groupId: string,
  applicationId: string,
  input: GroupApplicationReviewRequest
): Promise<GroupApplication> {
  const payload = groupApplicationReviewRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/groups/${pathSegment(groupId)}/applications/${pathSegment(applicationId)}`,
    payload,
    groupApplicationSchema
  );
}

export async function listGroupMemberships(
  groupId: string,
  filters: GroupMembershipFilters = {}
): Promise<AdminListPage<GroupMembership>> {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? 100));
  appendParam(params, "query", filters.query);
  appendParam(params, "status", filters.status);
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/groups/${pathSegment(groupId)}/memberships?${params.toString()}`,
    groupMembershipListResponseSchema
  );
}

export async function addGroupMember(
  groupId: string,
  userId: string
): Promise<GroupMembership> {
  return apiClient.postData(
    `/admin/groups/${pathSegment(groupId)}/memberships`,
    groupMembershipAddRequestSchema.parse({ userId }),
    groupMembershipSchema
  );
}

export async function updateGroupMembership(
  groupId: string,
  userId: string,
  input: GroupMembershipUpdateRequest
): Promise<GroupMembership> {
  const payload = groupMembershipUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/groups/${pathSegment(groupId)}/memberships/${pathSegment(userId)}`,
    payload,
    groupMembershipSchema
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
