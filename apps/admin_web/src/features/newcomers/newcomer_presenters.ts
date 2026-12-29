import {
  newcomerStatusSchema,
  openNewcomerStatuses,
  type NewcomerProfile,
  type NewcomerStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function newcomerStatusLabel(t: Translate, status: NewcomerStatus) {
  return codeLabel(t, "newcomerLabel.status", status);
}

/** Where the newcomer came from; a source the API names without a label reads as a phrase. */
export function newcomerSourceLabel(t: Translate, source: string) {
  return source ? codeLabel(t, "newcomerLabel.source", source) : t("common.notSet");
}

export function newcomerStatusItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "newcomerLabel.status", newcomerStatusSchema.options, allTitle);
}

export function newcomerStatusTone(status: NewcomerStatus): AdminStatusTone {
  if (status === "converted_to_member") return "success";
  if (status === "closed") return "neutral";
  return status === "new" ? "warning" : "info";
}

/** Whether the newcomer is still followed up. */
export function newcomerIsOpen(status: NewcomerStatus) {
  return openNewcomerStatuses.includes(status);
}

export function newcomerContactLine(
  newcomer: Pick<NewcomerProfile, "email" | "phone">
) {
  return [newcomer.email, newcomer.phone].filter(Boolean).join(" · ");
}
