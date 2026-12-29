import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listNewcomers } from "@/core/api/newcomers";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createNewcomerListFilterForm,
  newcomerListFilterSnapshot,
  sameNewcomerListFilters
} from "../newcomer_workspace_models";

type NewcomerListQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useNewcomerListQuery(queryClient: NewcomerListQueryClient) {
  const filters = reactive(createNewcomerListFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createNewcomerListFilterForm,
    snapshot: newcomerListFilterSnapshot,
    same: sameNewcomerListFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const {
    query: newcomersQuery,
    rows: newcomers,
    pages
  } = usePagedListQuery({
    queryKey: () => ["newcomers", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listNewcomers({ ...filterSnapshot, limit: 100, cursor })
  });
  const initialError = computed(() =>
    newcomersQuery.data.value === undefined ? newcomersQuery.error.value : null
  );
  const refreshError = computed(() =>
    newcomersQuery.data.value !== undefined ? newcomersQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["newcomers", appliedFilters.value]
    });
  }

  return {
    filters,
    newcomers,
    newcomersQuery,
    initialError,
    refreshError,
    filterState,
    pages,
    refreshList
  };
}
