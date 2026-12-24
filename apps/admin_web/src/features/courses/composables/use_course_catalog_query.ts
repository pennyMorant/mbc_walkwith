import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listCourses } from "@/core/api/courses";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  courseCatalogFilterSnapshot,
  createCourseCatalogFilterForm,
  sameCourseCatalogFilters,
  type CourseCatalogFilterSnapshot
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
  const coursesQuery = useQuery({
    queryKey: ["courses", appliedFilters],
    queryFn: ({ queryKey }) =>
      listCourses({
        ...(queryKey[1] as CourseCatalogFilterSnapshot),
        limit: 50
      })
  });

  const courses = computed(() => coursesQuery.data.value ?? []);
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
    refreshList
  };
}
