import type { AiUsageRecord } from "@mbc/api-contracts";

import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function formatAiUsageTimestamp(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/** The badge tone of one AI request's outcome. */
export function aiUsageStatusTone(status: AiUsageRecord["status"]): AdminStatusTone {
  return status === "succeeded" ? "success" : "danger";
}

/** An enabled provider reads as success; a turned-off one as a warning. */
export function aiProviderTone(enabled: boolean | undefined): AdminStatusTone {
  return enabled ? "success" : "warning";
}
