import type { AdminFilterBarState } from "./use_admin_filters";

/**
 * What a list without rows says: that nothing matches while a filter or a
 * search is set, and otherwise that there is nothing yet.
 */
export function emptyListText(
  t: (key: string) => string,
  state: Pick<AdminFilterBarState, "hasActiveFilters">,
  noMatchKey: string,
  emptyKey: string
) {
  return t(state.hasActiveFilters.value ? noMatchKey : emptyKey);
}
