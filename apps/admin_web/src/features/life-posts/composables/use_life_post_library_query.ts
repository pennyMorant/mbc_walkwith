import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listLifePosts } from "@/core/api/life_posts";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createLifePostLibraryFilterForm,
  lifePostLibraryFilterSnapshot,
  sameLifePostLibraryFilters
} from "../life_post_library_models";

type LifePostLibraryQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useLifePostLibraryQuery(
  queryClient: LifePostLibraryQueryClient
) {
  const filters = reactive(createLifePostLibraryFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createLifePostLibraryFilterForm,
    snapshot: lifePostLibraryFilterSnapshot,
    same: sameLifePostLibraryFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;

  const {
    query: postsQuery,
    rows: posts,
    pages
  } = usePagedListQuery({
    queryKey: () => ["life-posts", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listLifePosts({ ...filterSnapshot, limit: 50, cursor })
  });
  const initialError = computed(() =>
    postsQuery.data.value === undefined ? postsQuery.error.value : null
  );
  const refreshError = computed(() =>
    postsQuery.data.value !== undefined ? postsQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["life-posts", appliedFilters.value]
    });
  }

  return {
    filters,
    filterState,
    appliedFilters,
    postsQuery,
    posts,
    pages,
    initialError,
    refreshError,
    refreshList
  };
}
