import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listGroups } from "@/core/api/groups";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createGroupCatalogFilterForm,
  groupCatalogFilterSnapshot,
  sameGroupCatalogFilters
} from "../group_workspace_models";

type GroupCatalogQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useGroupCatalogQuery(queryClient: GroupCatalogQueryClient) {
  const filters = reactive(createGroupCatalogFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createGroupCatalogFilterForm,
    snapshot: groupCatalogFilterSnapshot,
    same: sameGroupCatalogFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const {
    query: groupsQuery,
    rows: groups,
    pages
  } = usePagedListQuery({
    queryKey: () => ["groups", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listGroups({ ...filterSnapshot, limit: 50, cursor })
  });
  const initialError = computed(() =>
    groupsQuery.data.value === undefined ? groupsQuery.error.value : null
  );
  const refreshError = computed(() =>
    groupsQuery.data.value !== undefined ? groupsQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["groups", appliedFilters.value]
    });
  }

  return {
    filters,
    groupsQuery,
    groups,
    initialError,
    refreshError,
    filterState,
    pages,
    refreshList
  };
}
