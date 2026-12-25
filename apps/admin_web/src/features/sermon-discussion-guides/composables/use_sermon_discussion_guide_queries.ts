import type { SermonDiscussionGuide } from "@mbc/api-contracts";
import { computed, reactive, type Ref } from "vue";

import {
  listSermonDiscussionGuides,
  listSermonDiscussionResponses
} from "@/core/api/sermon_discussion_guides";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createSermonDiscussionGuideFilterForm,
  createSermonDiscussionResponseFilterForm,
  sameSermonDiscussionGuideFilters,
  sermonDiscussionGuideFilterSnapshot,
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

  const {
    query: guidesQuery,
    rows: guides,
    pages: guidePages
  } = usePagedListQuery({
    queryKey: () => [
      "sermon-discussion-guides",
      appliedFilters.value
    ] as const,
    readPage: (queryKey, cursor) =>
      listSermonDiscussionGuides({
        ...queryKey[1],
        ...(cursor ? { cursor } : {}),
        limit: 100
      })
  });

  const {
    query: responsesQuery,
    rows: responses,
    pages: responsePages
  } = usePagedListQuery({
    queryKey: () => [
      "sermon-discussion-responses",
      selectedGuide.value?.id ?? "",
      appliedResponseFilters.value
    ] as const,
    enabled: computed(() => Boolean(selectedGuide.value)),
    readPage: (queryKey, cursor) =>
      listSermonDiscussionResponses(queryKey[1], {
        ...queryKey[2],
        ...(cursor ? { cursor } : {}),
        limit: 100
      })
  });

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
    guides,
    guidesInitialError,
    guidesQuery,
    guidesRefreshError,
    responseFilterState,
    responseFilters,
    responsePages,
    responses,
    responsesInitialError,
    responsesQuery,
    responsesRefreshError
  };
}
