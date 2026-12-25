import type { QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listCourses } from "@/core/api/courses";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  courseCatalogFilterSnapshot,
  createCourseCatalogFilterForm,
  sameCourseCatalogFilters
} from "../course_workspace_models";

type CourseCatalogQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useCourseCatalogQuery(queryClient: CourseCatalogQueryClient) {
  const filters = reactive(createCourseCatalogFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createCourseCatalogFilterForm,
    snapshot: courseCatalogFilterSnapshot,
    same: sameCourseCatalogFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;
  const {
    query: coursesQuery,
    rows: courses,
    pages
  } = usePagedListQuery({
    queryKey: () => ["courses", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listCourses({ ...filterSnapshot, limit: 50, cursor })
  });
  const initialError = computed(() =>
    coursesQuery.data.value === undefined ? coursesQuery.error.value : null
  );
  const refreshError = computed(() =>
    coursesQuery.data.value !== undefined ? coursesQuery.error.value : null
  );

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["courses", appliedFilters.value]
    });
  }

  return {
    filters,
    coursesQuery,
    courses,
    initialError,
    refreshError,
    filterState,
    pages,
    refreshList
  };
}
