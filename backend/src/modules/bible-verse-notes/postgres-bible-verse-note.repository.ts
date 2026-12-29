import type {
  AdminBibleVerseNote,
  AdminBibleVerseNoteListQuery,
  BibleVerseNote,
  BibleVerseNoteListQuery
} from "@mbc/api-contracts";
import { and, desc, eq, ne, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { bibleVerseNotes } from "../../shared/db/schema/bible_verse_notes.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  BibleVerseNoteAuthor,
  BibleVerseNoteCreateRecord,
  BibleVerseNoteRepository,
  BibleVerseNoteUpdateRecord
} from "./bible-verse-note.repository.js";

export class PostgresBibleVerseNoteRepository
  implements BibleVerseNoteRepository
{
  constructor(private readonly db: AppDb) {}

  async listPublished(
    query: BibleVerseNoteListQuery,
    viewer?: BibleVerseNoteAuthor | null
  ): Promise<ListPage<BibleVerseNote>> {
    const rows = await this.db
      .select()
      .from(bibleVerseNotes)
      .where(
        and(
          eq(bibleVerseNotes.status, "published"),
          eq(bibleVerseNotes.verseId, query.verseId),
          afterNoteCursor(query.cursor)
        )
      )
      .orderBy(desc(bibleVerseNotes.createdAt), desc(bibleVerseNotes.id))
      .limit(query.limit + 1);
    return listPageFromRows(rows, query.limit, noteListKey, (row) =>
      publicNoteFromRow(row, viewer)
    );
  }

  async listAdmin(
    query: AdminBibleVerseNoteListQuery
  ): Promise<ListPage<AdminBibleVerseNote>> {
    const filters = [
      query.status
        ? eq(bibleVerseNotes.status, query.status)
        : ne(bibleVerseNotes.status, "deleted"),
      query.authorType
        ? eq(bibleVerseNotes.authorType, query.authorType)
        : undefined,
      query.bookId ? eq(bibleVerseNotes.bookId, query.bookId) : undefined,
      query.chapter ? eq(bibleVerseNotes.chapter, query.chapter) : undefined,
      query.query
        ? or(
            containsText(bibleVerseNotes.verseId, query.query),
            containsText(bibleVerseNotes.content, query.query),
            containsText(bibleVerseNotes.authorDisplayName, query.query),
            containsText(bibleVerseNotes.externalUserId, query.query),
            containsText(bibleVerseNotes.hiddenReason, query.query)
          )
        : undefined,
      afterNoteCursor(query.cursor)
    ].filter((filter) => filter !== undefined);

    const rows = await this.db
      .select()
      .from(bibleVerseNotes)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(bibleVerseNotes.createdAt), desc(bibleVerseNotes.id))
      .limit(query.limit + 1);
    return listPageFromRows(rows, query.limit, noteListKey, adminNoteFromRow);
  }

  async getAdminById(id: string): Promise<AdminBibleVerseNote | null> {
    const [row] = await this.db
      .select()
      .from(bibleVerseNotes)
      .where(eq(bibleVerseNotes.id, id))
      .limit(1);
    return row ? adminNoteFromRow(row) : null;
  }

  async create(
    input: BibleVerseNoteCreateRecord
  ): Promise<ClientRequestResult<BibleVerseNote>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's note once it commits.
      await lockClientRequest(
        transaction,
        "bible_verse_note",
        input.clientRequest.id
      );
      const [earlier] = await transaction
        .select()
        .from(bibleVerseNotes)
        .where(
          and(
            eq(bibleVerseNotes.clientRequestId, input.clientRequest.id),
            writtenBy(input.author)
          )
        )
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: publicNoteFromRow(earlier, input.author),
          requestHash: earlier.clientRequestHash
        };
      }
      const now = new Date();
      const [row] = await transaction
        .insert(bibleVerseNotes)
        .values({
          verseId: input.verseId,
          bookId: input.bookId,
          chapter: input.chapter,
          verse: input.verse,
          content: input.content,
          authorType: input.author.type,
          authorDisplayName: displayNameForAuthor(input.author),
          memberUserId:
            input.author.type === "member" ? input.author.memberUserId : null,
          externalUserId:
            input.author.type === "external"
              ? input.author.externalUserId
              : null,
          externalDisplayName: input.externalDisplayName,
          status: "published",
          clientRequestId: input.clientRequest.id,
          clientRequestHash: input.clientRequest.requestHash,
          createdAt: now,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create Bible verse note.");
      }
      return {
        status: "created" as const,
        value: publicNoteFromRow(row, input.author)
      };
    });
  }

  async updateOwned(
    id: string,
    input: BibleVerseNoteUpdateRecord,
    author: BibleVerseNoteAuthor
  ): Promise<BibleVerseNote | "not_found" | "permission_denied"> {
    const [row] = await this.db
      .update(bibleVerseNotes)
      .set({
        content: input.content,
        ...(input.externalDisplayName
          ? {
              authorDisplayName: input.externalDisplayName,
              externalDisplayName: input.externalDisplayName
            }
          : {}),
        updatedAt: new Date()
      })
      .where(
        and(
          eq(bibleVerseNotes.id, id),
          eq(bibleVerseNotes.status, "published"),
          writtenBy(author)
        )
      )
      .returning();
    if (row) {
      return publicNoteFromRow(row, author);
    }

    const existing = await this.getAdminById(id);
    if (!existing || existing.status !== "published") {
      return "not_found";
    }
    return isOwnedBy(existing, author) ? "not_found" : "permission_denied";
  }

  async deleteOwned(
    id: string,
    author: BibleVerseNoteAuthor
  ): Promise<"deleted" | "not_found" | "permission_denied"> {
    const existing = await this.getAdminById(id);
    if (!existing || existing.status === "deleted") {
      return "not_found";
    }
    if (!isOwnedBy(existing, author)) {
      return "permission_denied";
    }
    await this.db
      .update(bibleVerseNotes)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(eq(bibleVerseNotes.id, id));
    return "deleted";
  }

  async hide(
    id: string,
    input: { hiddenReason?: string; hiddenByAdminUserId: string | null },
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null> {
    return this.moderate(
      id,
      "published",
      {
        status: "hidden",
        hiddenAt: new Date(),
        hiddenByAdminUserId: input.hiddenByAdminUserId,
        hiddenReason: input.hiddenReason ?? ""
      },
      audit
    );
  }

  async restore(
    id: string,
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null> {
    return this.moderate(
      id,
      "hidden",
      {
        status: "published",
        hiddenAt: null,
        hiddenByAdminUserId: null,
        hiddenReason: null
      },
      audit
    );
  }

  private moderate(
    id: string,
    from: AdminBibleVerseNote["status"],
    values: Partial<typeof bibleVerseNotes.$inferInsert>,
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .update(bibleVerseNotes)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(bibleVerseNotes.id, id), eq(bibleVerseNotes.status, from)))
        .returning();
      if (!row) {
        return null;
      }
      const note = adminNoteFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(note));
      return note;
    });
  }
}

