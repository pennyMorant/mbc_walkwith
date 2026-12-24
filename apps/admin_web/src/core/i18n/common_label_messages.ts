import type { AppLocale } from "./i18n";

/**
 * Names for codes several admin features share: who can see a record
 * (`visibilityLevels`). Language names live under `locale.*` in `i18n.ts`.
 * Merged into the admin messages by `i18n.ts`; read through
 * `codeLabel(t, "visibilityLabel", visibility)`.
 */
export const commonLabelMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "visibilityLabel.public": "Public",
    "visibilityLabel.members": "Members only",
    "visibilityLabel.group": "Group only",
    "visibilityLabel.private": "Private"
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
    "Code": "Código",
    "Ready": "Listo",
    "Result": "Resultado",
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
    "visibilityLabel.private": "私密"
  },
  "zh-Hant": {
    "visibilityLabel.public": "公開",
    "visibilityLabel.members": "會友可見",
    "visibilityLabel.group": "小組可見",
    "visibilityLabel.private": "私密"
  }
};
