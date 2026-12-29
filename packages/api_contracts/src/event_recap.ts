import { z } from "zod";

import { contentLocaleSchema } from "./content_localization.js";
import { uuidListCursorSchema } from "./list_cursor.js";
import { youtubeVideoId } from "./youtube.js";

export const maxEventRecapPhotos = 60;

export const eventRecapStatusSchema = z.enum(["draft", "published"]);

/** 0 for an event without a recap yet. */
export const eventRecapRevisionSchema = z
  .number()
  .int()
  .nonnegative()
  .max(2_147_483_647);

export const eventRecapPhotoInputSchema = z.object({
  mediaId: z.string().uuid(),
  caption: z.string().trim().max(200).default("")
});

/**
 * What a church shows of an event afterwards: a text, photos in order, a
 * YouTube video and a link to the whole album. All of it replaces what was
 * saved before. `expectedRevision` is the revision the editor loaded.
 */
export const eventRecapSaveRequestSchema = z
  .object({
    expectedRevision: eventRecapRevisionSchema,
    sourceLocale: contentLocaleSchema.default("zh-Hans"),
    /** Markdown. A draft may still be without it. */
    body: z.string().trim().max(20_000).default(""),
    videoUrl: z
      .string()
      .trim()
      .max(500)
      .refine((link) => youtubeVideoId(link) !== null, {
        message: "The link opens no YouTube video."
      })
      .nullable()
      .default(null),
    albumUrl: z
      .string()
      .trim()
      .url()
      .max(1000)
      .refine((link) => link.startsWith("https://"), {
        message: "The album link must start with https://."
      })
      .nullable()
      .default(null),
    photos: z.array(eventRecapPhotoInputSchema).max(maxEventRecapPhotos).default([]),
    /** One of the photos; null leaves the first one as the cover. */
    coverMediaId: z.string().uuid().nullable().default(null),
    /**
     * That the people in the photos agreed. Needed to add photos to a recap
     * the website already shows.
     */
    photoConsentConfirmed: z.boolean().default(false)
  })
  .refine(
    ({ photos }) =>
      new Set(photos.map((photo) => photo.mediaId)).size === photos.length,
    { message: "A photo is in the recap once.", path: ["photos"] }
  )
  .refine(
    ({ coverMediaId, photos }) =>
      coverMediaId === null ||
      photos.some((photo) => photo.mediaId === coverMediaId),
    { message: "The cover is one of the photos.", path: ["coverMediaId"] }
  );

export const eventRecapPublishRequestSchema = z.object({
  expectedRevision: eventRecapRevisionSchema,
  photoConsentConfirmed: z.boolean().default(false)
});

export const eventRecapUnpublishRequestSchema = z.object({
  expectedRevision: eventRecapRevisionSchema
});

export const eventRecapPhotoSchema = z.object({
  mediaId: z.string().uuid(),
  caption: z.string(),
  /** Null while the media library restricts the photo: nobody sees it. */
  url: z.string().nullable(),
  previewUrl: z.string().nullable()
});

/** A recap as its editor reads it. */
export const eventRecapSchema = z.object({
  id: z.string().uuid(),
  lifePostId: z.string(),
  revision: eventRecapRevisionSchema,
  /** The version of the text, which a translation is made of. */
  textVersion: z.number().int().nonnegative(),
  sourceLocale: contentLocaleSchema,
  body: z.string(),
  videoUrl: z.string().nullable(),
  albumUrl: z.string().nullable(),
  coverMediaId: z.string().uuid().nullable(),
  photos: z.array(eventRecapPhotoSchema),
  status: eventRecapStatusSchema,
  publishedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime()
});

export const eventRecapResponseSchema = z.object({
  recap: eventRecapSchema.nullable()
});

export const publicEventRecapPhotoSchema = z.object({
  id: z.string(),
  url: z.string(),
  /** The small copy, or the photo itself when it has none. */
  previewUrl: z.string(),
  caption: z.string()
});

/** A published recap on the event's page. `body` is Markdown. */
export const publicEventRecapSchema = z.object({
  body: z.string(),
  summary: z.string(),
  coverUrl: z.string().nullable(),
  photos: z.array(publicEventRecapPhotoSchema),
  youtubeVideoId: z.string().nullable(),
  albumUrl: z.string().nullable()
});

/** A past event with a recap, in a list. */
export const publicEventRecapCardSchema = z.object({
  /** The event's id: its page shows the recap. */
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  /** When the event was, or when the recap was published. */
  happenedAt: z.string().datetime(),
  location: z.string(),
  imageUrl: z.string().nullable(),
  photoCount: z.number().int().nonnegative()
});

export const publicEventRecapListQuerySchema = z.object({
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12)
});

/** Latest first (`/v1/public/event-recaps`). */
export const publicEventRecapListResponseSchema = z.object({
  items: z.array(publicEventRecapCardSchema),
  nextCursor: z.string().nullable()
});

export type EventRecap = z.infer<typeof eventRecapSchema>;
export type EventRecapPhoto = z.infer<typeof eventRecapPhotoSchema>;
export type EventRecapStatus = z.infer<typeof eventRecapStatusSchema>;
export type EventRecapSaveRequest = z.infer<typeof eventRecapSaveRequestSchema>;
export type EventRecapPublishRequest = z.infer<
  typeof eventRecapPublishRequestSchema
>;
export type EventRecapResponse = z.infer<typeof eventRecapResponseSchema>;
export type PublicEventRecap = z.infer<typeof publicEventRecapSchema>;
export type PublicEventRecapPhoto = z.infer<typeof publicEventRecapPhotoSchema>;
export type PublicEventRecapCard = z.infer<typeof publicEventRecapCardSchema>;
export type PublicEventRecapListQuery = z.infer<
  typeof publicEventRecapListQuerySchema
>;
export type PublicEventRecapListResponse = z.infer<
  typeof publicEventRecapListResponseSchema
>;
