import type { AppLocale } from "./i18n";
import type { Messages } from "./messages";

// One file per language, made from `messages.ts` by `locale_messages_plugin.ts`.
const files: Record<AppLocale, () => Promise<{ default: Messages }>> = {
  en: () => import("virtual:admin-messages/en"),
  es: () => import("virtual:admin-messages/es"),
  "zh-Hans": () => import("virtual:admin-messages/zh-Hans"),
  "zh-Hant": () => import("virtual:admin-messages/zh-Hant")
};

const loaded: Partial<Record<AppLocale, Messages>> = {};

/** The texts of a language that was loaded before. */
export function loadedMessages(locale: AppLocale) {
  return loaded[locale];
}

export async function loadMessages(locale: AppLocale) {
  provideMessages(locale, (await files[locale]()).default);
}

export function provideMessages(locale: AppLocale, messages: Messages) {
  loaded[locale] = messages;
}
