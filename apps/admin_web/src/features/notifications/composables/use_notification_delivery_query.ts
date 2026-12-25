import { useInfiniteQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listNotificationDeliveries } from "@/core/api/notifications";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createNotificationDeliveryFilterForm,
  notificationDeliveryFilterSnapshot,
  sameNotificationDeliveryFilters,
  type NotificationDeliveryFilterSnapshot
} from "../notification_delivery_workspace_models";

type NotificationQueryClient = Pick<
  QueryClient,
  "invalidateQueries" | "resetQueries"
>;

export function useNotificationDeliveryQuery(
  queryClient: NotificationQueryClient
) {
  const filters = reactive(createNotificationDeliveryFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createNotificationDeliveryFilterForm,
    snapshot: notificationDeliveryFilterSnapshot,
    same: sameNotificationDeliveryFilters
  });
  const appliedFilters = filterState.applied;

  const deliveriesQuery = useInfiniteQuery({
    queryKey: ["admin-notification-deliveries", appliedFilters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) => {
      const filterSnapshot =
        queryKey[1] as NotificationDeliveryFilterSnapshot;
      return listNotificationDeliveries({
        ...filterSnapshot,
        cursor: pageParam,
        limit: 50
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
  });

  const deliveries = computed(
    () =>
      deliveriesQuery.data.value?.pages.flatMap((page) => page.items) ?? []
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["admin-notification-deliveries", appliedFilters.value]
    });
  }

  function restartList() {
    return queryClient.resetQueries({
      exact: true,
      queryKey: ["admin-notification-deliveries", appliedFilters.value]
    });
  }

  /** Waits for a running refresh, which reading a further page would cancel. */
  function loadMore() {
    if (
      deliveriesQuery.hasNextPage.value &&
      !deliveriesQuery.isFetching.value
    ) {
      return deliveriesQuery.fetchNextPage();
    }
  }

  return {
    filters,
    appliedFilters,
    deliveriesQuery,
    deliveries,
    filterState,
    refreshList,
    restartList,
    loadMore
  };
}
