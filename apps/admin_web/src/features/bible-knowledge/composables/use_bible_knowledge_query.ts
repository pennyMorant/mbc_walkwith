import { useQuery } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import {
  listBibleKnowledge,
  type BibleKnowledgeListFilters
} from "@/core/api/bible_knowledge";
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
  const entitiesQuery = useQuery({
    queryKey: computed(() => ["bible-knowledge", appliedFilters.value]),
    queryFn: ({ queryKey }) =>
      listBibleKnowledge(queryKey[1] as BibleKnowledgeListFilters)
  });

  const entities = computed(() => entitiesQuery.data.value ?? []);
  const initialError = computed(() =>
    entitiesQuery.data.value === undefined ? entitiesQuery.error.value : null
  );
  const refreshError = computed(() =>
    entitiesQuery.data.value !== undefined ? entitiesQuery.error.value : null
  );

  return {
    appliedFilters,
    entities,
    entitiesQuery,
    filterState,
    filters,
    initialError,
    refreshError
  };
}
