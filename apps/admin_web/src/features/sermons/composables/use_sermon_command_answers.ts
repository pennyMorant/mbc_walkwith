import type { Sermon } from "@mbc/api-contracts";
import type { Ref } from "vue";

import type { ApiErrorTranslate } from "@/core/api/api_errors";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import type { SentFormValues } from "@/core/ui/use_drawer_dirty_guard";

import {
  sermonMutationTargetsSelection,
  type SermonUpdateIntent
} from "../sermon_mutation_models";

type SermonCommandAnswersInput = {
  selectedSermon: Ref<Sermon | null>;
  detailDrawer: Ref<boolean>;
  refillEditor: (sermon: Sermon, sent: SentFormValues) => void;
  refreshList: () => unknown;
  t: ApiErrorTranslate;
};

/** What the sermon drawer does with the answer, or failure, of a command. */
export function useSermonCommandAnswers({
  selectedSermon,
  detailDrawer,
  refillEditor,
  refreshList,
  t
}: SermonCommandAnswersInput) {
  /** The sermon after a command that saved none of the form. */
  function applyServerSermonResult(sermon: Sermon) {
    if (selectedSermon.value?.id === sermon.id) selectedSermon.value = sermon;
  }

  /**
   * The saved sermon, if it is the one chosen now: its drawer may have been
   * closed and opened again while the save ran.
   */
  function showSavedSermon(sermon: Sermon, { sent }: SermonUpdateIntent) {
    const selected = selectedSermon.value;
    if (selected?.id !== sermon.id || selected.revision > sermon.revision) {
      return;
    }
    refillEditor(sermon, sent);
  }

  async function applyUpdateResult(sermon: Sermon, intent: SermonUpdateIntent) {
    showSavedSermon(sermon, intent);
    await refreshList();
    // Opened again from the old list meanwhile, it still shows the old sermon.
    showSavedSermon(sermon, intent);
  }

  const reportCommandFailure = useCommandFailure(t);
  // The drawer shows the errors of the sermon and revision it holds.
  function reportFailure(error: unknown, target: object) {
    reportCommandFailure(
      error,
      detailDrawer.value &&
        sermonMutationTargetsSelection(selectedSermon.value, target)
    );
  }

  return {
    applyServerSermonResult,
    applyUpdateResult,
    reportCommandFailure,
    reportFailure
  };
}
