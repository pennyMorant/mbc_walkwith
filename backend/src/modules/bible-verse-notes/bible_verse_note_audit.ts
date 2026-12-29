import type { AdminBibleVerseNote } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

// Verse note audit rows name the note, its verse and its author's kind,
// never the note's text, the hiding reason or who the author is.

/** An admin's hide or restore; written in its transaction. */
export function bibleVerseNoteModerationAudit(
  actorAdminUserId: string | null,
  action: "bible_verse_note.hide" | "bible_verse_note.restore",
  note: AdminBibleVerseNote
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action,
    resourceType: "bible_verse_note",
    resourceId: note.id,
    afterJson: {
      id: note.id,
      verseId: note.verseId,
      status: note.status,
      authorType: note.authorType
    }
  };
}
