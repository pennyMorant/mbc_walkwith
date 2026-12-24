import type { AppLocale } from "./i18n";

/**
 * Copy for the shared list filter bar (`core/ui/AdminFilterBar.vue`) and the
 * shared filter pickers. Merged into the admin messages by `i18n.ts`; kept
 * apart so tests can check every locale without the browser-only i18n state.
 */
export const filterMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "filters.toggle": "Filters",
    "filters.clear": "Clear filters",
    "filters.allGroups": "All groups",
    "filters.noMatches": "No matches"
  },
  es: {
    "filters.toggle": "Filtros",
    "filters.clear": "Borrar filtros",
    "filters.allGroups": "Todos los grupos",
    "filters.noMatches": "Sin resultados"
  },
  "zh-Hans": {
    "filters.toggle": "筛选",
    "filters.clear": "清除筛选",
    "filters.allGroups": "全部小组",
    "filters.noMatches": "没有匹配项"
  },
  "zh-Hant": {
    "filters.toggle": "篩選",
    "filters.clear": "清除篩選",
    "filters.allGroups": "全部小組",
    "filters.noMatches": "沒有符合項目"
  }
};
