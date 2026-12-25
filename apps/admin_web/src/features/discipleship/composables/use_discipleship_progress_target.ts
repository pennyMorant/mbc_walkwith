import type {
  DiscipleshipAssignment,
  DiscipleshipTaskProgress
} from "@mbc/api-contracts";
import { ref, watch } from "vue";

/**
 * The assignment whose progress is on screen. It follows its row in the
 * list, but stays open when the filtered list no longer holds it: saving one
 * task can move it out of the chosen status while other tasks still hold
 * unsaved progress.
 */
export function useDiscipleshipProgressTarget(input: {
  journeyId: () => string | undefined;
  assignments: () => DiscipleshipAssignment[];
}) {
  const progressAssignment = ref<DiscipleshipAssignment | null>(null);
  const progressDrawer = ref(false);

  watch(input.assignments, (rows) => {
    const row = rows.find((item) => item.id === progressAssignment.value?.id);
    if (row) progressAssignment.value = row;
  });
  watch(input.journeyId, () => {
    progressDrawer.value = false;
    progressAssignment.value = null;
  });

  function openProgress(assignment: DiscipleshipAssignment) {
    progressAssignment.value = assignment;
    progressDrawer.value = true;
  }

  function isProgressOpen(assignmentId: string) {
    return progressDrawer.value && progressAssignment.value?.id === assignmentId;
  }

  /** The saved task, also when no list row brings it back. */
  function showSavedProgress(saved: DiscipleshipTaskProgress) {
    const assignment = progressAssignment.value;
    if (assignment?.id !== saved.assignmentId) return;
    const progress = [
      ...assignment.progress.filter((item) => item.taskId !== saved.taskId),
      saved
    ];
    progressAssignment.value = {
      ...assignment,
      progress,
      completedTaskCount: progress.filter((item) => item.status === "completed")
        .length,
      updatedAt: saved.updatedAt
    };
  }

  return {
    isProgressOpen,
    openProgress,
    progressAssignment,
    progressDrawer,
    showSavedProgress
  };
}
