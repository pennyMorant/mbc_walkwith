import type { ContentLocale } from "@mbc/api-contracts";

/**
 * Translations typed and not saved yet: per language, the fields that differ
 * from what its form is filled with. The page holds them, so its unsaved
 * changes guard covers them too, and empties them when it opens a record.
 */
export type TranslationDrafts = Partial<
  Record<ContentLocale, Record<string, string>>
>;

/** The drafts after one field was typed; a field typed back is no draft. */
export function withTranslationDraft(
  drafts: TranslationDrafts,
  locale: ContentLocale,
  key: string,
  value: string,
  filled: string
): TranslationDrafts {
  const { [key]: _typed, ...others } = drafts[locale] ?? {};
  return withLocaleDraft(
    drafts,
    locale,
    value === filled ? others : { ...others, [key]: value }
  );
}

/** The drafts after `saved` was stored: what was typed since then stays. */
export function withoutSavedDraft(
  drafts: TranslationDrafts,
  locale: ContentLocale,
  saved: Record<string, string>
): TranslationDrafts {
  return withLocaleDraft(
    drafts,
    locale,
    Object.fromEntries(
      Object.entries(drafts[locale] ?? {}).filter(
        ([key, value]) => saved[key] !== value
      )
    )
  );
}

export function withoutLocaleDraft(
  drafts: TranslationDrafts,
  locale: ContentLocale
): TranslationDrafts {
  return withLocaleDraft(drafts, locale, {});
}

function withLocaleDraft(
  drafts: TranslationDrafts,
  locale: ContentLocale,
  draft: Record<string, string>
): TranslationDrafts {
  const { [locale]: _before, ...others } = drafts;
  return Object.keys(draft).length > 0 ? { ...others, [locale]: draft } : others;
}
