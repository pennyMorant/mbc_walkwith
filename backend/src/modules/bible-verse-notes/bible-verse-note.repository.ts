import type {
  AdminBibleVerseNote,
  AdminBibleVerseNoteListQuery,
  BibleVerseNote,
  BibleVerseNoteCreateRequest,
  BibleVerseNoteListQuery,
  BibleVerseNoteUpdateRequest
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type BibleVerseNoteAuthor =
  | {
      type: "member";
      memberUserId: string;
      displayName: string;
    }
  | {
      type: "external";
      externalUserId: string;
      displayName: string;
    };

export type BibleVerseNoteCreateRecord = BibleVerseNoteCreateRequest & {
  author: BibleVerseNoteAuthor;
};

/**
 * hide and restore record the row audit builds from the moderated note in
 * the change's transaction. A note that is not in the status they change
 * from is left as it is, audits nothing and gives null.
 */
export interface BibleVerseNoteRepository {
  listPublished(
    query: BibleVerseNoteListQuery,
    viewer?: BibleVerseNoteAuthor | null
  ): Promise<ListPage<BibleVerseNote>>;
  listAdmin(
    query: AdminBibleVerseNoteListQuery
  ): Promise<ListPage<AdminBibleVerseNote>>;
  getAdminById(id: string): Promise<AdminBibleVerseNote | null>;
  create(input: BibleVerseNoteCreateRecord): Promise<BibleVerseNote>;
  updateOwned(
    id: string,
    input: BibleVerseNoteUpdateRequest,
    author: BibleVerseNoteAuthor
  ): Promise<BibleVerseNote | "not_found" | "permission_denied">;
  deleteOwned(
    id: string,
    author: BibleVerseNoteAuthor
  ): Promise<"deleted" | "not_found" | "permission_denied">;
  hide(
    id: string,
    input: { hiddenReason?: string; hiddenByAdminUserId: string | null },
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null>;
  restore(
    id: string,
    audit: AuditLogBuilder<AdminBibleVerseNote>
  ): Promise<AdminBibleVerseNote | null>;
}
