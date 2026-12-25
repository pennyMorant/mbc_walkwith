import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import {
  listBibleKnowledge,
  type BibleKnowledgeListFilters
} from "@/core/api/bible_knowledge";
import {
  nextAdminListCursor,
  useAdminListPages
} from "@/core/query/use_admin_list_pages";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  bibleKnowledgeFilterSnapshot,
  createBibleKnowledgeFilterForm,
  sameBibleKnowledgeFilters
} from "../bible_knowledge_workspace_models";

export function useBibleKnowledgeQuery() {
  const filters = reactive(createBibleKnowledgeFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createBibleKnowledgeFilterForm,
    snapshot: bibleKnowledgeFilterSnapshot,
    same: sameBibleKnowledgeFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const entitiesQuery = useInfiniteQuery({
    queryKey: computed(() => ["bible-knowledge", appliedFilters.value]),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) =>
      listBibleKnowledge({
        ...(queryKey[1] as BibleKnowledgeListFilters),
        ...(pageParam ? { cursor: pageParam } : {})
      }),
    getNextPageParam: nextAdminListCursor
  });

  const entityPages = useAdminListPages(entitiesQuery);
  const initialError = computed(() =>
    entitiesQuery.data.value === undefined ? entitiesQuery.error.value : null
  );
  const refreshError = computed(() =>
    entitiesQuery.data.value !== undefined ? entitiesQuery.error.value : null
  );

  return {
    appliedFilters,
    entityPages,
    entities: entityPages.items,
    entitiesQuery,
    filterState,
    filters,
    initialError,
    refreshError
  };
}
