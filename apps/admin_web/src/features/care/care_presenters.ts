import {
  carePrivacyLevelSchema,
  careRequestStatusSchema,
  type CareFollowUpStatus,
  type CarePrivacyLevel,
  type CareRequestStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function careStatusLabel(t: Translate, status: CareRequestStatus) {
  return codeLabel(t, "careLabel.status", status);
}

export function carePrivacyLabel(t: Translate, privacy: CarePrivacyLevel) {
  return codeLabel(t, "careLabel.privacy", privacy);
}

export function careFollowUpStatusLabel(t: Translate, status: CareFollowUpStatus) {
  return codeLabel(t, "careLabel.followUp", status);
}

export function careStatusItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "careLabel.status", careRequestStatusSchema.options, allTitle);
}

export function carePrivacyItems(t: Translate) {
  return codeLabelItems(t, "careLabel.privacy", carePrivacyLevelSchema.options);
}

export function careStatusTone(status: CareRequestStatus): AdminStatusTone {
  if (status === "resolved") return "success";
  if (status === "archived") return "neutral";
  if (status === "assigned" || status === "in_progress") return "info";
  return "warning";
}

/** Who may read the request; the most restricted level stands out. */
export function carePrivacyTone(privacy: CarePrivacyLevel): AdminStatusTone {
  if (privacy === "admin_restricted") return "danger";
  if (privacy === "assigned_team") return "info";
  return "warning";
}

export function careFollowUpStatusTone(status: CareFollowUpStatus): AdminStatusTone {
  if (status === "completed") return "success";
  if (status === "planned") return "info";
  return "neutral";
}

/** Follow-up choices, the usual one (done) first. */
export function careFollowUpStatusItems(t: Translate) {
  const statuses: readonly CareFollowUpStatus[] = ["completed", "planned", "cancelled"];
  return codeLabelItems(t, "careLabel.followUp", statuses);
}
