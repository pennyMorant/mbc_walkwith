import { computed, reactive } from "vue";

import { listCareRequests } from "@/core/api/care";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  careFilterSnapshot,
  type CareFilterDraft
} from "../care_workspace_models";

export function useCareListQuery() {
  const createFilters = (): CareFilterDraft => ({ query: "", status: "" });
  const filters = reactive(createFilters());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createFilters,
    snapshot: careFilterSnapshot,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;

  const {
    query: requestsQuery,
    rows: requests,
    pages
  } = usePagedListQuery({
    queryKey: () => ["care-requests", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listCareRequests({ ...filterSnapshot, cursor })
  });
  const initialError = computed(() =>
    requestsQuery.data.value === undefined ? requestsQuery.error.value : null
  );
  const refreshError = computed(() =>
    requestsQuery.data.value !== undefined ? requestsQuery.error.value : null
  );

  return {
    filterState,
    filters,
    initialError,
    pages,
    refreshError,
    requests,
    requestsQuery
  };
}
