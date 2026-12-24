import type { AppLocale } from "./i18n";

/**
 * Settings page copy that is looked up by setting key or check id:
 * `settings.keys.<key>.label|description` for church, legal and AI settings,
 * `settings.landingSection.<id>.label` for the per-language public website
 * sections. Merged into the admin messages by `i18n.ts`; kept apart so the
 * settings presenters' tests can read it without the browser-only i18n
 * state.
 */
export const settingsMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description":
      "Providers and limits for AI assistance.",
    "settings.keys.ai.runtime.label": "AI runtime",
    "settings.keys.ai.runtime.description":
      "Providers, models and limits used for AI assistance.",
    "settings.keys.church.about.label": "About the church",
    "settings.keys.church.about.description":
      "The short introduction on the App's About page.",
    "settings.keys.church.address.label": "Church address",
    "settings.keys.church.address.description":
      "Shown on the public website and the App's About page. Leave it empty to hide it.",
    "settings.keys.church.mapUrl.label": "Map link",
    "settings.keys.church.mapUrl.description":
      "A directions link (http or https). The website's Get directions button opens it.",
    "settings.keys.church.contactPhone.label": "Church phone",
    "settings.keys.church.contactPhone.description":
      "Shown on the public website and the App's About page. Leave it empty to hide it.",
    "settings.keys.church.contactEmail.label": "Church email",
    "settings.keys.church.contactEmail.description":
      "Shown on the public website and the App's About page. Leave it empty to hide it.",
    "settings.keys.legal.privacyPolicyUrl.label": "Privacy policy link",
    "settings.keys.legal.privacyPolicyUrl.description":
      "The App links to this page.",
    "settings.keys.legal.termsOfUseUrl.label": "Terms of use link",
    "settings.keys.legal.termsOfUseUrl.description":
      "The App links to this page.",
    "settings.landingSection.identity.label": "Name and logo",
    "settings.landingSection.hero.label": "First screen",
    "settings.landingSection.mission.label": "Mission",
    "settings.landingSection.service.label": "Service times and first visit",
    "settings.landingSection.schedule.label": "Weekly schedule",
    "settings.landingSection.people.label": "Pastors and staff",
    "settings.landingSection.events.label": "Upcoming events",
    "settings.landingSection.gallery.label": "Photos",
    "settings.landingSection.entrance.label": "Next steps",
    "settings.landingSection.app.label": "App invitation",
    "settings.landingSection.contact.label": "Footer and social links",
    "settings.landingSection.footerActions.label": "Footer buttons",
    "settings.landingSection.description":
      "What the public website shows in {language}."
  },
  es: {
    "settings.categories.ai.title": "IA",
    "settings.categories.ai.description":
      "Proveedores y límites de la asistencia con IA.",
    "settings.keys.ai.runtime.label": "Configuración de IA",
    "settings.keys.ai.runtime.description":
      "Proveedores, modelos y límites de la asistencia con IA.",
    "settings.keys.church.about.label": "Sobre la iglesia",
    "settings.keys.church.about.description":
      "La breve presentación de la página «Acerca de» de la App.",
    "settings.keys.church.address.label": "Dirección de la iglesia",
    "settings.keys.church.address.description":
      "Aparece en el sitio público y en la página «Acerca de» de la App. Déjala vacía para ocultarla.",
    "settings.keys.church.mapUrl.label": "Enlace al mapa",
    "settings.keys.church.mapUrl.description":
      "Un enlace con indicaciones (http o https). Lo abre el botón «Cómo llegar» del sitio.",
    "settings.keys.church.contactPhone.label": "Teléfono de la iglesia",
    "settings.keys.church.contactPhone.description":
      "Aparece en el sitio público y en la página «Acerca de» de la App. Déjalo vacío para ocultarlo.",
    "settings.keys.church.contactEmail.label": "Correo de la iglesia",
    "settings.keys.church.contactEmail.description":
      "Aparece en el sitio público y en la página «Acerca de» de la App. Déjalo vacío para ocultarlo.",
    "settings.keys.legal.privacyPolicyUrl.label":
      "Enlace a la política de privacidad",
    "settings.keys.legal.privacyPolicyUrl.description":
      "La App enlaza a esta página.",
    "settings.keys.legal.termsOfUseUrl.label": "Enlace a los términos de uso",
    "settings.keys.legal.termsOfUseUrl.description":
      "La App enlaza a esta página.",
    "settings.landingSection.identity.label": "Nombre y logotipo",
    "settings.landingSection.hero.label": "Primera pantalla",
    "settings.landingSection.mission.label": "Misión",
    "settings.landingSection.service.label": "Horarios y primera visita",
    "settings.landingSection.schedule.label": "Horario semanal",
    "settings.landingSection.people.label": "Pastores y equipo",
    "settings.landingSection.events.label": "Próximos eventos",
    "settings.landingSection.gallery.label": "Fotos",
    "settings.landingSection.entrance.label": "Próximos pasos",
    "settings.landingSection.app.label": "Invitación a la App",
    "settings.landingSection.contact.label": "Pie de página y redes sociales",
    "settings.landingSection.footerActions.label": "Botones del pie de página",
    "settings.landingSection.description":
      "Contenido del sitio público. Idioma: {language}."
  },
  "zh-Hans": {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description": "AI 辅助使用的服务商和用量限制。",
    "settings.keys.ai.runtime.label": "AI 运行配置",
    "settings.keys.ai.runtime.description":
      "AI 辅助使用的服务商、模型和用量限制。",
    "settings.keys.church.about.label": "教会简介",
    "settings.keys.church.about.description": "App“关于”页面里的简短介绍。",
    "settings.keys.church.address.label": "教会地址",
    "settings.keys.church.address.description":
      "显示在公开网站和 App“关于”页面。留空则不显示。",
    "settings.keys.church.mapUrl.label": "地图链接",
    "settings.keys.church.mapUrl.description":
      "导航链接（http 或 https），网站上的“查看地图”按钮会打开它。",
    "settings.keys.church.contactPhone.label": "教会电话",
    "settings.keys.church.contactPhone.description":
      "显示在公开网站和 App“关于”页面。留空则不显示。",
    "settings.keys.church.contactEmail.label": "教会邮箱",
    "settings.keys.church.contactEmail.description":
      "显示在公开网站和 App“关于”页面。留空则不显示。",
    "settings.keys.legal.privacyPolicyUrl.label": "隐私政策链接",
    "settings.keys.legal.privacyPolicyUrl.description": "App 会链接到这个页面。",
    "settings.keys.legal.termsOfUseUrl.label": "使用条款链接",
    "settings.keys.legal.termsOfUseUrl.description": "App 会链接到这个页面。",
    "settings.landingSection.identity.label": "名称与 Logo",
    "settings.landingSection.hero.label": "首屏",
    "settings.landingSection.mission.label": "教会宗旨",
    "settings.landingSection.service.label": "聚会时间与初次来访",
    "settings.landingSection.schedule.label": "每周日程",
    "settings.landingSection.people.label": "牧者与同工",
    "settings.landingSection.events.label": "近期活动",
    "settings.landingSection.gallery.label": "照片",
    "settings.landingSection.entrance.label": "下一步",
    "settings.landingSection.app.label": "App 邀请",
    "settings.landingSection.contact.label": "页脚与社交媒体",
    "settings.landingSection.footerActions.label": "页脚按钮",
    "settings.landingSection.description": "公开网站{language}版显示的内容。"
  },
  "zh-Hant": {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description": "AI 輔助使用的服務商和用量限制。",
    "settings.keys.ai.runtime.label": "AI 執行設定",
    "settings.keys.ai.runtime.description":
      "AI 輔助使用的服務商、模型和用量限制。",
    "settings.keys.church.about.label": "教會簡介",
    "settings.keys.church.about.description": "App「關於」頁面裡的簡短介紹。",
    "settings.keys.church.address.label": "教會地址",
    "settings.keys.church.address.description":
      "顯示在公開網站和 App「關於」頁面。留空則不顯示。",
    "settings.keys.church.mapUrl.label": "地圖連結",
    "settings.keys.church.mapUrl.description":
      "導航連結（http 或 https），網站上的「查看地圖」按鈕會打開它。",
    "settings.keys.church.contactPhone.label": "教會電話",
    "settings.keys.church.contactPhone.description":
      "顯示在公開網站和 App「關於」頁面。留空則不顯示。",
    "settings.keys.church.contactEmail.label": "教會電郵",
    "settings.keys.church.contactEmail.description":
      "顯示在公開網站和 App「關於」頁面。留空則不顯示。",
    "settings.keys.legal.privacyPolicyUrl.label": "隱私政策連結",
    "settings.keys.legal.privacyPolicyUrl.description": "App 會連結到這個頁面。",
    "settings.keys.legal.termsOfUseUrl.label": "使用條款連結",
    "settings.keys.legal.termsOfUseUrl.description": "App 會連結到這個頁面。",
    "settings.landingSection.identity.label": "名稱與 Logo",
    "settings.landingSection.hero.label": "首屏",
    "settings.landingSection.mission.label": "教會宗旨",
    "settings.landingSection.service.label": "聚會時間與初次來訪",
    "settings.landingSection.schedule.label": "每週日程",
    "settings.landingSection.people.label": "牧者與同工",
    "settings.landingSection.events.label": "近期活動",
    "settings.landingSection.gallery.label": "照片",
    "settings.landingSection.entrance.label": "下一步",
    "settings.landingSection.app.label": "App 邀請",
    "settings.landingSection.contact.label": "頁尾與社群媒體",
    "settings.landingSection.footerActions.label": "頁尾按鈕",
    "settings.landingSection.description": "公開網站{language}版顯示的內容。"
  }
};
