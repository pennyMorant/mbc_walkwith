import type {
  AdminBibleVerseNote,
  AdminBibleVerseNoteListQuery,
  BibleVerseNote,
  BibleVerseNoteListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  BibleVerseNoteAuthor,
  BibleVerseNoteCreateRecord,
  BibleVerseNoteRepository,
  BibleVerseNoteUpdateRecord
} from "./bible-verse-note.repository.js";

export class InMemoryBibleVerseNoteRepository
  implements BibleVerseNoteRepository
{
  private notes = new Map<string, AdminBibleVerseNote>();
  // Each note's submission, by its author.
  private clientRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async listPublished(
    query: BibleVerseNoteListQuery,
    viewer?: BibleVerseNoteAuthor | null
  ): Promise<ListPage<BibleVerseNote>> {
    const notes = [...this.notes.values()]
      .filter((note) => note.status === "published")
      .filter((note) => note.verseId === query.verseId)
      .map((note) => publicNoteFromAdmin(note, viewer));
    return pageAfterListCursor(notes, noteListKey, query);
  }

  async listAdmin(
    query: AdminBibleVerseNoteListQuery
  ): Promise<ListPage<AdminBibleVerseNote>> {
    const notes = [...this.notes.values()].filter((note) => {
      if (query.status) {
        if (note.status !== query.status) {
          return false;
        }
      } else if (note.status === "deleted") {
        return false;
      }
      if (query.authorType && note.authorType !== query.authorType) {
        return false;
      }
      if (query.bookId && note.bookId !== query.bookId) {
        return false;
      }
      if (query.chapter && note.chapter !== query.chapter) {
        return false;
      }
      return matchesSearch(
        [
          note.verseId,
          note.content,
          note.authorDisplayName,
          note.externalUserId,
          note.hiddenReason
        ],
        query.query
      );
    });
    return pageAfterListCursor(notes, noteListKey, query);
  }

  async getAdminById(id: string): Promise<AdminBibleVerseNote | null> {
    return this.notes.get(id) ?? null;
  }

  async create(
    input: BibleVerseNoteCreateRecord
  ): Promise<ClientRequestResult<BibleVerseNote>> {
    const scope = JSON.stringify([
      input.author.type,
      input.author.type === "member"
        ? input.author.memberUserId
        : input.author.externalUserId
    ]);
    const earlier = this.clientRequests.earlier(
      scope,
      input.clientRequest.id,
      this.notes
    );
    if (earlier) {
      return {
        ...earlier,
        value: publicNoteFromAdmin(earlier.value, input.author)
      };
    }
    const now = new Date().toISOString();
    const note: AdminBibleVerseNote = {
      id: randomUUID(),
      verseId: input.verseId,
      bookId: input.bookId,
      chapter: input.chapter,
      verse: input.verse,
      content: input.content,
      authorType: input.author.type,
      authorDisplayName: displayNameForAuthor(input.author),
      isMine: true,
      memberUserId:
        input.author.type === "member" ? input.author.memberUserId : null,
      externalUserId:
        input.author.type === "external" ? input.author.externalUserId : null,
      externalDisplayName: input.externalDisplayName,
      status: "published",
      hiddenAt: null,
      hiddenByAdminUserId: null,
      hiddenReason: null,
      createdAt: now,
      updatedAt: now
    };
    this.notes.set(note.id, note);
    this.clientRequests.remember(scope, input.clientRequest, note.id);
    return {
      status: "created",
      value: publicNoteFromAdmin(note, input.author)
    };
  }

  async updateOwned(
    id: string,
    input: BibleVerseNoteUpdateRecord,
    author: BibleVerseNoteAuthor
  ): Promise<BibleVerseNote | "not_found" | "permission_denied"> {
    const existing = this.notes.get(id);
    if (!existing || existing.status !== "published") {
      return "not_found";
    }
    if (!isOwnedBy(existing, author)) {
      return "permission_denied";
    }
    const updated: AdminBibleVerseNote = {
      ...existing,
      content: input.content,
      ...(input.externalDisplayName
        ? {
            authorDisplayName: input.externalDisplayName,
            externalDisplayName: input.externalDisplayName
          }
        : {}),
      status: "published",
      updatedAt: new Date().toISOString()
    };
    this.notes.set(id, updated);
    return publicNoteFromAdmin(updated, author);
  }

  async deleteOwned(
    id: string,
    author: BibleVerseNoteAuthor
  ): Promise<"deleted" | "not_found" | "permission_denied"> {
    const existing = this.notes.get(id);
    if (!existing || existing.status === "deleted") {
      return "not_found";
    }
    if (!isOwnedBy(existing, author)) {
      return "permission_denied";
    }
    this.notes.set(id, {
      ...existing,
      status: "deleted",
      updatedAt: new Date().toISOString()
    });
    return "deleted";
  }

  async hide(
    id: string,
    input: { hiddenReason?: string; hiddenByAdminUserId: string | null },
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null> {
    const existing = this.notes.get(id);
    if (!existing || existing.status !== "published") {
      return null;
    }
    const updated: AdminBibleVerseNote = {
      ...existing,
      status: "hidden",
      hiddenAt: new Date().toISOString(),
      hiddenByAdminUserId: input.hiddenByAdminUserId,
      hiddenReason: input.hiddenReason ?? "",
      updatedAt: new Date().toISOString()
    };
    return this.moderated(updated, audit);
  }

  async restore(
    id: string,
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null> {
    const existing = this.notes.get(id);
    if (!existing || existing.status !== "hidden") {
      return null;
    }
    const updated: AdminBibleVerseNote = {
      ...existing,
      status: "published",
      hiddenAt: null,
      hiddenByAdminUserId: null,
      hiddenReason: null,
      updatedAt: new Date().toISOString()
    };
    return this.moderated(updated, audit);
  }

  // Like the Postgres transaction: a failed audit undoes the moderation.
  private moderated(
    note: AdminBibleVerseNote,
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        this.notes.set(note.id, note);
        await writer.record(audit(note));
        return note;
      },
      rememberEntries(this.notes, (_, id) => id === note.id)
    );
  }
}

function publicNoteFromAdmin(
  note: AdminBibleVerseNote,
  viewer?: BibleVerseNoteAuthor | null
): BibleVerseNote {
  return {
    id: note.id,
    verseId: note.verseId,
    bookId: note.bookId,
    chapter: note.chapter,
    verse: note.verse,
    content: note.content,
    authorType: note.authorType,
    authorDisplayName: note.authorDisplayName,
    isMine: viewer ? isOwnedBy(note, viewer) : false,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt
  };
}

function isOwnedBy(note: AdminBibleVerseNote, author: BibleVerseNoteAuthor) {
  if (author.type === "member") {
    return note.memberUserId === author.memberUserId;
  }
  return note.externalUserId === author.externalUserId;
}

function displayNameForAuthor(author: BibleVerseNoteAuthor) {
  const clean = author.displayName.trim();
  return clean.length > 0 ? clean : "访客";
}

function noteListKey(note: BibleVerseNote) {
  return { at: note.createdAt, id: note.id };
}
