import type {
  AdminBibleVerseNote,
  AdminBibleVerseNoteListQuery,
  BibleVerseNote,
  BibleVerseNoteCreateRequest,
  BibleVerseNoteListQuery
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { KeyedCreate } from "../../shared/idempotency/keyed_create.js";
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

/**
 * A new note as it is stored: its text trimmed, the name a guest gave (null
 * for a member), and the submission's id with its hash.
 */
export type BibleVerseNoteCreateRecord = KeyedCreate<
  Omit<BibleVerseNoteCreateRequest, "clientRequestId" | "externalDisplayName"> & {
    externalDisplayName: string | null;
  }
> & { author: BibleVerseNoteAuthor };

/** An author's edit: the new text, and a guest's new name or null to keep it. */
export type BibleVerseNoteUpdateRecord = {
  content: string;
  externalDisplayName: string | null;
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
  // Returns the note the author's earlier submission with the same id made,
  // as it is now, with that submission's hash, and writes nothing.
  create(
    input: BibleVerseNoteCreateRecord
  ): Promise<ClientRequestResult<BibleVerseNote>>;
  updateOwned(
    id: string,
    input: BibleVerseNoteUpdateRecord,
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
