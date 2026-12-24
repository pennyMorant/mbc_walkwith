import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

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
