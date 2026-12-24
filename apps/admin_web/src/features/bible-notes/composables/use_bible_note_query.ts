import { useQuery } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import {
  listBibleVerseNotes,
  type BibleVerseNoteFilters
} from "@/core/api/bible_verse_notes";
import { useAdminFilters } from "@/core/ui/use_admin_filters";

import {
  bibleNoteFilterSnapshot,
  createBibleNoteFilterForm,
  sameBibleNoteFilters
} from "../bible_note_workspace_models";

export function useBibleNoteQuery() {
  const filters = reactive(createBibleNoteFilterForm());
  const filterState = useAdminFilters({
    form: filters,
    defaults: createBibleNoteFilterForm,
    snapshot: bibleNoteFilterSnapshot,
    same: sameBibleNoteFilters,
    searchKeys: ["query"],
    textKeys: ["verseId"]
  });
  const appliedFilters = filterState.applied;
  const notesQuery = useQuery({
    queryKey: computed(() => ["bible-verse-notes", appliedFilters.value]),
    queryFn: ({ queryKey }) =>
      listBibleVerseNotes(queryKey[1] as BibleVerseNoteFilters)
  });

  const notes = computed(() => notesQuery.data.value ?? []);
  const initialError = computed(() =>
    notesQuery.data.value === undefined ? notesQuery.error.value : null
  );
  const refreshError = computed(() =>
    notesQuery.data.value !== undefined ? notesQuery.error.value : null
  );

  return {
    filterState,
    filters,
    initialError,
    notes,
    notesQuery,
    refreshError
  };
}
