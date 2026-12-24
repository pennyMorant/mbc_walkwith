import {
  prayerStatusSchema,
  prayerVisibilitySchema,
  type PrayerStatus,
  type PrayerVisibility
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

/** A pending request waits for moderation, so it reads 待审核, not a generic "pending". */
export function prayerStatusLabel(t: Translate, status: PrayerStatus) {
  return codeLabel(t, "prayerLabel.status", status);
}

export function prayerVisibilityLabel(t: Translate, visibility: PrayerVisibility) {
  return codeLabel(t, "visibilityLabel", visibility);
}

export function prayerStatusItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "prayerLabel.status", prayerStatusSchema.options, allTitle);
}

export function prayerVisibilityItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "visibilityLabel", prayerVisibilitySchema.options, allTitle);
}

export function prayerStatusColor(status: PrayerStatus) {
  if (status === "approved") return "success";
  if (status === "hidden") return "error";
  if (status === "archived") return "secondary";
  return "warning";
}

export function prayerVisibilityColor(visibility: PrayerVisibility) {
  if (visibility === "public" || visibility === "members") return "success";
  if (visibility === "private") return "error";
  return "primary";
}

export function formatPrayerDateTime(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}
