import type { DiscipleshipJourney } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, reactive, type Ref } from "vue";

import {
  listDiscipleshipAssignments,
  listDiscipleshipJourneys,
  listDiscipleshipStages,
  listDiscipleshipTasks
} from "@/core/api/discipleship";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createDiscipleshipAssignmentFilterForm,
  createDiscipleshipJourneyFilterForm,
  sameDiscipleshipAssignmentFilters,
  sameDiscipleshipJourneyFilters,
  snapshotDiscipleshipAssignmentFilters,
  snapshotDiscipleshipJourneyFilters
} from "../discipleship_workspace_models";

export function useDiscipleshipQueries(
  selectedJourney: Ref<DiscipleshipJourney | null>
) {
  const filters = reactive(createDiscipleshipJourneyFilterForm());
  const journeyFilterState = useAdminFilters({
    form: filters,
    defaults: createDiscipleshipJourneyFilterForm,
    snapshot: snapshotDiscipleshipJourneyFilters,
    same: sameDiscipleshipJourneyFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = journeyFilterState.applied;
  const assignmentFilters = reactive(
    createDiscipleshipAssignmentFilterForm()
  );
  const assignmentFilterState = useAdminFilters({
    form: assignmentFilters,
    defaults: createDiscipleshipAssignmentFilterForm,
    snapshot: snapshotDiscipleshipAssignmentFilters,
    same: sameDiscipleshipAssignmentFilters
  });
  const appliedAssignmentFilters = assignmentFilterState.applied;

  const {
    query: journeysQuery,
    rows: journeys,
    pages: journeyPages
  } = usePagedListQuery({
    queryKey: () => ["discipleship-journeys", appliedFilters.value] as const,
    readPage: ([, filterSnapshot], cursor) =>
      listDiscipleshipJourneys({ ...filterSnapshot, limit: 100, cursor })
  });
  const {
    query: assignmentsQuery,
    rows: assignments,
    pages: assignmentPages
  } = usePagedListQuery({
    queryKey: () =>
      [
        "discipleship-assignments",
        selectedJourney.value?.id,
        appliedAssignmentFilters.value
      ] as const,
    enabled: () => Boolean(selectedJourney.value),
    readPage: ([, journeyId, filterSnapshot], cursor) =>
      listDiscipleshipAssignments({
        ...filterSnapshot,
        journeyId,
        limit: 100,
        cursor
      })
  });
  const stagesQuery = useQuery({
    queryKey: computed(() => [
      "discipleship-stages",
      selectedJourney.value?.id
    ]),
    enabled: computed(() => Boolean(selectedJourney.value)),
    queryFn: ({ queryKey }) => listDiscipleshipStages(queryKey[1] as string)
  });
  const tasksQuery = useQuery({
    queryKey: computed(() => [
      "discipleship-tasks",
      selectedJourney.value?.id
    ]),
    enabled: computed(() => Boolean(selectedJourney.value)),
    queryFn: ({ queryKey }) => listDiscipleshipTasks(queryKey[1] as string)
  });

  const stages = computed(() => stagesQuery.data.value ?? []);
  const tasks = computed(() => tasksQuery.data.value ?? []);
  const journeysPending = computed(() => journeysQuery.isPending.value);
  const assignmentsPending = computed(
    () => Boolean(selectedJourney.value) && assignmentsQuery.isPending.value
  );
  const structurePending = computed(
    () =>
      Boolean(selectedJourney.value) &&
      (stagesQuery.isPending.value || tasksQuery.isPending.value)
  );
  const journeysInitialError = initialError(journeysQuery);
  const journeysRefreshError = refreshError(journeysQuery);
  const assignmentsInitialError = initialError(assignmentsQuery);
  const assignmentsRefreshError = refreshError(assignmentsQuery);
  const structureInitialError = computed(
    () => initialErrorValue(stagesQuery) || initialErrorValue(tasksQuery)
  );
  const structureRefreshError = computed(
    () => refreshErrorValue(stagesQuery) || refreshErrorValue(tasksQuery)
  );

  function refreshStructure() {
    return Promise.all([stagesQuery.refetch(), tasksQuery.refetch()]);
  }

  return {
    assignmentFilterState,
    journeyFilterState,
    assignmentFilters,
    assignmentPages,
    assignments,
    assignmentsInitialError,
    assignmentsPending,
    assignmentsQuery,
    assignmentsRefreshError,
    filters,
    journeyPages,
    journeys,
    journeysInitialError,
    journeysPending,
    journeysQuery,
    journeysRefreshError,
    refreshStructure,
    stages,
    stagesQuery,
    structureInitialError,
    structurePending,
    structureRefreshError,
    tasksQuery,
    tasks
  };
}

function initialError(query: QueryState) {
  return computed(() => initialErrorValue(query));
}

function refreshError(query: QueryState) {
  return computed(() => refreshErrorValue(query));
}

function initialErrorValue(query: QueryState) {
  return query.data.value === undefined ? query.error.value : null;
}

function refreshErrorValue(query: QueryState) {
  return query.data.value !== undefined ? query.error.value : null;
}

type QueryState = {
  data: { value: unknown };
  error: { value: unknown };
};
