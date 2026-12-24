import type {
  NewcomerConversionStatus,
  NewcomerFollowUpStatus,
  NewcomerProfile,
  NewcomerStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export const newcomerStatusOptions = [
  "new",
  "assigned",
  "contacted",
  "visited",
  "invited_to_group",
  "invited_to_course",
  "in_discipleship",
  "converted_to_member",
  "paused",
  "closed"
] as const;

export const conversionStatusOptions = [
  "none",
  "linked_existing_member",
  "created_member",
  "declined"
] as const;

export const followUpStatusOptions = [
  "completed",
  "planned",
  "missed",
  "cancelled"
] as const;

export function newcomerStatusLabel(t: Translate, status: NewcomerStatus) {
  return codeLabel(t, "newcomerLabel.status", status);
}

export function newcomerFollowUpStatusLabel(
  t: Translate,
  status: NewcomerFollowUpStatus
) {
  return codeLabel(t, "newcomerLabel.followUp", status);
}

/** Where the newcomer came from; a source the API names without a label reads as a phrase. */
export function newcomerSourceLabel(t: Translate, source: string) {
  return source ? codeLabel(t, "newcomerLabel.source", source) : t("common.notSet");
}

export function newcomerStatusItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "newcomerLabel.status", newcomerStatusOptions, allTitle);
}

export function newcomerConversionItems(t: Translate) {
  return codeLabelItems(
    t,
    "newcomerLabel.conversion",
    conversionStatusOptions satisfies readonly NewcomerConversionStatus[]
  );
}

export function newcomerFollowUpStatusItems(t: Translate) {
  return codeLabelItems(
    t,
    "newcomerLabel.followUp",
    followUpStatusOptions satisfies readonly NewcomerFollowUpStatus[]
  );
}

export function newcomerStatusTone(status: NewcomerStatus): AdminStatusTone {
  if (status === "converted_to_member") return "success";
  if (status === "closed" || status === "paused") return "neutral";
  if (status === "new") return "warning";
  if (status === "in_discipleship") return "accent";
  return "info";
}

export function newcomerFollowUpStatusTone(
  status: NewcomerFollowUpStatus
): AdminStatusTone {
  if (status === "completed") return "success";
  if (status === "planned") return "info";
  if (status === "missed") return "warning";
  return "neutral";
}

export function newcomerContactLine(
  newcomer: Pick<NewcomerProfile, "email" | "phone">
) {
  return [newcomer.email, newcomer.phone].filter(Boolean).join(" · ");
}

export function isoToDateTimeInput(value: string | null) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 16);
}

export function dateTimeInputToIso(value: string) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
