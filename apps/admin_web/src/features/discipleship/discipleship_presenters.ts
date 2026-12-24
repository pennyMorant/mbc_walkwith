import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

/** The discipleship codes the page names, each under `discipleshipLabel.<kind>`. */
export type DiscipleshipLabelKind =
  | "journeyStatus"
  | "assignmentStatus"
  | "source"
  | "taskStatus"
  | "reference";

export function discipleshipLabel(t: Translate, kind: DiscipleshipLabelKind, code: string) {
  return codeLabel(t, `discipleshipLabel.${kind}`, code);
}

/** Select items for a kind; with `allTitle`, "" (every value) comes first. */
export function discipleshipLabelItems(
  t: Translate,
  kind: DiscipleshipLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `discipleshipLabel.${kind}`, codes, allTitle);
}
