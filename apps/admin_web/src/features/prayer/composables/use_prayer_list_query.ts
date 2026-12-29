import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listPrayerRequests } from "@/core/api/prayer_requests";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createPrayerListFilterForm,
  prayerListFilterSnapshot,
  samePrayerListFilters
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
  const {
    query: requestsQuery,
    rows: requests,
    pages
  } = usePagedListQuery({
    queryKey: () => ["prayer-requests", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listPrayerRequests({ ...filterSnapshot, limit: 50, cursor })
  });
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
    pages,
    filters,
    initialError,
    refreshError,
    refreshList,
    requests,
    requestsQuery
  };
}
