import {
  discipleshipJourneyStatusSchema,
  type DiscipleshipAssignmentStatus,
  type DiscipleshipJourneyStatus,
  type DiscipleshipTaskStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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

/** An active journey reads as active; a paused one needs a look. */
export function discipleshipJourneyStatusTone(
  status: DiscipleshipJourneyStatus
): AdminStatusTone {
  if (status === "active") return "success";
  if (status === "paused") return "warning";
  return "neutral";
}

/** A blocked assignment needs a look; a cancelled one stands out. */
export function discipleshipAssignmentStatusTone(
  status: DiscipleshipAssignmentStatus
): AdminStatusTone {
  if (status === "completed") return "success";
  if (status === "in_progress") return "info";
  if (status === "blocked") return "warning";
  if (status === "cancelled") return "danger";
  return "neutral";
}

/** A task waiting for review needs a look; locked and skipped stay quiet. */
export function discipleshipTaskStatusTone(
  status: DiscipleshipTaskStatus
): AdminStatusTone {
  if (status === "completed") return "success";
  if (status === "needs_review") return "warning";
  if (status === "in_progress") return "accent";
  if (status === "available") return "info";
  return "neutral";
}
