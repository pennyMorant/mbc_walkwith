import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

export function formatCourseDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

/** The course codes the page names, each under `courseLabel.<kind>`. */
export type CourseLabelKind =
  | "status"
  | "lessonStatus"
  | "enrollmentStatus";

export function courseLabel(t: Translate, kind: CourseLabelKind, code: string) {
  return codeLabel(t, `courseLabel.${kind}`, code);
}

/** Select items for a kind; with `allTitle`, "" (every value) comes first. */
export function courseLabelItems(
  t: Translate,
  kind: CourseLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `courseLabel.${kind}`, codes, allTitle);
}
