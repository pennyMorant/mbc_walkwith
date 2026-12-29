import type { ContentLocale, LocalizedContent } from "@mbc/api-contracts";

import type { ReplaceableTranslation } from "./content-localization.repository.js";

/** Whether an admin saved this language after the replacing one was begun. */
export function adminTranslationChanged(
  translations: LocalizedContent[],
  locale: ContentLocale,
  { adminTranslationSavedAt }: ReplaceableTranslation
) {
  const current = translations.find((item) => item.locale === locale);
  return (
    current?.source === "admin" && current.updatedAt !== adminTranslationSavedAt
  );
}
