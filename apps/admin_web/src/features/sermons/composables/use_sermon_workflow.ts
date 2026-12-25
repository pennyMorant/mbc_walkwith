import type { Sermon } from "@mbc/api-contracts";
import { ref, type Ref } from "vue";

import { getAdminSermon } from "@/core/api/sermons";

type UseSermonWorkflowInput = {
  selectedSermon: Ref<Sermon | null>;
  /** Shows the sermon's new state without dropping unsaved edits. */
  refillEditor: (sermon: Sermon) => void;
};

export function useSermonWorkflow(input: UseSermonWorkflowInput) {
  const { selectedSermon, refillEditor } = input;
  const sermonWorkflowRefreshing = ref(false);

  async function refreshSelectedSermonWorkflow() {
    const sermonId = selectedSermon.value?.id;
    if (!sermonId || sermonWorkflowRefreshing.value) {
      return;
    }
    sermonWorkflowRefreshing.value = true;
    try {
      const sermon = await getAdminSermon(sermonId);
      // A save answered meanwhile can be newer than this read.
      const selected = selectedSermon.value;
      if (selected?.id === sermonId && selected.revision <= sermon.revision) {
        refillEditor(sermon);
      }
    } finally {
      sermonWorkflowRefreshing.value = false;
    }
  }

  return {
    sermonWorkflowRefreshing,
    refreshSelectedSermonWorkflow
  };
}
