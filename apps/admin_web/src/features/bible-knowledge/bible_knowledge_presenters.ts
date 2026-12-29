import type { BibleKnowledgeEntity } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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

/** An entity's status badge: published reads as done, failed as a problem. */
export function bibleKnowledgeStatusTone(
  status: BibleKnowledgeEntity["status"]
): AdminStatusTone {
  const tones: Record<BibleKnowledgeEntity["status"], AdminStatusTone> = {
    draft: "neutral",
    processing: "info",
    needs_review: "warning",
    published: "success",
    archived: "neutral",
    failed: "danger"
  };
  return tones[status];
}
