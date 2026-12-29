import {
  type MemberApproval,
  memberApprovalListResponseSchema,
  type MemberApprovalRequest,
  memberApprovalResponseSchema,
  memberCreateRequestSchema,
  memberListResponseSchema,
  memberProfileSchema,
  memberUpdateRequestSchema,
  type MemberCreateRequest,
  type MemberListItem,
  type MemberListQuery,
  type MemberProfile,
  type MemberUpdateRequest
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import type { AdminListPage } from "./list_pages";
import { pathSegment } from "./path_segments";

export type MemberListFilters = QueryWithSelectAll<
  MemberListQuery,
  "status"
>;

export async function listMembers(
  filters: MemberListFilters = {}
): Promise<AdminListPage<MemberListItem>> {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit ?? 50));
  appendParam(params, "query", filters.query);
  appendParam(params, "status", filters.status);
  appendParam(params, "fellowshipGroupId", filters.fellowshipGroupId);
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/members?${params.toString()}`,
    memberListResponseSchema
  );
}

export async function getMember(memberId: string): Promise<MemberProfile> {
  return apiClient.getData(
    `/admin/members/${pathSegment(memberId)}`,
    memberProfileSchema
  );
}

export async function createMember(
  input: MemberCreateRequest
): Promise<MemberProfile> {
  const payload = memberCreateRequestSchema.parse(input);
  return apiClient.postData("/admin/members", payload, memberProfileSchema);
}

export async function updateMember(
  memberId: string,
  input: MemberUpdateRequest
): Promise<MemberProfile> {
  const payload = memberUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/members/${pathSegment(memberId)}`,
    payload,
    memberProfileSchema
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

export async function listMemberApprovals(): Promise<MemberApproval[]> {
  const { items } = await apiClient.getData(
    "/admin/member-approvals",
    memberApprovalListResponseSchema
  );
  return items;
}

export function reviewMember(memberId: string, input: MemberApprovalRequest) {
  return apiClient.postData(
    `/admin/member-approvals/${pathSegment(memberId)}`,
    input,
    memberApprovalResponseSchema
  );
}
