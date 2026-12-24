import {
  supportedLocales,
  type SupportedLocale
} from "@mbc/api-contracts";
import { computed, ref, watchEffect } from "vue";

const storageKey = "mbc_public_locale";

export type PublicLocaleOption = {
  title: string;
  value: SupportedLocale;
};

const localeTitles: Record<SupportedLocale, string> = {
  en: "English",
  es: "Español",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文"
};

const publicMessages: Record<SupportedLocale, Record<string, string>> = {
  en: {
    changeLanguage: "Change language",
    closeMenu: "Close menu",
    closePhoto: "Close photo",
    footerLanguage: "Language",
    loadingError: "Please check your connection and try again.",
    loadingErrorTitle: "We couldn't load the website",
    loadingMessage: "Gathering the latest church information for you.",
    loadingTitle: "Preparing your welcome",
    navAbout: "About",
    navApp: "App",
    navContact: "Contact",
    navLabel: "Main",
    navVisit: "Visit",
    nextPhoto: "Next photo",
    openMenu: "Open menu",
    previousPhoto: "Previous photo",
    refreshError: "The new language could not be loaded.",
    retry: "Try again",
    skipToContent: "Skip to main content",
    viewPhoto: "View photo",
    visitAddress: "Address",
    visitContact: "Contact",
    visitDetails: "When and where",
    visitTimes: "Service times"
  },
  es: {
    changeLanguage: "Cambiar idioma",
    closeMenu: "Cerrar menú",
    closePhoto: "Cerrar foto",
    footerLanguage: "Idioma",
    loadingError: "Comprueba tu conexión e inténtalo de nuevo.",
    loadingErrorTitle: "No pudimos cargar el sitio",
    loadingMessage: "Reuniendo la información más reciente de la iglesia.",
    loadingTitle: "Preparando tu bienvenida",
    navAbout: "Nosotros",
    navApp: "App",
    navContact: "Contacto",
    navLabel: "Principal",
    navVisit: "Visítanos",
    nextPhoto: "Foto siguiente",
    openMenu: "Abrir menú",
    previousPhoto: "Foto anterior",
    refreshError: "No se pudo cargar el nuevo idioma.",
    retry: "Reintentar",
    skipToContent: "Saltar al contenido principal",
    viewPhoto: "Ver foto",
    visitAddress: "Dirección",
    visitContact: "Contacto",
    visitDetails: "Cuándo y dónde",
    visitTimes: "Horarios de culto"
  },
  "zh-Hans": {
    changeLanguage: "切换语言",
    closeMenu: "关闭菜单",
    closePhoto: "关闭照片",
    footerLanguage: "语言",
    loadingError: "请检查网络连接后重试。",
    loadingErrorTitle: "暂时无法载入官网",
    loadingMessage: "正在为你获取最新的教会信息。",
    loadingTitle: "正在准备欢迎页面",
    navAbout: "关于我们",
    navApp: "App",
    navContact: "联系我们",
    navLabel: "主导航",
    navVisit: "第一次来",
    nextPhoto: "下一张照片",
    openMenu: "打开菜单",
    previousPhoto: "上一张照片",
    refreshError: "暂时无法载入所选语言。",
    retry: "重新载入",
    skipToContent: "跳到主要内容",
    viewPhoto: "查看照片",
    visitAddress: "地址",
    visitContact: "联系方式",
    visitDetails: "时间与地点",
    visitTimes: "聚会时间"
  },
  "zh-Hant": {
    changeLanguage: "切換語言",
    closeMenu: "關閉選單",
    closePhoto: "關閉照片",
    footerLanguage: "語言",
    loadingError: "請檢查網路連線後重試。",
    loadingErrorTitle: "暫時無法載入官網",
    loadingMessage: "正在為你取得最新的教會資訊。",
    loadingTitle: "正在準備歡迎頁面",
    navAbout: "關於我們",
    navApp: "App",
    navContact: "聯絡我們",
    navLabel: "主導覽",
    navVisit: "第一次來",
    nextPhoto: "下一張照片",
    openMenu: "開啟選單",
    previousPhoto: "上一張照片",
    refreshError: "暫時無法載入所選語言。",
    retry: "重新載入",
    skipToContent: "跳到主要內容",
    viewPhoto: "查看照片",
    visitAddress: "地址",
    visitContact: "聯絡方式",
    visitDetails: "時間與地點",
    visitTimes: "聚會時間"
  }
};

const currentLocale = ref<SupportedLocale>(readInitialLocale());

watchEffect(() => {
  document.documentElement.lang = currentLocale.value;
});

export function usePublicLocale() {
  const localeOptions = computed<PublicLocaleOption[]>(() =>
    supportedLocales.map((locale) => ({
      title: localeTitles[locale],
      value: locale
    }))
  );

  function setLocale(locale: SupportedLocale) {
    currentLocale.value = locale;
    localStorage.setItem(storageKey, locale);
  }

  function t(key: string) {
    return (
      publicMessages[currentLocale.value][key] ??
      publicMessages.en[key] ??
      key
    );
  }

  return {
    locale: currentLocale,
    localeOptions,
    setLocale,
    t
  };
}

function readInitialLocale(): SupportedLocale {
  const stored = localStorage.getItem(storageKey);
  const storedLocale = normalizeLocale(stored);
  if (storedLocale) {
    return storedLocale;
  }

  for (const language of navigator.languages ?? [navigator.language]) {
    const locale = normalizeLocale(language);
    if (locale) {
      return locale;
    }
  }

  return "zh-Hans";
}

function normalizeLocale(
  value: string | null | undefined
): SupportedLocale | null {
  if (!value) {
    return null;
  }
  const normalized = value.replace("_", "-").toLowerCase();
  if (
    normalized === "zh-hant" ||
    normalized.startsWith("zh-tw") ||
    normalized.startsWith("zh-hk")
  ) {
    return "zh-Hant";
  }
  if (
    normalized === "zh-hans" ||
    normalized.startsWith("zh-cn") ||
    normalized.startsWith("zh-sg") ||
    normalized === "zh"
  ) {
    return "zh-Hans";
  }
  if (normalized.startsWith("es")) {
    return "es";
  }
  if (normalized.startsWith("en")) {
    return "en";
  }
  return null;
}
