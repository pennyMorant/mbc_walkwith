import type { JobStatus, JobType } from "@mbc/api-contracts";
import { useInfiniteQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listJobs, type JobListFilters } from "@/core/api/jobs";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

type JobQueryClient = Pick<QueryClient, "invalidateQueries">;

export function useJobQueueQuery(queryClient: JobQueryClient) {
  const createFilters = (): JobQueueFilterForm => ({
    status: "",
    type: "",
    sermonId: ""
  });
  const filters = reactive(createFilters());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createFilters,
    snapshot: filterSnapshot,
    same: sameFilters
  });
  const appliedFilters = filterState.applied;

  const jobsQuery = useInfiniteQuery({
    queryKey: ["admin-jobs", appliedFilters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) => {
      const snapshot = queryKey[1] as JobListFilters;
      return listJobs({
        ...snapshot,
        cursor: pageParam,
        limit: 50
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
  });

  const jobs = computed(
    () => jobsQuery.data.value?.pages.flatMap((page) => page.items) ?? []
  );
  const nextCursor = computed(
    () => jobsQuery.data.value?.pages.at(-1)?.nextCursor ?? null
  );

  function refreshJobs() {
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: ["admin-jobs", appliedFilters.value]
    });
  }

  function loadMore() {
    if (jobsQuery.hasNextPage.value && !jobsQuery.isFetchingNextPage.value) {
      void jobsQuery.fetchNextPage();
    }
  }

  return {
    filters,
    jobs,
    jobsQuery,
    nextCursor,
    filterState,
    loadMore,
    refreshJobs
  };
}

/**
 * The queue's filters. Every job kind works on a sermon, so the record
 * filter is a sermon picked by title; the request still names the record
 * by type and id.
 */
export type JobQueueFilterForm = {
  status: JobStatus | "";
  type: JobType | "";
  sermonId: string;
};

export function filterSnapshot(filters: JobQueueFilterForm): JobListFilters {
  return {
    status: filters.status,
    type: filters.type,
    resourceType: filters.sermonId ? "sermon" : "",
    resourceId: filters.sermonId,
    cursor: null,
    limit: 50
  };
}

function sameFilters(left: JobListFilters, right: JobListFilters) {
  return (
    left.status === right.status &&
    left.type === right.type &&
    left.resourceType === right.resourceType &&
    left.resourceId === right.resourceId
  );
}
