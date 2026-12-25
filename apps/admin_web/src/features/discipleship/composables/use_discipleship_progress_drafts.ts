import type {
  DiscipleshipAssignment,
  DiscipleshipTask,
  DiscipleshipTaskProgress,
  DiscipleshipTaskStatus
} from "@mbc/api-contracts";
import { computed, reactive, watch, type Ref } from "vue";

import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";

export type DiscipleshipTaskDraft = {
  status: DiscipleshipTaskStatus;
  note: string;
};

/** The progress an admin types for each task of one assignment; each is saved on its own. */
export function useDiscipleshipProgressDrafts(input: {
  drawer: Ref<boolean>;
  assignment: () => DiscipleshipAssignment | null;
  tasks: () => DiscipleshipTask[];
}) {
  const drafts = reactive<Record<string, DiscipleshipTaskDraft>>({});
  const editor = useDrawerDirtyGuard({
    drawer: input.drawer,
    forms: { drafts: () => drafts }
  });

  const taskRows = computed(() =>
    input.tasks().map((task) => ({ task, draft: draftForTask(task.id) }))
  );

  watch(
    () => [
      input.assignment()?.id,
      input.assignment()?.updatedAt,
      input.tasks().map((task) => task.id).join("|"),
      input.drawer.value
    ],
    ([assignmentId, , , open], previous) => {
      if (!open && previous) return;
      // Saving one task brings the assignment back; the others stay as typed.
      // A drawer opened again starts from what is saved.
      if (previous?.[3] && assignmentId === previous[0]) {
        editor.refill("drafts", syncDrafts);
      } else {
        syncDrafts();
        editor.markClean();
      }
    },
    { immediate: true }
  );

  function syncDrafts() {
    for (const key of Object.keys(drafts)) {
      delete drafts[key];
    }
    for (const task of input.tasks()) {
      const progress = progressForTask(task.id);
      drafts[task.id] = {
        status: progress?.status ?? "available",
        note: progress?.note ?? ""
      };
    }
  }

  function progressForTask(taskId: string): DiscipleshipTaskProgress | undefined {
    return input.assignment()?.progress.find((item) => item.taskId === taskId);
  }

  function draftForTask(taskId: string): DiscipleshipTaskDraft {
    if (!drafts[taskId]) {
      drafts[taskId] = { status: "available", note: "" };
    }
    return drafts[taskId];
  }

  function isTaskDirty(taskId: string, draft: DiscipleshipTaskDraft) {
    const progress = progressForTask(taskId);
    return (
      draft.status !== (progress?.status ?? "available") ||
      draft.note.trim() !== (progress?.note.trim() ?? "")
    );
  }

  return { editor, isTaskDirty, taskRows };
}
