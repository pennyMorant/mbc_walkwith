import {
  carePrivacyLevelSchema,
  careRequestStatusSchema,
  type CareFollowUpStatus,
  type CarePrivacyLevel,
  type CareRequestStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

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

/** Follow-up choices, the usual one (done) first. */
export function careFollowUpStatusItems(t: Translate) {
  const statuses: readonly CareFollowUpStatus[] = ["completed", "planned", "cancelled"];
  return codeLabelItems(t, "careLabel.followUp", statuses);
}
