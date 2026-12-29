import type { AuditLog } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { codeLabelOrPhrase, type Translate } from "@/core/i18n/code_labels";
import type { AppLocale } from "@/core/i18n/i18n";

export type AuditChange = {
  field: string;
  before: unknown;
  after: unknown;
  changed: boolean;
};

/**
 * What an entry recorded, a field to a row, the changed ones first. Ids are
 * left out: they stand with the technical details.
 */
export function auditChanges(log: Pick<AuditLog, "beforeJson" | "afterJson">): AuditChange[] {
  const before = recordOf(log.beforeJson);
  const after = recordOf(log.afterJson);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((field) => !/^id$|Ids?$/.test(field))
    .map((field) => ({
      field,
      before: before[field],
      after: after[field],
      changed: JSON.stringify(before[field]) !== JSON.stringify(after[field])
    }))
    .sort((first, second) => Number(second.changed) - Number(first.changed));
}

/** Whether the entry has both sides; one that creates or reads has one. */
export function auditHasBefore(log: Pick<AuditLog, "beforeJson">) {
  return Object.keys(recordOf(log.beforeJson)).length > 0;
}

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** "startsAt" reads "Starts"; one without a name reads as its words. */
export function auditFieldLabel(t: Translate, field: string) {
  const key = `auditField.${field}`;
  const label = t(key);
  return label === key
    ? codeLabelOrPhrase(t, "auditField", field.replace(/([A-Z])/g, "_$1"))
    : label;
}

export function auditValueText(t: Translate, locale: AppLocale, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return t(value ? "auditValue.yes" : "auditValue.no");
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    return value.length > 0
      ? value.map((item) => auditValueText(t, locale, item)).join(", ")
      : "—";
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([field, item]) => `${auditFieldLabel(t, field)}: ${auditValueText(t, locale, item)}`)
      .join("; ");
  }
  const text = String(value);
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(text)) return formatAdminDateTime(text, locale);
  // A code such as "needs_review"; anything else was written by a person.
  return /^[a-z]+(_[a-z]+)*$/.test(text) ? codeLabelOrPhrase(t, "auditValue", text) : text;
}
