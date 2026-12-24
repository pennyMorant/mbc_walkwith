import type {
  GroupApplicationStatus,
  GroupAttendanceStatus,
  MinistryGroupStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function formatGroupDate(value: string, locale: string) {
  return formatDate(value, locale, { dateStyle: "medium" });
}

export function formatGroupDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) {
    return "";
  }
  return formatDate(value, locale, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function formatDate(
  value: string,
  locale: string,
  options: Intl.DateTimeFormatOptions
) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, options).format(date);
}

/** The kinds of group codes `group_messages.ts` names. */
export type GroupLabelKind =
  | "status"
  | "application"
  | "membership"
  | "materialType"
  | "task"
  | "attendance";

export function groupLabel(t: Translate, kind: GroupLabelKind, code: string) {
  return codeLabel(t, `groupLabel.${kind}`, code);
}

/** Select items for group codes; filters pass `t("common.all")` first. */
export function groupLabelItems(
  t: Translate,
  kind: GroupLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `groupLabel.${kind}`, codes, allTitle);
}

export function groupVisibilityItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "visibilityLabel", visibilityLevels, allTitle);
}

const visibilityLevels = ["public", "members", "group", "private"] as const;

/** An active group reads as active; a paused one needs a look. */
export function groupStatusTone(status: MinistryGroupStatus): AdminStatusTone {
  if (status === "active") return "success";
  if (status === "paused") return "warning";
  return "neutral";
}

/** A submitted application waits for review. */
export function groupApplicationStatusTone(
  status: GroupApplicationStatus
): AdminStatusTone {
  if (status === "submitted") return "warning";
  if (status === "approved") return "success";
  if (status === "declined") return "danger";
  return "neutral";
}

export function groupAttendanceStatusTone(
  status: GroupAttendanceStatus
): AdminStatusTone {
  if (status === "present") return "success";
  if (status === "absent") return "warning";
  return "neutral";
}
