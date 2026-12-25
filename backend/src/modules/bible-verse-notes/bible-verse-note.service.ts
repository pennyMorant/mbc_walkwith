import type {
  AdminBibleVerseNoteHideRequest,
  AdminBibleVerseNoteListQuery,
  BibleVerseNoteCreateRequest,
  BibleVerseNoteListQuery,
  BibleVerseNoteUpdateRequest
} from "@mbc/api-contracts";

import { settleClientRequest } from "../../shared/idempotency/client_request.js";
import {
  bibleVerseNoteAuthorRequired,
  bibleVerseNoteNotFound,
  bibleVerseNotePermissionDenied,
  bibleVerseNoteSubmissionConflict,
  bibleVerseNoteVerseInvalid
} from "./bible-verse-note-errors.js";
import {
  bibleVerseNoteAsSubmitted,
  bibleVerseNoteCreateRecord
} from "./bible_verse_note_client_request.js";
import { bibleVerseNoteModerationAudit } from "./bible_verse_note_audit.js";
import type {
  BibleVerseNoteAuthor,
  BibleVerseNoteRepository
} from "./bible-verse-note.repository.js";

export class BibleVerseNoteService {
  constructor(private readonly repository: BibleVerseNoteRepository) {}

  listPublished(query: BibleVerseNoteListQuery, viewer?: BibleVerseNoteAuthor) {
    return this.repository.listPublished(query, viewer ?? null);
  }

  listAdmin(query: AdminBibleVerseNoteListQuery) {
    return this.repository.listAdmin(query);
  }

  /**
   * A new note. Its clientRequestId makes it idempotent for its author: the
   * same submission again (a retry after a lost answer) writes nothing and
   * gets the answer the first one got; the same id with another note is
   * refused with idempotency_conflict.
   */
  async create(input: BibleVerseNoteCreateRequest, author: BibleVerseNoteAuthor) {
    validateVerseReference(input);
    const record = bibleVerseNoteCreateRecord(input, author);
    const result = await this.repository.create(record);
    const note = settleClientRequest(
      result,
      record.clientRequest,
      bibleVerseNoteSubmissionConflict
    );
    return result.status === "created"
      ? note
      : bibleVerseNoteAsSubmitted(note, record);
  }

  async update(
    id: string,
    input: BibleVerseNoteUpdateRequest,
    author: BibleVerseNoteAuthor
  ) {
    const result = await this.repository.updateOwned(id, input, author);
    if (result === "not_found") {
      throw bibleVerseNoteNotFound(id);
    }
    if (result === "permission_denied") {
      throw bibleVerseNotePermissionDenied(id);
    }
    return result;
  }

  async delete(id: string, author: BibleVerseNoteAuthor) {
    const result = await this.repository.deleteOwned(id, author);
    if (result === "not_found") {
      throw bibleVerseNoteNotFound(id);
    }
    if (result === "permission_denied") {
      throw bibleVerseNotePermissionDenied(id);
    }
    return { deleted: true };
  }

  /** Hides a published note, audited in its transaction. */
  async hide(
    id: string,
    input: AdminBibleVerseNoteHideRequest,
    actorAdminUserId: string | null
  ) {
    const note = await this.repository.hide(
      id,
      {
        ...(input.hiddenReason !== undefined
          ? { hiddenReason: input.hiddenReason }
          : {}),
        hiddenByAdminUserId: actorAdminUserId
      },
      (hidden) =>
        bibleVerseNoteModerationAudit(
          actorAdminUserId,
          "bible_verse_note.hide",
          hidden
        )
    );
    if (!note) {
      throw bibleVerseNoteNotFound(id);
    }
    return note;
  }

  /** Publishes a hidden note again, audited in its transaction. */
  async restore(id: string, actorAdminUserId: string | null) {
    const note = await this.repository.restore(id, (restored) =>
      bibleVerseNoteModerationAudit(
        actorAdminUserId,
        "bible_verse_note.restore",
        restored
      )
    );
    if (!note) {
      throw bibleVerseNoteNotFound(id);
    }
    return note;
  }
}

export function requireVerseNoteAuthor(author?: BibleVerseNoteAuthor | null) {
  if (!author) {
    throw bibleVerseNoteAuthorRequired();
  }
  return author;
}

function validateVerseReference(input: BibleVerseNoteCreateRequest) {
  const expectedPrefix = `${input.bookId}.${input.chapter}.`;
  if (
    !input.verseId.startsWith(expectedPrefix) ||
    input.verseId !== `${input.bookId}.${input.chapter}.${input.verse}`
  ) {
    throw bibleVerseNoteVerseInvalid(input.verseId);
  }
}
