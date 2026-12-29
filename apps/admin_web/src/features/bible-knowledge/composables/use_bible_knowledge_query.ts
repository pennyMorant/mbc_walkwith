import { computed, reactive } from "vue";

import { listBibleKnowledge } from "@/core/api/bible_knowledge";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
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
  const {
    query: entitiesQuery,
    rows: entities,
    pages: entityPages
  } = usePagedListQuery({
    queryKey: () => ["bible-knowledge", appliedFilters.value] as const,
    readPage: (queryKey, cursor) =>
      listBibleKnowledge({
        ...queryKey[1],
        ...(cursor ? { cursor } : {})
      })
  });

  const initialError = computed(() =>
    entitiesQuery.data.value === undefined ? entitiesQuery.error.value : null
  );
  const refreshError = computed(() =>
    entitiesQuery.data.value !== undefined ? entitiesQuery.error.value : null
  );

  return {
    appliedFilters,
    entityPages,
    entities,
    entitiesQuery,
    filterState,
    filters,
    initialError,
    refreshError
  };
}
