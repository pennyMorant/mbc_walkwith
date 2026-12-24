import type { AppLocale } from "./i18n";

/**
 * Copy for the admin shell (`layouts/`): the skip link, where-you-are line,
 * search button and account menu. Merged into the admin messages by
 * `i18n.ts`; kept apart so tests can check every locale.
 */
export const shellMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "shell.skipToContent": "Skip to main content",
    "shell.navigation": "Main navigation",
    "shell.location": "You are here",
    "shell.search": "Search…",
    "shell.account": "Account: {name}",
    "shell.language": "Language",
    "shell.compactTables": "Compact tables"
  },
  es: {
    "shell.skipToContent": "Saltar al contenido principal",
    "shell.navigation": "Navegación principal",
    "shell.location": "Ubicación actual",
    "shell.search": "Buscar…",
    "shell.account": "Cuenta: {name}",
    "shell.language": "Idioma",
    "shell.compactTables": "Tablas compactas"
  },
  "zh-Hans": {
    "shell.skipToContent": "跳到主要内容",
    "shell.navigation": "主导航",
    "shell.location": "当前位置",
    "shell.search": "搜索…",
    "shell.account": "账号：{name}",
    "shell.language": "语言",
    "shell.compactTables": "紧凑表格"
  },
  "zh-Hant": {
    "shell.skipToContent": "跳到主要內容",
    "shell.navigation": "主導覽",
    "shell.location": "目前位置",
    "shell.search": "搜尋…",
    "shell.account": "帳號：{name}",
    "shell.language": "語言",
    "shell.compactTables": "緊湊表格"
  }
};
