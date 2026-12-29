import type { AppLocale } from "./i18n";

/**
 * Names for codes several admin features share: who can see a record
 * (`visibilityLevels`). Language names live under `locale.*` in `i18n.ts`.
 * Merged into the admin messages by `messages.ts`; read through
 * `codeLabel(t, "visibilityLabel", visibility)`.
 */
export const commonLabelMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "visibilityLabel.public": "Public",
    "visibilityLabel.members": "Members only",
    "visibilityLabel.group": "Group only",
    "visibilityLabel.private": "Private",
    "Category": "Category",
    "Created": "Created",
    "Display name": "Display name",
    "Email": "Email",
    "Group": "Group",
    "Phone": "Phone",
    "Type": "Type",
    "Admin": "Admin",
    "Source": "Source",
    "Load more": "Load more",
    "Notifications": "Notifications",
    "Ready": "Ready",
    "Actions": "Actions"
  },
  es: {
    "Actions": "Acciones",
    "Admin": "Equipo de la iglesia",
    "Email": "Correo electrónico",
    "Group": "Grupo",
    "Load more": "Cargar más",
    "Display name": "Nombre visible",
    "Source": "Origen",
    "Type": "Tipo",
    "Created": "Creado",
    "Category": "Categoría",
    "Ready": "Listo",
    "Notifications": "Notificaciones",
    "Phone": "Teléfono",
    "visibilityLabel.public": "Pública",
    "visibilityLabel.members": "Solo miembros",
    "visibilityLabel.group": "Solo el grupo",
    "visibilityLabel.private": "Privada"
  },
  "zh-Hans": {
    "visibilityLabel.public": "公开",
    "visibilityLabel.members": "会友可见",
    "visibilityLabel.group": "小组可见",
    "visibilityLabel.private": "私密",
    "Category": "分类",
    "Created": "创建时间",
    "Display name": "显示名称",
    "Email": "邮箱",
    "Group": "小组",
    "Phone": "电话",
    "Type": "类型",
    "Admin": "后台同工",
    "Source": "来源",
    "Load more": "加载更多",
    "Notifications": "通知",
    "Ready": "就绪",
    "Actions": "操作"
  },
  "zh-Hant": {
    "visibilityLabel.public": "公開",
    "visibilityLabel.members": "會友可見",
    "visibilityLabel.group": "小組可見",
    "visibilityLabel.private": "私密",
    "Category": "分類",
    "Created": "建立時間",
    "Display name": "顯示名稱",
    "Email": "電子郵件",
    "Group": "小組",
    "Phone": "電話",
    "Type": "類型",
    "Admin": "後台同工",
    "Source": "來源",
    "Load more": "載入更多",
    "Notifications": "通知",
    "Ready": "就緒",
    "Actions": "操作"
  }
};
