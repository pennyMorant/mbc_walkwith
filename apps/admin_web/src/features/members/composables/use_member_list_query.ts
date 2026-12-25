import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listMembers } from "@/core/api/members";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createMemberFilterDraft,
  memberFilterSnapshot,
  sameMemberFilters
} from "../member_workspace_models";

type MemberListQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useMemberListQuery(queryClient: MemberListQueryClient) {
  const filters = reactive(createMemberFilterDraft());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createMemberFilterDraft,
    snapshot: memberFilterSnapshot,
    same: sameMemberFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const {
    query: membersQuery,
    rows: members,
    pages
  } = usePagedListQuery({
    queryKey: () => ["members", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listMembers({ ...filterSnapshot, cursor })
  });
  const initialError = computed(() =>
    membersQuery.data.value === undefined ? membersQuery.error.value : null
  );
  const refreshError = computed(() =>
    membersQuery.data.value !== undefined ? membersQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["members", appliedFilters.value]
    });
  }

  return {
    filters,
    members,
    membersQuery,
    initialError,
    refreshError,
    filterState,
    pages,
    refreshList
  };
}
