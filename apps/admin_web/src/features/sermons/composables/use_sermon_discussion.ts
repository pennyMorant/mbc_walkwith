import type { SermonDiscussion, SermonDiscussionSaveRequest } from "@mbc/api-contracts";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, watch } from "vue";

import { getSermonDiscussion, saveSermonDiscussion } from "@/core/api/sermons";

/** One line of the discussion; a line left blank is not saved. */
export type DiscussionLine = { id: string; text: string };

export type DiscussionForm = {
  questions: DiscussionLine[];
  actionSteps: DiscussionLine[];
  prayerPrompts: DiscussionLine[];
};

export type DiscussionSave = {
  sermonId: string;
  request: SermonDiscussionSaveRequest;
};

/**
 * The discussion part of the open sermon. It is saved with the sermon, by
 * the same button, and only when it was changed.
 */
export function useSermonDiscussion(input: {
  sermonId: () => string | null;
  /** Whether the form holds edits; a reload leaves those alone. */
  isDirty: () => boolean;
  markClean: () => void;
}) {
  const queryClient = useQueryClient();
  const form = reactive<DiscussionForm>(emptyForm());
  const query = useQuery({
    queryKey: computed(() => ["sermon-discussion", input.sermonId() ?? ""]),
    enabled: computed(() => input.sermonId() !== null),
    queryFn: ({ queryKey }) => getSermonDiscussion(queryKey[1]!)
  });
  const loaded = (sermonId: string) =>
    queryClient.getQueryData<SermonDiscussion>(["sermon-discussion", sermonId]);
  const count = computed(
    () => form.questions.filter((line) => line.text.trim()).length
  );
  watch([() => input.sermonId(), query.data], ([sermonId]) => {
    if (sermonId && !input.isDirty()) fill(loaded(sermonId));
  });

  function fill(discussion: SermonDiscussion | undefined) {
    Object.assign(form, discussion ? formOf(discussion) : emptyForm());
    input.markClean();
  }

  /** A sermon is opened: its discussion is shown once it is there. */
  function open(sermonId: string) {
    fill(loaded(sermonId));
  }

  /** What the sermon's save sends of it; null when nothing changed. */
  function pendingSave(sermonId: string): DiscussionSave | null {
    const read = loaded(sermonId);
    if (!read || !input.isDirty()) return null;
    return {
      sermonId,
      request: {
        expectedRevision: read.revision,
        questions: written(form.questions).map(({ id, text }) => ({ id, prompt: text })),
        actionSteps: written(form.actionSteps).map(({ id, text }) => ({ id, title: text })),
        prayerPrompts: written(form.prayerPrompts).map(({ text }) => text)
      }
    };
  }

  async function save({ sermonId, request }: DiscussionSave) {
    try {
      const saved = await saveSermonDiscussion(sermonId, request);
      queryClient.setQueryData(["sermon-discussion", sermonId], saved);
      if (input.sermonId() === sermonId) fill(saved);
    } catch (error) {
      // Another admin may have saved it meanwhile; what was typed stays.
      void queryClient.invalidateQueries({
        queryKey: ["sermon-discussion", sermonId]
      });
      throw error;
    }
  }

  return { count, form, open, pendingSave, query, save };
}

function emptyForm(): DiscussionForm {
  return { questions: [], actionSteps: [], prayerPrompts: [] };
}

function formOf(discussion: SermonDiscussion): DiscussionForm {
  return {
    questions: discussion.questions.map(({ id, prompt }) => ({ id, text: prompt })),
    actionSteps: discussion.actionSteps.map(({ id, title }) => ({ id, text: title })),
    prayerPrompts: discussion.prayerPrompts.map((text, index) => ({
      id: String(index),
      text
    }))
  };
}

function written(lines: DiscussionLine[]) {
  return lines
    .map((line) => ({ ...line, text: line.text.trim() }))
    .filter((line) => line.text);
}
