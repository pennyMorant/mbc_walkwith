import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";

type Translate = (key: string) => string;

export type BibleKnowledgeLabelGroup = "type" | "status" | "translation";

/** The name for an entity type, status or translation (`core/i18n/bible_content_messages.ts`). */
export function bibleKnowledgeLabel(
  t: Translate,
  group: BibleKnowledgeLabelGroup,
  value: string
) {
  return codeLabel(t, `bibleKnowledgeLabel.${group}`, value);
}

export function bibleKnowledgeLabelItems<T extends string>(
  t: Translate,
  group: BibleKnowledgeLabelGroup,
  values: readonly T[]
) {
  return codeLabelItems(t, `bibleKnowledgeLabel.${group}`, values);
}
