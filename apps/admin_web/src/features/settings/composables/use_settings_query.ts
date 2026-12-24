import { useQuery, type QueryClient } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import { listSettings } from "@/core/api/settings";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  createSettingsFilterForm,
  sameSettingsFilters,
  settingsFilterSnapshot,
  type SettingsFilterSnapshot
} from "../settings_workspace_models";

type SettingsQueryClient = Pick<QueryClient, "invalidateQueries">;

/**
 * The settings list and its filters: the category applies when chosen and
 * the search once typing pauses (the shared filter behaviour). Editing a
 * setting keeps its own explicit Save.
 */
export function useSettingsQuery(queryClient: SettingsQueryClient) {
  const filters = reactive(createSettingsFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createSettingsFilterForm,
    snapshot: settingsFilterSnapshot,
    same: sameSettingsFilters,
    searchKeys: ["query"]
  });
  const appliedFilters = filterState.applied;

  const settingsQuery = useQuery({
    queryKey: ["settings", appliedFilters],
    queryFn: ({ queryKey }) =>
      listSettings({
        ...(queryKey[1] as SettingsFilterSnapshot),
        limit: 100
      })
  });

  const settings = computed(() => settingsQuery.data.value ?? []);

  function refreshList() {
    return queryClient.invalidateQueries({
      exact: true,
      queryKey: ["settings", appliedFilters.value]
    });
  }

  return {
    filters,
    filterState,
    settingsQuery,
    settings,
    refreshList
  };
}
