import type { AppLocale } from "./i18n";

/**
 * Names for the codes the Bible knowledge and Bible notes APIs return
 * (entity types, statuses, translations, note authors and statuses) and the
 * Bible notes column words that had no Chinese. Merged into the admin
 * messages by `i18n.ts`; kept apart so tests can check every locale.
 */
export const bibleContentMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "bibleKnowledgeLabel.type.person": "Person",
    "bibleKnowledgeLabel.type.place": "Place",
    "bibleKnowledgeLabel.status.draft": "Draft",
    "bibleKnowledgeLabel.status.processing": "Processing",
    "bibleKnowledgeLabel.status.needs_review": "Needs review",
    "bibleKnowledgeLabel.status.published": "Published",
    "bibleKnowledgeLabel.status.archived": "Archived",
    "bibleKnowledgeLabel.status.failed": "Failed",
    "bibleKnowledgeLabel.translation.web": "English (WEB)",
    "bibleKnowledgeLabel.translation.cuvs": "Chinese (CUV, Simplified)",
    "bibleKnowledgeLabel.translation.cuvt": "Chinese (CUV, Traditional)",
    "bibleNoteLabel.authorType.member": "Member",
    "bibleNoteLabel.authorType.external": "Guest (not signed in)",
    "bibleNoteLabel.status.published": "Published",
    "bibleNoteLabel.status.hidden": "Hidden",
    "bibleNoteLabel.status.deleted": "Deleted by author",
    "bibleNotes.column.verse": "Verse",
    "bibleNotes.column.author": "Author",
    "bibleNotes.column.content": "Note",
    "bibleNotes.restore": "Restore"
  },
  es: {
    "bibleKnowledgeLabel.type.person": "Persona",
    "bibleKnowledgeLabel.type.place": "Lugar",
    "bibleKnowledgeLabel.status.draft": "Borrador",
    "bibleKnowledgeLabel.status.processing": "En proceso",
    "bibleKnowledgeLabel.status.needs_review": "Por revisar",
    "bibleKnowledgeLabel.status.published": "Publicado",
    "bibleKnowledgeLabel.status.archived": "Archivado",
    "bibleKnowledgeLabel.status.failed": "Con error",
    "bibleKnowledgeLabel.translation.web": "Inglés (WEB)",
    "bibleKnowledgeLabel.translation.cuvs": "Chino (CUV, simplificado)",
    "bibleKnowledgeLabel.translation.cuvt": "Chino (CUV, tradicional)",
    "bibleNoteLabel.authorType.member": "Miembro",
    "bibleNoteLabel.authorType.external": "Invitado (sin sesión)",
    "bibleNoteLabel.status.published": "Publicada",
    "bibleNoteLabel.status.hidden": "Oculta",
    "bibleNoteLabel.status.deleted": "Borrada por su autor",
    "bibleNotes.column.verse": "Versículo",
    "bibleNotes.column.author": "Autor",
    "bibleNotes.column.content": "Nota",
    "bibleNotes.restore": "Restaurar"
  },
  "zh-Hans": {
    "bibleKnowledgeLabel.type.person": "人物",
    "bibleKnowledgeLabel.type.place": "地点",
    "bibleKnowledgeLabel.status.draft": "草稿",
    "bibleKnowledgeLabel.status.processing": "处理中",
    "bibleKnowledgeLabel.status.needs_review": "待审核",
    "bibleKnowledgeLabel.status.published": "已发布",
    "bibleKnowledgeLabel.status.archived": "已归档",
    "bibleKnowledgeLabel.status.failed": "处理失败",
    "bibleKnowledgeLabel.translation.web": "英文（WEB）",
    "bibleKnowledgeLabel.translation.cuvs": "和合本（简体）",
    "bibleKnowledgeLabel.translation.cuvt": "和合本（繁体）",
    "bibleNoteLabel.authorType.member": "会友",
    "bibleNoteLabel.authorType.external": "访客（未登录）",
    "bibleNoteLabel.status.published": "已发布",
    "bibleNoteLabel.status.hidden": "已隐藏",
    "bibleNoteLabel.status.deleted": "作者已删除",
    "bibleNotes.column.verse": "经文",
    "bibleNotes.column.author": "作者",
    "bibleNotes.column.content": "心得",
    "bibleNotes.restore": "恢复"
  },
  "zh-Hant": {
    "bibleKnowledgeLabel.type.person": "人物",
    "bibleKnowledgeLabel.type.place": "地點",
    "bibleKnowledgeLabel.status.draft": "草稿",
    "bibleKnowledgeLabel.status.processing": "處理中",
    "bibleKnowledgeLabel.status.needs_review": "待審核",
    "bibleKnowledgeLabel.status.published": "已發布",
    "bibleKnowledgeLabel.status.archived": "已歸檔",
    "bibleKnowledgeLabel.status.failed": "處理失敗",
    "bibleKnowledgeLabel.translation.web": "英文（WEB）",
    "bibleKnowledgeLabel.translation.cuvs": "和合本（簡體）",
    "bibleKnowledgeLabel.translation.cuvt": "和合本（繁體）",
    "bibleNoteLabel.authorType.member": "會友",
    "bibleNoteLabel.authorType.external": "訪客（未登入）",
    "bibleNoteLabel.status.published": "已發布",
    "bibleNoteLabel.status.hidden": "已隱藏",
    "bibleNoteLabel.status.deleted": "作者已刪除",
    "bibleNotes.column.verse": "經文",
    "bibleNotes.column.author": "作者",
    "bibleNotes.column.content": "心得",
    "bibleNotes.restore": "恢復"
  }
};
