import type { AppLocale } from "./i18n";

/**
 * Copy for assigning people on the discipleship and reading plan pages:
 * the people pickers and what each picked person means. Merged into the
 * admin messages by `i18n.ts`.
 */
export const growthMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "readingPlans.assignmentsTab": "Assignments",
    "discipleship.assignmentsTab": "Assignments",
    "people.memberShort": "Member {id}",
    "people.newcomerShort": "Newcomer {id}",
    "people.installationShort": "App installation {id}",
    "discipleship.taskNotListed": "Task no longer in this journey",
    "discipleship.memberFilter": "Member",
    "discipleship.assignMember": "Member",
    "discipleship.assignNewcomer": "Newcomer",
    "discipleship.newcomerAccount": "Their member account",
    "discipleship.newcomerAccountHint": "The account the newcomer signs in to the App with.",
    "discipleship.assigneeAccount": "Assignee account",
    "readingPlans.assignMember": "Member",
    "readingPlans.installationId": "App installation ID",
    "readingPlans.installationIdHint": "For people who use the App without signing in."
  },
  es: {
    "readingPlans.assignmentsTab": "Asignaciones",
    "discipleship.assignmentsTab": "Asignaciones",
    "people.memberShort": "Miembro {id}",
    "people.newcomerShort": "Visitante {id}",
    "people.installationShort": "Instalación de la App {id}",
    "discipleship.taskNotListed": "Tarea que ya no está en esta ruta",
    "discipleship.memberFilter": "Miembro",
    "discipleship.assignMember": "Miembro",
    "discipleship.assignNewcomer": "Visitante",
    "discipleship.newcomerAccount": "Su cuenta de miembro",
    "discipleship.newcomerAccountHint": "La cuenta con la que el visitante entra en la App.",
    "discipleship.assigneeAccount": "Cuenta del responsable",
    "readingPlans.assignMember": "Miembro",
    "readingPlans.installationId": "ID de instalación de la App",
    "readingPlans.installationIdHint": "Para quienes usan la App sin iniciar sesión."
  },
  "zh-Hans": {
    "readingPlans.assignmentsTab": "分配记录",
    "discipleship.assignmentsTab": "分配记录",
    "people.memberShort": "会友 {id}",
    "people.newcomerShort": "新朋友 {id}",
    "people.installationShort": "App 安装 {id}",
    "discipleship.taskNotListed": "该任务已不在此路径中",
    "discipleship.memberFilter": "会友",
    "discipleship.assignMember": "会友",
    "discipleship.assignNewcomer": "新朋友",
    "discipleship.newcomerAccount": "其会友账号",
    "discipleship.newcomerAccountHint": "新朋友登录 App 所用的账号。",
    "discipleship.assigneeAccount": "负责人账号",
    "readingPlans.assignMember": "会友",
    "readingPlans.installationId": "App 安装 ID",
    "readingPlans.installationIdHint": "用于未登录使用 App 的人。"
  },
  "zh-Hant": {
    "readingPlans.assignmentsTab": "分配紀錄",
    "discipleship.assignmentsTab": "分配紀錄",
    "people.memberShort": "會友 {id}",
    "people.newcomerShort": "新朋友 {id}",
    "people.installationShort": "App 安裝 {id}",
    "discipleship.taskNotListed": "該任務已不在此路徑中",
    "discipleship.memberFilter": "會友",
    "discipleship.assignMember": "會友",
    "discipleship.assignNewcomer": "新朋友",
    "discipleship.newcomerAccount": "其會友帳號",
    "discipleship.newcomerAccountHint": "新朋友登入 App 所用的帳號。",
    "discipleship.assigneeAccount": "負責人帳號",
    "readingPlans.assignMember": "會友",
    "readingPlans.installationId": "App 安裝 ID",
    "readingPlans.installationIdHint": "用於未登入使用 App 的人。"
  }
};
