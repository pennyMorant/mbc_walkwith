import type { MediaAsset, MediaCleanupStatus } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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

/** A cleanup task's status badge. */
export function mediaCleanupStatusTone(status: MediaCleanupStatus): AdminStatusTone {
  if (status === "succeeded") return "success";
  if (status === "failed") return "danger";
  return "warning";
}

/** An asset's consent badge: approved can be shown, restricted must not be. */
export function mediaConsentTone(status: MediaAsset["consentStatus"]): AdminStatusTone {
  if (status === "approved") return "success";
  if (status === "restricted") return "danger";
  return "warning";
}
