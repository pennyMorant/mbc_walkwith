import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";

type Translate = (key: string) => string;

/** The name for a media cleanup status (`core/i18n/media_messages.ts`). */
export function mediaCleanupStatusLabel(t: Translate, status: string) {
  return codeLabel(t, "mediaLabel.cleanupStatus", status);
}

export function mediaCleanupStatusItems<T extends string>(
  t: Translate,
  statuses: readonly T[]
) {
  return codeLabelItems(t, "mediaLabel.cleanupStatus", statuses);
}
