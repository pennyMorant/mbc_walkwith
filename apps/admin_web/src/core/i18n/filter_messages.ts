import type { AppLocale } from "./i18n";

/**
 * Copy for the shared list filter bar (`core/ui/AdminFilterBar.vue`), the
 * shared name pickers (groups, sermons, members: `core/ui/AdminMemberPicker.vue`)
 * the shown-rows count (`core/ui/AdminShownCount.vue`) and the folded
 * maintenance task lists (`core/ui/use_task_fold.ts`).
 * Merged into the admin messages by `messages.ts`; kept
 * apart so tests can check every locale without the browser-only i18n state.
 */
export const filterMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "filters.prefix": "{label}:",
    "filters.type": "Type…",
    "tasks.noneFailed": "No failed tasks.",
    "tasks.hide": "Hide tasks",
    "tasks.view": "View tasks",
    "filters.personSearch": "Type a name or email",
    "filters.currentMember": "Current member",
    "filters.memberNeedsAccess": "Choosing a member needs access to members. Ask an administrator.",
    "filters.contentNeedsAccess": "Choosing this needs access to that page. Ask an administrator.",
    "filters.contentUnknown": "Deleted, or not visible to you",
    "filters.currentSermon": "Current sermon",
    "filters.sermonSearch": "Type a sermon title",
    "filters.sermonNeedsAccess": "Choosing a sermon needs access to sermons. Ask an administrator.",
    "filters.toggle": "Filters",
    "filters.clear": "Clear filters",
    "filters.allGroups": "All groups",
    "filters.noMatches": "No matches",
    "filters.shown": "{count} shown",
    "filters.shownMore": "{count} shown · more below"
  },
  es: {
    "filters.prefix": "{label}:",
    "filters.type": "Escribe…",
    "tasks.noneFailed": "No hay tareas fallidas.",
    "tasks.hide": "Ocultar tareas",
    "tasks.view": "Ver tareas",
    "filters.personSearch": "Escribe un nombre o correo",
    "filters.currentMember": "Miembro actual",
    "filters.memberNeedsAccess": "Para elegir un miembro se necesita acceso a los miembros. Pide ayuda a un administrador.",
    "filters.contentNeedsAccess": "Para elegirlo se necesita acceso a esa página. Pida ayuda a un administrador.",
    "filters.contentUnknown": "Eliminado o no visible para usted",
    "filters.currentSermon": "Sermón actual",
    "filters.sermonSearch": "Escribe el título de un sermón",
    "filters.sermonNeedsAccess": "Para elegir un sermón se necesita acceso a los sermones. Pide ayuda a un administrador.",
    "filters.toggle": "Filtros",
    "filters.clear": "Borrar filtros",
    "filters.allGroups": "Todos los grupos",
    "filters.noMatches": "Sin resultados",
    "filters.shown": "Mostrando {count}",
    "filters.shownMore": "Mostrando {count} · hay más abajo"
  },
  "zh-Hans": {
    "filters.prefix": "{label}：",
    "filters.type": "输入…",
    "tasks.noneFailed": "没有失败的任务。",
    "tasks.hide": "收起",
    "tasks.view": "查看任务",
    "filters.personSearch": "输入姓名或邮箱",
    "filters.currentMember": "当前会友",
    "filters.memberNeedsAccess": "选择会友需要会友查看权限，请联系管理员。",
    "filters.contentNeedsAccess": "选择这类内容需要相应的查看权限，请联系管理员。",
    "filters.contentUnknown": "已删除，或你没有查看权限",
    "filters.currentSermon": "当前讲道",
    "filters.sermonSearch": "输入讲道标题",
    "filters.sermonNeedsAccess": "选择讲道需要讲道查看权限，请联系管理员。",
    "filters.toggle": "筛选",
    "filters.clear": "清除筛选",
    "filters.allGroups": "全部小组",
    "filters.noMatches": "没有匹配项",
    "filters.shown": "显示 {count} 条",
    "filters.shownMore": "显示 {count} 条 · 下方可加载更多"
  },
  "zh-Hant": {
    "filters.prefix": "{label}：",
    "filters.type": "輸入…",
    "tasks.noneFailed": "沒有失敗的任務。",
    "tasks.hide": "收起",
    "tasks.view": "查看任務",
    "filters.personSearch": "輸入姓名或電子郵件",
    "filters.currentMember": "目前會友",
    "filters.memberNeedsAccess": "選擇會友需要會友檢視權限，請聯絡管理員。",
    "filters.contentNeedsAccess": "選擇這類內容需要相應的檢視權限，請聯絡管理員。",
    "filters.contentUnknown": "已刪除，或你沒有檢視權限",
    "filters.currentSermon": "目前講道",
    "filters.sermonSearch": "輸入講道標題",
    "filters.sermonNeedsAccess": "選擇講道需要講道檢視權限，請聯絡管理員。",
    "filters.toggle": "篩選",
    "filters.clear": "清除篩選",
    "filters.allGroups": "全部小組",
    "filters.noMatches": "沒有符合項目",
    "filters.shown": "顯示 {count} 筆",
    "filters.shownMore": "顯示 {count} 筆 · 下方可載入更多"
  }
};
