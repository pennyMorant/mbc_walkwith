import { z } from "zod";

import { uuidListCursorSchema } from "./list_cursor.js";

export const bibleVerseNoteAuthorTypeSchema = z.enum(["member", "external"]);
export const bibleVerseNoteStatusSchema = z.enum([
  "published",
  "hidden",
  "deleted"
]);

export const bibleVerseNoteSchema = z.object({
  id: z.string(),
  verseId: z.string(),
  bookId: z.string(),
  chapter: z.number().int().positive(),
  verse: z.number().int().positive(),
  content: z.string(),
  authorType: bibleVerseNoteAuthorTypeSchema,
  authorDisplayName: z.string(),
  isMine: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const adminBibleVerseNoteSchema = bibleVerseNoteSchema.extend({
  status: bibleVerseNoteStatusSchema,
  memberUserId: z.string().nullable(),
  externalUserId: z.string().nullable(),
  externalDisplayName: z.string().nullable(),
  hiddenAt: z.string().nullable(),
  hiddenByAdminUserId: z.string().nullable(),
  hiddenReason: z.string().nullable()
});

export const bibleVerseNoteListQuerySchema = z.object({
  verseId: z.string().trim().min(3).max(40),
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).default(50)
});

export const adminBibleVerseNoteListQuerySchema = z.object({
  query: z.string().trim().max(200).optional(),
  bookId: z.string().trim().min(2).max(20).optional(),
  /** A chapter of `bookId`. */
  chapter: z.coerce.number().int().positive().max(200).optional(),
  status: bibleVerseNoteStatusSchema.optional(),
  authorType: bibleVerseNoteAuthorTypeSchema.optional(),
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).default(100)
});

/**
 * A new note from a member or a guest. `clientRequestId` names this
 * submission: the client keeps it while retrying the submission and makes a
 * new one for the next. The same id again from the same author returns the
 * note it created; the same id with another note is refused
 * (`idempotency_conflict`).
 */
export const bibleVerseNoteCreateRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  verseId: z.string().trim().min(3).max(40),
  bookId: z.string().trim().min(2).max(20),
  chapter: z.number().int().positive().max(200),
  verse: z.number().int().positive().max(200),
  content: z.string().trim().min(1).max(2000),
  externalDisplayName: z.string().trim().max(80).optional()
});

/**
 * An author's edit of their published note. `externalDisplayName` is a
 * guest's new name; without it, or blank, the note keeps its name. A
 * member's is ignored: the backend holds it.
 */
export const bibleVerseNoteUpdateRequestSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  externalDisplayName: z.string().trim().max(80).optional()
});

export const adminBibleVerseNoteHideRequestSchema = z.object({
  hiddenReason: z.string().trim().max(500).optional()
});

export const bibleVerseNoteListResponseSchema = z.object({
  items: z.array(bibleVerseNoteSchema),
  nextCursor: z.string().nullable()
});

export const adminBibleVerseNoteListResponseSchema = z.object({
  items: z.array(adminBibleVerseNoteSchema),
  nextCursor: z.string().nullable()
});

export type BibleVerseNoteAuthorType = z.infer<
  typeof bibleVerseNoteAuthorTypeSchema
>;
export type BibleVerseNoteStatus = z.infer<typeof bibleVerseNoteStatusSchema>;
export type BibleVerseNote = z.infer<typeof bibleVerseNoteSchema>;
export type AdminBibleVerseNote = z.infer<typeof adminBibleVerseNoteSchema>;
export type BibleVerseNoteListQuery = z.infer<
  typeof bibleVerseNoteListQuerySchema
>;
export type BibleVerseNoteListResponse = z.infer<
  typeof bibleVerseNoteListResponseSchema
>;
export type AdminBibleVerseNoteListResponse = z.infer<
  typeof adminBibleVerseNoteListResponseSchema
>;
export type AdminBibleVerseNoteListQuery = z.infer<
  typeof adminBibleVerseNoteListQuerySchema
>;
export type BibleVerseNoteCreateRequest = z.infer<
  typeof bibleVerseNoteCreateRequestSchema
>;
export type BibleVerseNoteUpdateRequest = z.infer<
  typeof bibleVerseNoteUpdateRequestSchema
>;
export type AdminBibleVerseNoteHideRequest = z.infer<
  typeof adminBibleVerseNoteHideRequestSchema
>;
