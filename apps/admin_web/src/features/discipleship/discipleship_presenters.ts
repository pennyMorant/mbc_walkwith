import { discipleshipJourneyStatusSchema } from "@mbc/api-contracts";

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

/**
 * The journey list's status filter. Its empty value lists every journey, so
 * that value comes first and is named, instead of showing an empty box.
 */
export function discipleshipJourneyFilterStatusItems(t: Translate) {
  return discipleshipLabelItems(
    t,
    "journeyStatus",
    discipleshipJourneyStatusSchema.options,
    t("common.all")
  );
}
