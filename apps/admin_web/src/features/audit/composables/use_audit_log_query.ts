import { useInfiniteQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listAuditLogs } from "@/core/api/audit_logs";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  auditLogFilterSnapshot,
  auditLogListFilters,
  createAuditLogFilterForm,
  sameAuditLogFilters,
  type AuditLogFilterSnapshot
} from "../audit_log_workspace_models";

type AuditQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useAuditLogQuery(queryClient: AuditQueryClient) {
  const filters = reactive(createAuditLogFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createAuditLogFilterForm,
    snapshot: auditLogFilterSnapshot,
    same: sameAuditLogFilters,
    // Action, record type and who did it are picked; the record id is typed.
    textKeys: ["resourceId"]
  });
  const appliedFilters = filterState.applied;

  const logsQuery = useInfiniteQuery({
    queryKey: ["audit-logs", appliedFilters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) => {
      const snapshot = queryKey[1] as AuditLogFilterSnapshot;
      return listAuditLogs({
        ...auditLogListFilters(snapshot),
        cursor: pageParam,
        limit: 50
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
  });

  const logs = computed(
    () => logsQuery.data.value?.pages.flatMap((page) => page.items) ?? []
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["audit-logs", appliedFilters.value]
    });
  }

  /** Waits for a running refresh, which reading a further page would cancel. */
  function loadMore() {
    if (
      logsQuery.hasNextPage.value &&
      !logsQuery.isFetching.value
    ) {
      return logsQuery.fetchNextPage();
    }
  }

  return {
    filters,
    logsQuery,
    logs,
    filterState,
    refreshList,
    loadMore
  };
}