function writtenBy(author: BibleVerseNoteAuthor) {
  return author.type === "member"
    ? eq(bibleVerseNotes.memberUserId, author.memberUserId)
    : eq(bibleVerseNotes.externalUserId, author.externalUserId);
}

type BibleVerseNoteRow = typeof bibleVerseNotes.$inferSelect;

function noteListKey(row: BibleVerseNoteRow) {
  return { at: row.createdAt, id: row.id };
}

function afterNoteCursor(cursor: string | undefined) {
  return afterListCursor(
    bibleVerseNotes.createdAt,
    bibleVerseNotes.id,
    cursor ? decodeListCursor(cursor) : null
  );
}

function publicNoteFromRow(
  row: BibleVerseNoteRow,
  viewer?: BibleVerseNoteAuthor | null
): BibleVerseNote {
  return {
    id: row.id,
    verseId: row.verseId,
    bookId: row.bookId,
    chapter: row.chapter,
    verse: row.verse,
    content: row.content,
    authorType: row.authorType,
    authorDisplayName: authorDisplayNameFromRow(row),
    isMine: viewer ? isOwnedBy(adminNoteFromRow(row), viewer) : false,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function adminNoteFromRow(row: BibleVerseNoteRow): AdminBibleVerseNote {
  return {
    ...publicNoteFromRow(row, null),
    isMine: false,
    status: row.status,
    memberUserId: row.memberUserId,
    externalUserId: row.externalUserId,
    externalDisplayName: row.externalDisplayName,
    hiddenAt: row.hiddenAt?.toISOString() ?? null,
    hiddenByAdminUserId: row.hiddenByAdminUserId,
    hiddenReason: row.hiddenReason
  };
}

function isOwnedBy(note: AdminBibleVerseNote, author: BibleVerseNoteAuthor) {
  if (author.type === "member") {
    return note.memberUserId === author.memberUserId;
  }
  return note.externalUserId === author.externalUserId;
}

function authorDisplayNameFromRow(row: BibleVerseNoteRow) {
  const name = row.authorDisplayName?.trim();
  return name && name.length > 0 ? name : "访客";
}

function displayNameForAuthor(author: BibleVerseNoteAuthor) {
  const clean = author.displayName.trim();
  return clean.length > 0 ? clean : "访客";
}
