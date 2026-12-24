import type {
  SermonDiscussionGuideStatus,
  SermonDiscussionResponse
} from "@mbc/api-contracts";

import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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
export function guideSermonName(sermonId: string, sermonOptions: readonly AdminNameOption[]) {
  return sermonOptions.find((option) => option.value === sermonId)?.title ?? sermonId;
}
