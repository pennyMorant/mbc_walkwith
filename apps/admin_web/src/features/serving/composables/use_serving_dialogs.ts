import { ref } from "vue";

import {
  createAssignmentForm,
  createAvailabilityForm,
  createCheckInForm,
  createRoleForm,
  createTeamForm
} from "../serving_workspace_models";
import type {
  ServingMutationScope,
  useServingMutationFeedback
} from "./use_serving_mutation_feedback";
import type { useServingWorkspaceState } from "./use_serving_workspace_state";

export type ServingDialog =
  | "team"
  | "role"
  | "assignment"
  | "availability"
  | "checkIn";

const scopes: Record<ServingDialog, ServingMutationScope> = {
  team: "team-create",
  role: "role-create",
  assignment: "assignment-create",
  availability: "availability-create",
  checkIn: "check-in"
};

/** The page's forms, one dialog at a time over the lists they add to. */
export function useServingDialogs(
  workspace: ReturnType<typeof useServingWorkspaceState>,
  feedback: Pick<ReturnType<typeof useServingMutationFeedback>, "clear">
) {
  const dialog = ref<ServingDialog | null>(null);

  const reset: Record<ServingDialog, () => void> = {
    team: () => {
      Object.assign(workspace.teamForm, createTeamForm());
      workspace.teamCheck.reset();
    },
    role: () => {
      Object.assign(workspace.roleForm, createRoleForm());
      workspace.roleCheck.reset();
    },
    assignment: () => {
      Object.assign(workspace.assignmentForm, createAssignmentForm());
      workspace.assignmentCheck.reset();
    },
    availability: () => {
      Object.assign(workspace.availabilityForm, createAvailabilityForm());
      workspace.availabilityCheck.reset();
    },
    checkIn: () => {
      Object.assign(workspace.checkInForm, createCheckInForm());
      workspace.checkInCheck.reset();
    }
  };

  function openDialog(name: ServingDialog) {
    dialog.value = name;
  }

  /** Asks first when something typed would be lost. */
  function closeDialog() {
    const name = dialog.value;
    if (!name) return;
    workspace.editor.requestLeave(() => {
      reset[name]();
      workspace.editor.markClean(name);
      feedback.clear(scopes[name]);
      dialog.value = null;
    }, [name]);
  }

  /** The form was saved as it stands. */
  function finishDialog(name: ServingDialog) {
    if (dialog.value === name) dialog.value = null;
  }

  return { closeDialog, dialog, finishDialog, openDialog };
}
