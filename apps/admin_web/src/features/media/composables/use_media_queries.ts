import type { MediaCleanupStatus } from "@mbc/api-contracts";
import { useInfiniteQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, type ComputedRef } from "vue";

import {
  listMediaAssets,
  listMediaCleanupTasks
} from "@/core/api/media";
import {
  nextAdminListCursor,
  useAdminListPages
} from "@/core/query/use_admin_list_pages";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createMediaLibraryFilterForm,
  mediaLibraryFilterSnapshot,
  sameMediaLibraryFilters,
  type MediaLibraryFilterSnapshot
} from "../media_workspace_models";

type MediaQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useMediaLibraryQuery(queryClient: MediaQueryClient) {
  const filters = reactive(createMediaLibraryFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createMediaLibraryFilterForm,
    snapshot: mediaLibraryFilterSnapshot,
    same: sameMediaLibraryFilters
  });
  const appliedFilters = filterState.applied;
  const assetsQuery = useInfiniteQuery({
    queryKey: ["admin-media-assets", appliedFilters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) => {
      const snapshot = queryKey[1] as MediaLibraryFilterSnapshot;
      return listMediaAssets({
        kind: "image",
        ...(snapshot.visibility ? { visibility: snapshot.visibility } : {}),
        ...(snapshot.consentStatus
          ? { consentStatus: snapshot.consentStatus }
          : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 100
      });
    },
    getNextPageParam: nextAdminListCursor
  });
  const pages = useAdminListPages(assetsQuery);
  const initialError = computed(() =>
    assetsQuery.data.value === undefined ? assetsQuery.error.value : null
  );
  const refreshError = computed(() =>
    assetsQuery.data.value !== undefined ? assetsQuery.error.value : null
  );

  function refresh() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["admin-media-assets", appliedFilters.value]
    });
  }

  return {
    assets: pages.items,
    assetsQuery,
    filterState,
    filters,
    initialError,
    pages,
    refresh,
    refreshError
  };
}

export function useMediaCleanupQuery(
  queryClient: MediaQueryClient,
  enabled: ComputedRef<boolean>
) {
  // The status select applies as soon as it is chosen.
  const status = ref<MediaCleanupStatus | "">("failed");
  const cleanupQuery = useInfiniteQuery({
    queryKey: ["admin-media-cleanup-tasks", status],
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) =>
      listMediaCleanupTasks({
        status: queryKey[1] as MediaCleanupStatus | "",
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 50
      }),
    getNextPageParam: nextAdminListCursor
  });
  const pages = useAdminListPages(cleanupQuery);
  const initialError = computed(() =>
    cleanupQuery.data.value === undefined ? cleanupQuery.error.value : null
  );
  const refreshError = computed(() =>
    cleanupQuery.data.value !== undefined ? cleanupQuery.error.value : null
  );

  function refresh() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["admin-media-cleanup-tasks", status.value]
    });
  }

  return {
    cleanupQuery,
    initialError,
    pages,
    refresh,
    refreshError,
    status,
    tasks: pages.items
  };
}
