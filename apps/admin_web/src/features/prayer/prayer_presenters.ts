import {
  prayerStatusSchema,
  prayerVisibilitySchema,
  type PrayerStatus,
  type PrayerVisibility
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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

export function prayerStatusTone(status: PrayerStatus): AdminStatusTone {
  if (status === "approved") return "success";
  if (status === "hidden") return "danger";
  if (status === "archived") return "neutral";
  return "warning";
}

/**
 * Who can read the request. A private request stands out, so it is not
 * shared by mistake; a group request is marked; wider audiences stay quiet.
 */
export function prayerVisibilityTone(visibility: PrayerVisibility): AdminStatusTone {
  if (visibility === "private") return "danger";
  if (visibility === "group") return "info";
  return "neutral";
}

export function formatPrayerDateTime(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}
