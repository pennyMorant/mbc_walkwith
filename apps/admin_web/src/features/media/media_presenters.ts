import type { MediaAsset, MediaCleanupStatus } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

type Translate = (key: string) => string;

export type MediaLabelGroup =
  | "visibility"
  | "consentStatus"
  | "cleanupStatus"
  | "cleanupReason"
  | "usageSource"
  | "usageSlot";

/** The name for a code the media API returns (`core/i18n/media_messages.ts`). */
export function mediaLabel(t: Translate, group: MediaLabelGroup, value: string) {
  return codeLabel(t, `mediaLabel.${group}`, value);
}

export function mediaLabelItems<T extends string>(
  t: Translate,
  group: MediaLabelGroup,
  values: readonly T[]
) {
  return codeLabelItems(t, `mediaLabel.${group}`, values);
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
