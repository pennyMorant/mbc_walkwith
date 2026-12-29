import { computed, reactive, watch } from "vue";

import { listBibleVerseNotes } from "@/core/api/bible_verse_notes";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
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
    searchKeys: ["query"]
  });
  // A chapter is one of the chosen book's.
  watch(
    () => filters.bookId,
    () => (filters.chapter = 0),
    { flush: "sync" }
  );
  const appliedFilters = filterState.applied;
  const {
    query: notesQuery,
    rows: notes,
    pages: notePages
  } = usePagedListQuery({
    queryKey: () => ["bible-verse-notes", appliedFilters.value] as const,
    readPage: (queryKey, cursor) =>
      listBibleVerseNotes({
        ...queryKey[1],
        ...(cursor ? { cursor } : {})
      })
  });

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
    notePages,
    notes,
    notesQuery,
    refreshError
  };
}
