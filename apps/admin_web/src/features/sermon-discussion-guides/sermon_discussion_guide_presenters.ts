import type {
  SermonDiscussionGuideStatus,
  SermonDiscussionResponse
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export type DiscussionGuideLabelGroup =
  | "status"
  | "audience"
  | "questionType"
  | "responseStatus"
  | "userType";

/** The name for a code the guide API returns (`core/i18n/discussion_guide_messages.ts`). */
export function discussionGuideLabel(
  t: Translate,
  group: DiscussionGuideLabelGroup,
  value: string
) {
  return codeLabel(t, `discussionGuideLabel.${group}`, value);
}

export function discussionGuideLabelItems<T extends string>(
  t: Translate,
  group: DiscussionGuideLabelGroup,
  values: readonly T[]
) {
  return codeLabelItems(t, `discussionGuideLabel.${group}`, values);
}

/** A guide's status badge: published reads as done, review as waiting. */
export function guideStatusTone(status: SermonDiscussionGuideStatus): AdminStatusTone {
  return (
    {
      draft: "neutral",
      review: "warning",
      published: "success",
      archived: "neutral"
    } satisfies Record<SermonDiscussionGuideStatus, AdminStatusTone>
  )[status];
}

/** A response's status badge: hidden responses read as moderated. */
export function responseStatusTone(status: SermonDiscussionResponse["status"]): AdminStatusTone {
  return (
    {
      private: "neutral",
      shared_with_group: "info",
      hidden: "warning",
      archived: "neutral"
    } satisfies Record<SermonDiscussionResponse["status"], AdminStatusTone>
  )[status];
}

/**
 * The sermon a guide belongs to, by title when the admin can read the
 * sermon names; otherwise the record's own reference as before.
 */
export function guideSermonName(sermonId: string, sermonNames: ReadonlyMap<string, string>) {
  return sermonNames.get(sermonId) ?? sermonId;
}
