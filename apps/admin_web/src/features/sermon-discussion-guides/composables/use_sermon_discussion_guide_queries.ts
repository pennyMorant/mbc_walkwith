import type {
  SermonDiscussionGuide,
  SermonDiscussionResponse
} from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, reactive, type Ref } from "vue";

import {
  listSermonDiscussionGuides,
  listSermonDiscussionResponses
} from "@/core/api/sermon_discussion_guides";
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

  const guidesQuery = useQuery({
    queryKey: computed(() => [
      "sermon-discussion-guides",
      appliedFilters.value
    ]),
    queryFn: ({ queryKey }) =>
      listSermonDiscussionGuides({
        ...(queryKey[1] as SermonDiscussionGuideFilterForm),
        limit: 100
      })
  });

  const responsesQuery = useQuery({
    queryKey: computed(() => [
      "sermon-discussion-responses",
      selectedGuide.value?.id ?? "",
      appliedResponseFilters.value
    ]),
    enabled: computed(() => Boolean(selectedGuide.value)),
    queryFn: ({ queryKey }) =>
      listSermonDiscussionResponses(queryKey[1] as string, {
        ...(queryKey[2] as SermonDiscussionResponseFilterForm),
        limit: 100
      })
  });

  const guides = computed(() => guidesQuery.data.value ?? []);
  const responses = computed<SermonDiscussionResponse[]>(
    () => responsesQuery.data.value ?? []
  );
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
    guides,
    guidesInitialError,
    guidesQuery,
    guidesRefreshError,
    responseFilterState,
    responseFilters,
    responses,
    responsesInitialError,
    responsesQuery,
    responsesRefreshError
  };
}
