import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listGroups } from "@/core/api/groups";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createGroupCatalogFilterForm,
  groupCatalogFilterSnapshot,
  sameGroupCatalogFilters,
  type GroupCatalogFilterSnapshot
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
  const groupsQuery = useQuery({
    queryKey: ["groups", appliedFilters],
    queryFn: ({ queryKey }) =>
      listGroups({
        ...(queryKey[1] as GroupCatalogFilterSnapshot),
        limit: 50
      })
  });

  const groups = computed(() => groupsQuery.data.value ?? []);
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
    refreshList
  };
}
