import type {
  AdminBibleVerseNote,
  BibleVerseNoteAuthorType,
  BibleVerseNoteStatus
} from "@mbc/api-contracts";

import type { BibleVerseNoteFilters } from "@/core/api/bible_verse_notes";

export type BibleNoteFilterForm = {
  query: string;
  bookId: string;
  /** A chapter of the book; 0 for all of it. */
  chapter: number;
  status: BibleVerseNoteStatus | "";
  authorType: BibleVerseNoteAuthorType | "";
};

export type BibleNoteModerationForm = {
  hiddenReason: string;
};

export function createBibleNoteFilterForm(): BibleNoteFilterForm {
  return { query: "", bookId: "", chapter: 0, status: "", authorType: "" };
}

export function bibleNoteFilterSnapshot(
  filters: BibleNoteFilterForm
): BibleVerseNoteFilters {
  return {
    query: filters.query.trim(),
    bookId: filters.bookId,
    chapter: filters.bookId ? filters.chapter : 0,
    status: filters.status,
    authorType: filters.authorType,
    limit: 100
  };
}

export function sameBibleNoteFilters(
  current: BibleVerseNoteFilters,
  next: BibleVerseNoteFilters
) {
  return (
    current.query === next.query &&
    current.bookId === next.bookId &&
    current.chapter === next.chapter &&
    current.status === next.status &&
    current.authorType === next.authorType &&
    current.limit === next.limit
  );
}

export function createBibleNoteModerationForm(): BibleNoteModerationForm {
  return { hiddenReason: "" };
}

export function fillBibleNoteModerationForm(
  form: BibleNoteModerationForm,
  note: AdminBibleVerseNote
) {
  form.hiddenReason = note.hiddenReason ?? "";
}

export function bibleNoteCommandTargetsSelection(
  selectedNoteId: string | null,
  commandNoteId: string
) {
  return selectedNoteId === commandNoteId;
}
