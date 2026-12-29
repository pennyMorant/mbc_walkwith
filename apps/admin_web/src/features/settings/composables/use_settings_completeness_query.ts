import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { getSettingsCompleteness } from "@/core/api/settings";

// Under the "settings" key, so saving any setting refreshes it.
export const settingsCompletenessQueryKey = ["settings", "completeness"] as const;

export function useSettingsCompletenessQuery() {
  const completenessQuery = useQuery({
    queryKey: settingsCompletenessQueryKey,
    queryFn: getSettingsCompleteness
  });
  const completenessItems = computed(() => completenessQuery.data.value ?? []);

  return { completenessQuery, completenessItems };
}
