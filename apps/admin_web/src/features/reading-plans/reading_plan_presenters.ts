import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

/** The readingPlan codes the page names, each under `readingPlanLabel.<kind>`. */
export type ReadingPlanLabelKind =
  | "status"
  | "visibility"
  | "assignmentStatus"
  | "source"
  | "userType";

export function readingPlanLabel(t: Translate, kind: ReadingPlanLabelKind, code: string) {
  return codeLabel(t, `readingPlanLabel.${kind}`, code);
}

/** Select items for a kind; with `allTitle`, "" (every value) comes first. */
export function readingPlanLabelItems(
  t: Translate,
  kind: ReadingPlanLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `readingPlanLabel.${kind}`, codes, allTitle);
}
