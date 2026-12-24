import type { AppLocale } from "./i18n";

/**
 * Copy for the admin dashboard added with its plain-language pass. Merged
 * into the admin messages by `i18n.ts`; kept apart so tests can check every
 * locale.
 */
export const dashboardMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "dashboard.health.asOf": "As of {time}"
  },
  es: {
    "dashboard.health.asOf": "Al {time}"
  },
  "zh-Hans": {
    "dashboard.health.asOf": "截至 {time}"
  },
  "zh-Hant": {
    "dashboard.health.asOf": "截至 {time}"
  }
};
