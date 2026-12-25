import type { MediaCleanupStatus } from "@mbc/api-contracts";
import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, type ComputedRef } from "vue";

import {
  listMediaAssets,
  listMediaCleanupTasks
} from "@/core/api/media";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createMediaLibraryFilterForm,
  mediaLibraryFilterSnapshot,
  sameMediaLibraryFilters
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
  const { query: assetsQuery, rows: assets, pages } = usePagedListQuery({
    queryKey: () => ["admin-media-assets", appliedFilters.value] as const,
    readPage: (queryKey, cursor) => {
      const snapshot = queryKey[1];
      return listMediaAssets({
        kind: "image",
        ...(snapshot.visibility ? { visibility: snapshot.visibility } : {}),
        ...(snapshot.consentStatus
          ? { consentStatus: snapshot.consentStatus }
          : {}),
        ...(cursor ? { cursor } : {}),
        limit: 100
      });
    }
  });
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
    assets,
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
  const {
    query: cleanupQuery,
    rows: tasks,
    pages
  } = usePagedListQuery({
    queryKey: () => ["admin-media-cleanup-tasks", status.value] as const,
    enabled,
    readPage: (queryKey, cursor) =>
      listMediaCleanupTasks({
        status: queryKey[1],
        ...(cursor ? { cursor } : {}),
        limit: 50
      })
  });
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
    tasks
  };
}
