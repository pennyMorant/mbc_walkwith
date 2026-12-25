import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed, reactive } from "vue";

import {
  listBibleVerseNotes,
  type BibleVerseNoteFilters
} from "@/core/api/bible_verse_notes";
import {
  nextAdminListCursor,
  useAdminListPages
} from "@/core/query/use_admin_list_pages";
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
  const notesQuery = useInfiniteQuery({
    queryKey: computed(() => ["bible-verse-notes", appliedFilters.value]),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, queryKey }) =>
      listBibleVerseNotes({
        ...(queryKey[1] as BibleVerseNoteFilters),
        ...(pageParam ? { cursor: pageParam } : {})
      }),
    getNextPageParam: nextAdminListCursor
  });

  const notePages = useAdminListPages(notesQuery);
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
    notes: notePages.items,
    notesQuery,
    refreshError
  };
}
