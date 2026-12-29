import { ref } from "vue";

import type { AdminFilterBarState } from "../../src/core/ui/use_admin_filters";

/** The filter state of a list nobody has narrowed. */
export function noFilters(): AdminFilterBarState {
  return { activeCount: ref(0), hasActiveFilters: ref(false), clear() {} };
}
