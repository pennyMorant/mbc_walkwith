import type { AppLocale } from "./i18n";

/**
 * Copy for the messages a form shows under a field when Save is pressed
 * before it is ready (`core/ui/use_form_check.ts`). Feature-specific rules
 * (dates in order, a valid link) keep their own copy beside the feature.
 * Merged into the admin messages by `messages.ts`; kept apart so tests can
 * check every locale without the browser-only i18n state.
 */
export const formMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "form.required": "Fill this in.",
    "form.choose": "Choose one."
  },
  es: {
    "form.required": "Completa este campo.",
    "form.choose": "Elige una opción."
  },
  "zh-Hans": {
    "form.required": "请填写此项。",
    "form.choose": "请选择一项。"
  },
  "zh-Hant": {
    "form.required": "請填寫此項。",
    "form.choose": "請選擇一項。"
  }
};
