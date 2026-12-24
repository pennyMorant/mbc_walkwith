import type { AppLocale } from "./i18n";

/**
 * Copy for the shared list filter bar (`core/ui/AdminFilterBar.vue`), the
 * shared filter pickers and the shown-rows count (`core/ui/AdminShownCount.vue`).
 * Merged into the admin messages by `i18n.ts`; kept
 * apart so tests can check every locale without the browser-only i18n state.
 */
export const filterMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "filters.toggle": "Filters",
    "filters.clear": "Clear filters",
    "filters.allGroups": "All groups",
    "filters.noMatches": "No matches",
    "filters.shown": "{count} shown",
    "filters.shownMore": "{count} shown · more below"
  },
  es: {
    "filters.toggle": "Filtros",
    "filters.clear": "Borrar filtros",
    "filters.allGroups": "Todos los grupos",
    "filters.noMatches": "Sin resultados",
    "filters.shown": "Mostrando {count}",
    "filters.shownMore": "Mostrando {count} · hay más abajo"
  },
  "zh-Hans": {
    "filters.toggle": "筛选",
    "filters.clear": "清除筛选",
    "filters.allGroups": "全部小组",
    "filters.noMatches": "没有匹配项",
    "filters.shown": "显示 {count} 条",
    "filters.shownMore": "显示 {count} 条 · 下方可加载更多"
  },
  "zh-Hant": {
    "filters.toggle": "篩選",
    "filters.clear": "清除篩選",
    "filters.allGroups": "全部小組",
    "filters.noMatches": "沒有符合項目",
    "filters.shown": "顯示 {count} 筆",
    "filters.shownMore": "顯示 {count} 筆 · 下方可載入更多"
  }
};
