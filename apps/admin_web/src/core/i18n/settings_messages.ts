import type { AppLocale } from "./i18n";

/**
 * Settings page copy that is looked up by setting key or check id:
 * `settings.keys.<key>.label|description` for church, legal and AI settings,
 * `settings.landingSection.<id>.label` for the per-language public website
 * sections, and the completeness panel (`settings.completeness.*`). Merged
 * into the admin messages by `messages.ts`; kept apart so the settings
 * presenters' tests can read it without the browser-only i18n state.
 */
export const settingsMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description":
      "Providers and limits for AI assistance.",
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
    "settings.keys.church.taxId.label": "Church tax ID (EIN)",
    "settings.keys.church.taxId.description":
      "Printed on donation receipts from the public website. Leave it empty to leave it out.",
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
      "What the public website shows in {language}.",
    "settings.completeness.title": "Missing church information",
    "settings.completeness.subtitle":
      "The public website and the App show these details. Until they are filled in, visitors and members can't see them.",
    "settings.completeness.progress": "{filled} of {total} filled in",
    "settings.completeness.done":
      "Everything the public website and the App need is filled in.",
    "settings.completeness.fill": "Fill in",
    "settings.completeness.fillTarget": "Fill in {target}",
    "settings.completeness.check.service_time": "Service time",
    "settings.completeness.check.church_address": "Church address",
    "settings.completeness.check.church_map_url": "Map link",
    "settings.completeness.check.church_contact": "Phone or email",
    "settings.completeness.check.church_about": "About the church",
    "settings.completeness.check.privacy_policy": "Privacy policy link",
    "settings.completeness.check.terms_of_use": "Terms of use link",
    "settings.completeness.hint.service_time":
      "The first thing the public website shows, next to the address. Fill it in for each language:",
    "settings.completeness.hint.church_address":
      "Shown on the website's first screen and footer, and on the App's About page.",
    "settings.completeness.hint.church_map_url":
      "Lets visitors open directions from the website and the App.",
    "settings.completeness.hint.church_contact":
      "Visitors need a phone number or an email to reach the church. Either one is enough.",
    "settings.completeness.hint.church_about":
      "The short introduction on the App's About page.",
    "settings.completeness.hint.privacy_policy":
      "The App links to it, and app stores require one.",
    "settings.completeness.hint.terms_of_use": "The App links to it.",
    "settings.completeness.surface.public_web": "Public website",
    "settings.completeness.surface.app": "App"
  },
  es: {
    "settings.categories.ai.title": "IA",
    "settings.categories.ai.description":
      "Proveedores y límites de la asistencia con IA.",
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
    "settings.keys.church.taxId.label": "Identificación fiscal de la iglesia (EIN)",
    "settings.keys.church.taxId.description":
      "Aparece en los recibos de donación del sitio público. Déjalo vacío para omitirlo.",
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
      "Contenido del sitio público. Idioma: {language}.",
    "settings.completeness.title": "Información de la iglesia que falta",
    "settings.completeness.subtitle":
      "El sitio público y la App muestran estos datos. Mientras estén vacíos, los visitantes y los miembros no los verán.",
    "settings.completeness.progress": "{filled} de {total} completos",
    "settings.completeness.done":
      "Todo lo que necesitan el sitio público y la App está completo.",
    "settings.completeness.fill": "Completar",
    "settings.completeness.fillTarget": "Completar: {target}",
    "settings.completeness.check.service_time": "Horario de culto",
    "settings.completeness.check.church_address": "Dirección de la iglesia",
    "settings.completeness.check.church_map_url": "Enlace al mapa",
    "settings.completeness.check.church_contact": "Teléfono o correo",
    "settings.completeness.check.church_about": "Sobre la iglesia",
    "settings.completeness.check.privacy_policy":
      "Enlace a la política de privacidad",
    "settings.completeness.check.terms_of_use": "Enlace a los términos de uso",
    "settings.completeness.hint.service_time":
      "Lo primero que muestra el sitio público, junto a la dirección. Complétalo en cada idioma:",
    "settings.completeness.hint.church_address":
      "Aparece en la primera pantalla y el pie del sitio, y en la página «Acerca de» de la App.",
    "settings.completeness.hint.church_map_url":
      "Permite abrir las indicaciones desde el sitio y la App.",
    "settings.completeness.hint.church_contact":
      "Los visitantes necesitan un teléfono o un correo para comunicarse con la iglesia. Basta con uno.",
    "settings.completeness.hint.church_about":
      "La breve presentación de la página «Acerca de» de la App.",
    "settings.completeness.hint.privacy_policy":
      "La App enlaza a ella y las tiendas de aplicaciones la exigen.",
    "settings.completeness.hint.terms_of_use": "La App enlaza a ellos.",
    "settings.completeness.surface.public_web": "Sitio público",
    "settings.completeness.surface.app": "App"
  },
  "zh-Hans": {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description": "AI 辅助使用的服务商和用量限制。",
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
    "settings.keys.church.taxId.label": "教会税号（EIN）",
    "settings.keys.church.taxId.description":
      "印在公开网站开出的捐献单上。留空则不显示。",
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
    "settings.landingSection.description": "公开网站{language}版显示的内容。",
    "settings.completeness.title": "还缺的教会信息",
    "settings.completeness.subtitle":
      "公开网站和 App 会显示这些信息。填写之前，访客和会友都看不到。",
    "settings.completeness.progress": "已填写 {filled}/{total}",
    "settings.completeness.done": "公开网站和 App 需要的信息都已填写。",
    "settings.completeness.fill": "去填写",
    "settings.completeness.fillTarget": "去填写{target}",
    "settings.completeness.check.service_time": "聚会时间",
    "settings.completeness.check.church_address": "教会地址",
    "settings.completeness.check.church_map_url": "地图链接",
    "settings.completeness.check.church_contact": "电话或邮箱",
    "settings.completeness.check.church_about": "教会简介",
    "settings.completeness.check.privacy_policy": "隐私政策链接",
    "settings.completeness.check.terms_of_use": "使用条款链接",
    "settings.completeness.hint.service_time":
      "公开网站最先显示的信息，和地址放在一起。每种语言都要填写：",
    "settings.completeness.hint.church_address":
      "显示在网站首屏和页脚，以及 App“关于”页面。",
    "settings.completeness.hint.church_map_url":
      "访客可以从网站和 App 直接打开导航。",
    "settings.completeness.hint.church_contact":
      "访客需要电话或邮箱才能联系教会，填一个即可。",
    "settings.completeness.hint.church_about": "App“关于”页面里的简短介绍。",
    "settings.completeness.hint.privacy_policy":
      "App 会链接到这里，应用商店也要求提供。",
    "settings.completeness.hint.terms_of_use": "App 会链接到这里。",
    "settings.completeness.surface.public_web": "公开网站",
    "settings.completeness.surface.app": "App"
  },
  "zh-Hant": {
    "settings.categories.ai.title": "AI",
    "settings.categories.ai.description": "AI 輔助使用的服務商和用量限制。",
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
    "settings.keys.church.taxId.label": "教會稅號（EIN）",
    "settings.keys.church.taxId.description":
      "印在公開網站開出的捐獻單上。留空則不顯示。",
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
    "settings.landingSection.description": "公開網站{language}版顯示的內容。",
    "settings.completeness.title": "還缺的教會資訊",
    "settings.completeness.subtitle":
      "公開網站和 App 會顯示這些資訊。填寫之前，訪客和會友都看不到。",
    "settings.completeness.progress": "已填寫 {filled}/{total}",
    "settings.completeness.done": "公開網站和 App 需要的資訊都已填寫。",
    "settings.completeness.fill": "去填寫",
    "settings.completeness.fillTarget": "去填寫{target}",
    "settings.completeness.check.service_time": "聚會時間",
    "settings.completeness.check.church_address": "教會地址",
    "settings.completeness.check.church_map_url": "地圖連結",
    "settings.completeness.check.church_contact": "電話或電郵",
    "settings.completeness.check.church_about": "教會簡介",
    "settings.completeness.check.privacy_policy": "隱私政策連結",
    "settings.completeness.check.terms_of_use": "使用條款連結",
    "settings.completeness.hint.service_time":
      "公開網站最先顯示的資訊，和地址放在一起。每種語言都要填寫：",
    "settings.completeness.hint.church_address":
      "顯示在網站首屏和頁尾，以及 App「關於」頁面。",
    "settings.completeness.hint.church_map_url":
      "訪客可以從網站和 App 直接打開導航。",
    "settings.completeness.hint.church_contact":
      "訪客需要電話或電郵才能聯絡教會，填一個即可。",
    "settings.completeness.hint.church_about": "App「關於」頁面裡的簡短介紹。",
    "settings.completeness.hint.privacy_policy":
      "App 會連結到這裡，應用程式商店也要求提供。",
    "settings.completeness.hint.terms_of_use": "App 會連結到這裡。",
    "settings.completeness.surface.public_web": "公開網站",
    "settings.completeness.surface.app": "App"
  }
};
