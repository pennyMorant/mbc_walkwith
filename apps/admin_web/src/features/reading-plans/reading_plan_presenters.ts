import type { ReadingPlan, ReadingPlanAssignment } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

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

/** A plan's status badge: published reads as live, paused as waiting. */
export function readingPlanStatusTone(status: ReadingPlan["status"]): AdminStatusTone {
  const tones: Record<ReadingPlan["status"], AdminStatusTone> = {
    draft: "neutral",
    published: "success",
    paused: "warning",
    archived: "neutral"
  };
  return tones[status];
}

/** An assignment's status badge: done reads as success, given up as a gap. */
export function readingPlanAssignmentStatusTone(
  status: ReadingPlanAssignment["status"]
): AdminStatusTone {
  const tones: Record<ReadingPlanAssignment["status"], AdminStatusTone> = {
    not_started: "neutral",
    active: "info",
    completed: "success",
    paused: "warning",
    abandoned: "neutral"
  };
  return tones[status];
}
