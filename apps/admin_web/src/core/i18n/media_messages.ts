import type { AppLocale } from "./i18n";

/**
 * Names for the media cleanup statuses (`succeeded` had no English or
 * Spanish word). Merged into the admin messages by `i18n.ts`; kept apart so
 * tests can check every locale.
 */
export const mediaMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "mediaLabel.cleanupStatus.pending": "Waiting",
    "mediaLabel.cleanupStatus.failed": "Failed",
    "mediaLabel.cleanupStatus.succeeded": "Done"
  },
  es: {
    "mediaLabel.cleanupStatus.pending": "En espera",
    "mediaLabel.cleanupStatus.failed": "Con error",
    "mediaLabel.cleanupStatus.succeeded": "Hecho"
  },
  "zh-Hans": {
    "mediaLabel.cleanupStatus.pending": "等待中",
    "mediaLabel.cleanupStatus.failed": "失败",
    "mediaLabel.cleanupStatus.succeeded": "已完成"
  },
  "zh-Hant": {
    "mediaLabel.cleanupStatus.pending": "等待中",
    "mediaLabel.cleanupStatus.failed": "失敗",
    "mediaLabel.cleanupStatus.succeeded": "已完成"
  }
};
