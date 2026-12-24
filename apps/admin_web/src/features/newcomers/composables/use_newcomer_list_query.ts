import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listNewcomers } from "@/core/api/newcomers";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createNewcomerListFilterForm,
  newcomerListFilterSnapshot,
  sameNewcomerListFilters,
  type NewcomerListFilterSnapshot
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
  const newcomersQuery = useQuery({
    queryKey: ["newcomers", appliedFilters],
    queryFn: ({ queryKey }) =>
      listNewcomers({
        ...(queryKey[1] as NewcomerListFilterSnapshot),
        limit: 100
      })
  });

  const newcomers = computed(() => newcomersQuery.data.value ?? []);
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
    refreshList
  };
}
