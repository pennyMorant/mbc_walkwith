import type { BibleVerseNoteStatus } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

type Translate = (key: string) => string;

export type BibleNoteLabelGroup = "authorType" | "status";

/** The name for a note's author type or status (`core/i18n/bible_content_messages.ts`). */
export function bibleNoteLabel(
  t: Translate,
  group: BibleNoteLabelGroup,
  value: string
) {
  return codeLabel(t, `bibleNoteLabel.${group}`, value);
}

export function bibleNoteLabelItems<T extends string>(
  t: Translate,
  group: BibleNoteLabelGroup,
  values: readonly T[]
) {
  return codeLabelItems(t, `bibleNoteLabel.${group}`, values);
}

/** A note's status badge: published reads as live, hidden as held back. */
export function bibleNoteStatusTone(status: BibleVerseNoteStatus): AdminStatusTone {
  if (status === "published") return "success";
  if (status === "hidden") return "warning";
  return "neutral";
}
