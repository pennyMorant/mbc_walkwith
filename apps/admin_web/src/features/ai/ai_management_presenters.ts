import type { AiUsageRecord } from "@mbc/api-contracts";

import { codeLabel, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function formatAiUsageTimestamp(value: string, locale: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/** The name for a code on a usage record (`core/i18n/ai_messages.ts`). */
export function aiLabel(t: Translate, group: "usageStatus" | "task", value: string) {
  return codeLabel(t, `aiLabel.${group}`, value);
}

/** The badge tone of one AI request's outcome. */
export function aiUsageStatusTone(status: AiUsageRecord["status"]): AdminStatusTone {
  return status === "succeeded" ? "success" : "danger";
}

/** An enabled provider reads as success; a turned-off one as a warning. */
export function aiProviderTone(enabled: boolean | undefined): AdminStatusTone {
  return enabled ? "success" : "warning";
}
