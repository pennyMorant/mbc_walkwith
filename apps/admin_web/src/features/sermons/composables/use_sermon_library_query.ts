import { useInfiniteQuery, useQuery } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import {
  getSermonDiscoveryFacets,
  listAdminSermons
} from "@/core/api/sermons";
import { refreshAdminNameOptions } from "@/core/query/use_admin_name_options";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import {
  createSermonLibraryFilterForm,
  sameSermonLibraryFilters,
  sermonLibraryFilterSnapshot,
  type SermonLibraryFilterSnapshot
} from "../sermon_library_models";

type QueryClientLike = {
  invalidateQueries(input: { exact?: boolean; queryKey: unknown[] }): unknown;
};

export function useSermonLibraryQuery(queryClient: QueryClientLike) {
  const filters = reactive(createSermonLibraryFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createSermonLibraryFilterForm,
    snapshot: sermonLibraryFilterSnapshot,
    same: sameSermonLibraryFilters,
    searchKeys: ["query"],
    textKeys: ["speaker", "series", "topic"]
  });
  const appliedFilters = filterState.applied;

  const sermonsQuery = useInfiniteQuery({
    queryKey: ["admin-sermons", appliedFilters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) => {
      const filterSnapshot = queryKey[1] as SermonLibraryFilterSnapshot;
      return listAdminSermons({
        ...filterSnapshot,
        cursor: pageParam,
        limit: 20
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
  });

  const facetsQuery = useQuery({
    queryKey: ["sermon-discovery-facets"],
    queryFn: getSermonDiscoveryFacets,
    staleTime: 5 * 60 * 1000
  });

  const topicOptions = computed(() => facetsQuery.data.value?.topics ?? []);

  const sermons = computed(
    () => sermonsQuery.data.value?.pages.flatMap((page) => page.items) ?? []
  );
  const nextCursor = computed(
    () => sermonsQuery.data.value?.pages.at(-1)?.nextCursor ?? null
  );

  /** After any change to a sermon: the library and the pickers' titles. */
  function refreshList() {
    void refreshAdminNameOptions(queryClient);
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["admin-sermons", appliedFilters.value]
    });
  }

  /** Waits for a running refresh, which reading a further page would cancel. */
  function loadMore() {
    if (
      sermonsQuery.hasNextPage.value &&
      !sermonsQuery.isFetching.value
    ) {
      void sermonsQuery.fetchNextPage();
    }
  }

  return {
    filterState,
    filters,
    sermonsQuery,
    facetsQuery,
    topicOptions,
    sermons,
    nextCursor,
    refreshList,
    loadMore
  };
}
