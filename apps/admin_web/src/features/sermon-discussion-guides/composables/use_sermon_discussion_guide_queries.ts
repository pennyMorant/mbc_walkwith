import type { SermonDiscussionGuide } from "@mbc/api-contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, reactive, type Ref } from "vue";

import {
  listSermonDiscussionGuides,
  listSermonDiscussionResponses
} from "@/core/api/sermon_discussion_guides";
import {
  nextAdminListCursor,
  useAdminListPages
} from "@/core/query/use_admin_list_pages";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createSermonDiscussionGuideFilterForm,
  createSermonDiscussionResponseFilterForm,
  sameSermonDiscussionGuideFilters,
  sermonDiscussionGuideFilterSnapshot,
  type SermonDiscussionGuideFilterForm,
  type SermonDiscussionResponseFilterForm
} from "../sermon_discussion_guide_workspace_models";

export function useSermonDiscussionGuideQueries(
  selectedGuide: Ref<SermonDiscussionGuide | null>
) {
  const filters = reactive(createSermonDiscussionGuideFilterForm());
  const guideFilterState = useAdminFilters({
    form: filters,
    defaults: createSermonDiscussionGuideFilterForm,
    snapshot: sermonDiscussionGuideFilterSnapshot,
    same: sameSermonDiscussionGuideFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = guideFilterState.applied;
  const responseFilters = reactive(
    createSermonDiscussionResponseFilterForm()
  );
  const responseFilterState = useAdminFilters({
    form: responseFilters,
    defaults: createSermonDiscussionResponseFilterForm,
    snapshot: (form: SermonDiscussionResponseFilterForm) => ({ ...form })
  });
  const appliedResponseFilters = responseFilterState.applied;

  const guidesQuery = useInfiniteQuery({
    queryKey: computed(() => [
      "sermon-discussion-guides",
      appliedFilters.value
    ]),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) =>
      listSermonDiscussionGuides({
        ...(queryKey[1] as SermonDiscussionGuideFilterForm),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 100
      }),
    getNextPageParam: nextAdminListCursor
  });

  const responsesQuery = useInfiniteQuery({
    queryKey: computed(() => [
      "sermon-discussion-responses",
      selectedGuide.value?.id ?? "",
      appliedResponseFilters.value
    ]),
    enabled: computed(() => Boolean(selectedGuide.value)),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) =>
      listSermonDiscussionResponses(queryKey[1] as string, {
        ...(queryKey[2] as SermonDiscussionResponseFilterForm),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 100
      }),
    getNextPageParam: nextAdminListCursor
  });

  const guidePages = useAdminListPages(guidesQuery);
  const responsePages = useAdminListPages(responsesQuery);
  const guidesInitialError = computed(() =>
    guidesQuery.data.value === undefined ? guidesQuery.error.value : null
  );
  const guidesRefreshError = computed(() =>
    guidesQuery.data.value !== undefined ? guidesQuery.error.value : null
  );
  const responsesInitialError = computed(() =>
    responsesQuery.data.value === undefined ? responsesQuery.error.value : null
  );
  const responsesRefreshError = computed(() =>
    responsesQuery.data.value !== undefined ? responsesQuery.error.value : null
  );

  return {
    filters,
    guideFilterState,
    guidePages,
    guides: guidePages.items,
    guidesInitialError,
    guidesQuery,
    guidesRefreshError,
    responseFilterState,
    responseFilters,
    responsePages,
    responses: responsePages.items,
    responsesInitialError,
    responsesQuery,
    responsesRefreshError
  };
}
