import type {
  BibleVerseNote,
  BibleVerseNoteCreateRequest
} from "@mbc/api-contracts";

import { keyedCreate } from "../../shared/idempotency/keyed_create.js";
import type {
  BibleVerseNoteAuthor,
  BibleVerseNoteCreateRecord
} from "./bible-verse-note.repository.js";

/**
 * A new note as it is stored, with its submission id and the hash of what
 * it asks for. The author is not in the hash: the id is unique per author.
 * The name a guest gives is, a member's is not: the backend reads it.
 */
export function bibleVerseNoteCreateRecord(
  input: BibleVerseNoteCreateRequest,
  author: BibleVerseNoteAuthor
): BibleVerseNoteCreateRecord {
  const requested = keyedCreate(input.clientRequestId, {
    verseId: input.verseId,
    bookId: input.bookId,
    chapter: input.chapter,
    verse: input.verse,
    content: input.content.trim(),
    externalDisplayName: author.type === "external" ? author.displayName : null
  });
  return { ...requested, author };
}

/**
 * The answer the first submission got, for a retry of it: the text and the
 * guest's name it sent, with the id and time of the note it made. Nothing shows how the author or
 * staff changed the note since.
 */
export function bibleVerseNoteAsSubmitted(
  earlier: BibleVerseNote,
  record: BibleVerseNoteCreateRecord
): BibleVerseNote {
  return {
    ...earlier,
    content: record.content,
    authorDisplayName: record.externalDisplayName ?? earlier.authorDisplayName,
    updatedAt: earlier.createdAt
  };
}
