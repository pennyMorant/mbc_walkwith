import type {
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipJourneyCreateRequest
} from "@mbc/api-contracts";

import { useFormCheck } from "@/core/ui/use_form_check";

import type {
  DiscipleshipStageForm,
  DiscipleshipTaskForm
} from "../discipleship_workspace_models";

/**
 * What each discipleship form is missing when Save, Add or Assign is
 * pressed (`use_form_check`). Permission, a chosen journey and pending
 * requests are not field problems: the page controller guards those.
 */
export function useDiscipleshipFormChecks(
  forms: {
    journey: DiscipleshipJourneyCreateRequest;
    stage: DiscipleshipStageForm;
    task: DiscipleshipTaskForm;
    assignment: DiscipleshipAssignmentCreateRequest;
  },
  t: (key: string) => string
) {
  const { journey, stage, task, assignment } = forms;
  return {
    journey: useFormCheck(() => ({
      title: journey.title.trim() ? null : t("form.required")
    })),
    stage: useFormCheck(() => ({
      title: stage.title.trim() ? null : t("form.required")
    })),
    task: useFormCheck(() => ({
      title: task.title.trim() ? null : t("form.required"),
      // Only a manual review needs no reference.
      referenceId:
        task.referenceType === "manual_review" || task.referenceId.trim()
          ? null
          : t("form.required")
    })),
    assignment: useFormCheck(() => ({
      userId: assignment.userId.trim() ? null : t("form.choose"),
      sourceId:
        assignment.sourceType === "member" || assignment.sourceId?.trim()
          ? null
          : t("form.choose")
    }))
  };
}
