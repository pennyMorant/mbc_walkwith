import { supportedLocaleFromTag } from "@mbc/api-contracts";
import { computed, ref, watchEffect } from "vue";

import { useAdminToast } from "../ui/use_admin_toast";
import { loadedMessages, loadMessages } from "./locale_messages";

export type AppLocale = "en" | "es" | "zh-Hans" | "zh-Hant";

const storageKey = "mbc_admin_locale";

export const supportedLocales: Array<{ title: string; value: AppLocale }> = [
  { title: "English", value: "en" },
  { title: "Español", value: "es" },
  { title: "简体中文", value: "zh-Hans" },
  { title: "繁體中文", value: "zh-Hant" }
];

const currentLocale = ref<AppLocale>(readLocale());
let switches = 0;

watchEffect(() => {
  document.documentElement.lang = currentLocale.value;
});

/** Loads the language the admin starts in; `main.ts` waits for it. */
export function loadCurrentMessages() {
  return loadMessages(currentLocale.value);
}

/** Changes the language once its texts are here; false when they cannot be. */
async function switchTo(locale: AppLocale) {
  const current = ++switches;
  if (!loadedMessages(locale)) {
    try {
      await loadMessages(locale);
    } catch {
      if (current === switches) useAdminToast().show(t("common.error"), "error");
      return false;
    }
  }
  // Another language was picked while this one loaded.
  if (current !== switches) return false;
  currentLocale.value = locale;
  return true;
}

function t(key: string): string {
  return loadedMessages(currentLocale.value)?.[key] ?? key;
}

async function setLocale(locale: AppLocale) {
  if (await switchTo(locale)) localStorage.setItem(storageKey, locale);
}

async function resetLocaleToSystem() {
  if (await switchTo(readSystemLocale())) localStorage.removeItem(storageKey);
}

export function useI18n() {
  const localeOptions = computed(() =>
    supportedLocales.map(({ value }) => ({ value, title: t(`locale.${value}`) }))
  );
  return { locale: currentLocale, localeOptions, resetLocaleToSystem, setLocale, t };
}

function readLocale(): AppLocale {
  return (
    supportedLocaleFromTag(localStorage.getItem(storageKey) ?? "") ??
    readSystemLocale()
  );
}

function readSystemLocale(): AppLocale {
  for (const language of navigator.languages ?? [navigator.language]) {
    const locale = supportedLocaleFromTag(language);
    if (locale) {
      return locale;
    }
  }

  return "zh-Hans";
}
