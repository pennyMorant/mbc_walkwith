import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listLifePosts } from "@/core/api/life_posts";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createLifePostLibraryFilterForm,
  lifePostLibraryFilterSnapshot,
  sameLifePostLibraryFilters,
  type LifePostLibraryFilterSnapshot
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

  const postsQuery = useQuery({
    queryKey: ["life-posts", appliedFilters],
    queryFn: ({ queryKey }) =>
      listLifePosts({
        ...(queryKey[1] as LifePostLibraryFilterSnapshot),
        limit: 50
      })
  });

  const posts = computed(() => postsQuery.data.value ?? []);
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
    initialError,
    refreshError,
    refreshList
  };
}
