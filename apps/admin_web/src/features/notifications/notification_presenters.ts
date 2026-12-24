import type {
  NotificationAudience,
  NotificationDeliveryStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

/** The notification's kind by name ("Sermon published"), never `sermon_published`. */
export function notificationTypeLabel(t: Translate, type: string) {
  return codeLabel(t, "notifications.type", type);
}

export function notificationStatusLabel(
  t: Translate,
  status: NotificationDeliveryStatus
) {
  return codeLabel(t, "notificationLabel.status", status);
}

/** The badge tone of a delivery's status. */
export function notificationStatusTone(status: NotificationDeliveryStatus): AdminStatusTone {
  const tones: Record<NotificationDeliveryStatus, AdminStatusTone> = {
    queued: "info",
    sent: "success",
    failed: "danger",
    retrying: "warning",
    cancelled: "neutral"
  };
  return tones[status];
}

export function notificationAudienceLabel(t: Translate, audience: NotificationAudience) {
  return codeLabel(t, "notificationLabel.audience", audience);
}

/** The member setting a delivery respects ("Weekly bulletin"), if any. */
export function notificationPreferenceLabel(t: Translate, preferenceKey: string | null) {
  return preferenceKey
    ? codeLabel(t, "notificationLabel.preference", preferenceKey)
    : t("common.notSet");
}

export function notificationStatusItems(
  t: Translate,
  statuses: ReadonlyArray<NotificationDeliveryStatus | "">
) {
  return codeLabelItems(t, "notificationLabel.status", statuses, t("common.all"));
}

export function notificationTypeItems(t: Translate, types: readonly string[]) {
  return codeLabelItems(t, "notifications.type", types, t("common.all"));
}
