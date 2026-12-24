import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listPrayerRequests } from "@/core/api/prayer_requests";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createPrayerListFilterForm,
  prayerListFilterSnapshot,
  samePrayerListFilters,
  type PrayerListFilterSnapshot
} from "../prayer_workspace_models";

type PrayerListQueryClient = Pick<QueryClient, "invalidateQueries">;

export function usePrayerListQuery(queryClient: PrayerListQueryClient) {
  const filters = reactive(createPrayerListFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createPrayerListFilterForm,
    snapshot: prayerListFilterSnapshot,
    same: samePrayerListFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const requestsQuery = useQuery({
    queryKey: ["prayer-requests", appliedFilters],
    queryFn: ({ queryKey }) =>
      listPrayerRequests({
        ...(queryKey[1] as PrayerListFilterSnapshot),
        limit: 50
      })
  });

  const requests = computed(() => requestsQuery.data.value ?? []);
  const initialError = computed(() =>
    requestsQuery.data.value === undefined ? requestsQuery.error.value : null
  );
  const refreshError = computed(() =>
    requestsQuery.data.value !== undefined ? requestsQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["prayer-requests", appliedFilters.value]
    });
  }

  return {
    filterState,
    filters,
    initialError,
    refreshError,
    refreshList,
    requests,
    requestsQuery
  };
}
