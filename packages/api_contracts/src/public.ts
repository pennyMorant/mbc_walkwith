import { supportedLocales } from "@mbc/shared-types";
import { z } from "zod";

import { publicEventRecapSchema } from "./event_recap.js";
import { sortValueSchema } from "./sort.js";

// The four content locales are defined once, in @mbc/shared-types; Web
// clients that depend only on the contracts import them from here.
export { supportedLocaleFromTag, supportedLocales, type SupportedLocale } from "@mbc/shared-types";

export const supportedLocaleSchema = z.enum(supportedLocales);

export const publicLandingQuerySchema = z.object({
  locale: supportedLocaleSchema.default("zh-Hans")
});

/** A link built from the church profile: its map, phone or email. */
export const publicLandingActionSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string().nullable(),
  href: z.string(),
  iconName: z.string(),
  kind: z.enum(["map", "phone", "email"]),
  target: z.enum(["same_tab", "new_tab"])
});

// The website has its own words. The landing settings (`publicLanding.*`) hold
// only what staff keep up to date for it; an object stored with more than that
// loses the rest when it is read.
export const publicLandingHeroSettingSchema = z.object({
  imageMediaId: z.string().uuid().nullable().default(null)
});

export const publicLandingHeroSchema = publicLandingHeroSettingSchema.extend({
  imageUrl: z.string()
});

export const publicLandingFactSchema = z.object({
  id: z.string(),
  label: z.string(),
  iconName: z.string(),
  sort: sortValueSchema
});

export const publicLandingServiceSettingSchema = z.object({
  imageMediaId: z.string().uuid().nullable().default(null),
  /** The service times, in the setting's language. */
  facts: z.array(publicLandingFactSchema)
});

/** `actions` is the map link, from the church profile settings. */
export const publicLandingServiceSectionSchema =
  publicLandingServiceSettingSchema.extend({
    imageUrl: z.string(),
    actions: z.array(publicLandingActionSchema)
  });

/** From the church profile settings; `links` are the phone and the email. */
export const publicLandingContactSectionSchema = z.object({
  address: z.string(),
  links: z.array(publicLandingActionSchema)
});

export const publicLandingScheduleItemSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  dayLabel: z.string().trim().min(1),
  timeLabel: z.string().trim().min(1),
  location: z.string(),
  detail: z.string().default(""),
  iconName: z.string().default("mdi-calendar-heart"),
  sort: sortValueSchema
});

export const publicLandingScheduleSectionSchema = z.object({
  items: z.array(publicLandingScheduleItemSchema)
});

export const publicLandingPersonSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  role: z.string().trim().min(1),
  summary: z.string(),
  imageUrl: z.string().default(""),
  imageMediaId: z.string().uuid().nullable().default(null),
  sort: sortValueSchema
});

export const publicLandingPersonSettingSchema = publicLandingPersonSchema.omit({
  imageUrl: true
}).strict();

export const publicLandingPeopleSectionSchema = z.object({
  items: z.array(publicLandingPersonSchema)
});

export const publicLandingPeopleSettingSchema =
  publicLandingPeopleSectionSchema.extend({
    items: z.array(publicLandingPersonSettingSchema)
  });

/** How many of the upcoming events the first page shows. */
export const publicLandingEventsSettingSchema = z.object({
  maxItems: z.number().int().min(1).max(12).default(6)
});

export const publicLandingEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  startsAt: z.string().datetime().nullable(),
  endsAt: z.string().datetime().nullable(),
  location: z.string(),
  imageUrl: z.string().nullable(),
  ctaLabel: z.string().nullable(),
  ctaUrl: z.string().nullable(),
  sort: sortValueSchema
});

/** The upcoming public events, soonest first (`/events`). */
export const publicEventListResponseSchema = z.object({
  items: z.array(publicLandingEventSchema)
});

/**
 * One public event (`/events/:eventId`). `body` is Markdown. Members register
 * in the App; the website only says so and until when.
 */
export const publicEventSchema = publicLandingEventSchema.extend({
  body: z.string(),
  /** What the church shows of it afterwards; null until published. */
  recap: publicEventRecapSchema.nullable(),
  registrationEnabled: z.boolean(),
  registrationDeadline: z.string().datetime().nullable()
});

export const publicLandingEventsSectionSchema = publicEventListResponseSchema;

export const publicLandingGalleryItemSchema = z.object({
  id: z.string().trim().min(1),
  mediaId: z.string().uuid().nullable().default(null),
  imageUrl: z.string().default(""),
  altText: z.string().default(""),
  title: z.string().default(""),
  body: z.string().default(""),
  sort: sortValueSchema
});

export const publicLandingGalleryItemSettingSchema =
  publicLandingGalleryItemSchema.omit({ imageUrl: true }).strict();

export const publicLandingGallerySectionSchema = z.object({
  items: z.array(publicLandingGalleryItemSchema)
});

export const publicLandingGallerySettingSchema =
  publicLandingGallerySectionSchema.extend({
    items: z.array(publicLandingGalleryItemSettingSchema)
  });

export const publicLandingContentSchema = z.object({
  locale: supportedLocaleSchema,
  timeZone: z.string().min(1),
  hero: publicLandingHeroSchema,
  service: publicLandingServiceSectionSchema,
  schedule: publicLandingScheduleSectionSchema,
  people: publicLandingPeopleSectionSchema,
  events: publicLandingEventsSectionSchema,
  gallery: publicLandingGallerySectionSchema,
  contact: publicLandingContactSectionSchema,
  updatedAt: z.string()
});

/** The Android test version, until the App is on Google Play. */
export const publicAndroidTestAppSchema = z.object({
  version: z.string(),
  sizeBytes: z.number().int().positive(),
  url: z.string().url()
});

/** The version the admin offers on the site; null while there is none. */
export const adminAndroidTestAppResponseSchema = z.object({
  release: publicAndroidTestAppSchema.nullable()
});

/** Where to get the App (`/app`); each is null while there is none. */
export const publicAppDownloadsSchema = z.object({
  appStoreUrl: z.string().nullable(),
  googlePlayUrl: z.string().nullable(),
  androidTest: publicAndroidTestAppSchema.nullable()
});

/** The church's social accounts, shown in the footer when set. */
export const publicSocialAccountsSchema = z.object({
  youtubeUrl: z.string().nullable(),
  facebookUrl: z.string().nullable(),
  instagramUrl: z.string().nullable(),
  /** An account name to search for; WeChat has no web page for it. */
  wechatId: z.string().nullable()
});

/** What the website shows besides its own words, and whether it takes gifts (`/give`). */
export const publicLandingResponseSchema = publicLandingContentSchema.extend({
  givingOpen: z.boolean(),
  appDownloads: publicAppDownloadsSchema,
  social: publicSocialAccountsSchema
});

export type PublicAppDownloads = z.infer<typeof publicAppDownloadsSchema>;
export type PublicAndroidTestApp = z.infer<typeof publicAndroidTestAppSchema>;
export type AdminAndroidTestAppResponse = z.infer<
  typeof adminAndroidTestAppResponseSchema
>;
export type PublicSocialAccounts = z.infer<typeof publicSocialAccountsSchema>;
export type PublicEvent = z.infer<typeof publicEventSchema>;
export type PublicEventListResponse = z.infer<
  typeof publicEventListResponseSchema
>;
export type PublicLandingQuery = z.infer<typeof publicLandingQuerySchema>;
export type PublicLandingAction = z.infer<typeof publicLandingActionSchema>;
export type PublicLandingHero = z.infer<typeof publicLandingHeroSchema>;
export type PublicLandingHeroSetting = z.infer<
  typeof publicLandingHeroSettingSchema
>;
export type PublicLandingFact = z.infer<typeof publicLandingFactSchema>;
export type PublicLandingServiceSection = z.infer<
  typeof publicLandingServiceSectionSchema
>;
export type PublicLandingServiceSetting = z.infer<
  typeof publicLandingServiceSettingSchema
>;
export type PublicLandingContactSection = z.infer<
  typeof publicLandingContactSectionSchema
>;
export type PublicLandingScheduleItem = z.infer<
  typeof publicLandingScheduleItemSchema
>;
export type PublicLandingScheduleSection = z.infer<
  typeof publicLandingScheduleSectionSchema
>;
export type PublicLandingPerson = z.infer<typeof publicLandingPersonSchema>;
export type PublicLandingPeopleSection = z.infer<
  typeof publicLandingPeopleSectionSchema
>;
export type PublicLandingPeopleSetting = z.infer<
  typeof publicLandingPeopleSettingSchema
>;
export type PublicLandingEventsSetting = z.infer<
  typeof publicLandingEventsSettingSchema
>;
export type PublicLandingEvent = z.infer<typeof publicLandingEventSchema>;
export type PublicLandingEventsSection = z.infer<
  typeof publicLandingEventsSectionSchema
>;
export type PublicLandingGalleryItem = z.infer<
  typeof publicLandingGalleryItemSchema
>;
export type PublicLandingGallerySection = z.infer<
  typeof publicLandingGallerySectionSchema
>;
export type PublicLandingGallerySetting = z.infer<
  typeof publicLandingGallerySettingSchema
>;
export type PublicLandingContent = z.infer<typeof publicLandingContentSchema>;
export type PublicLandingResponse = z.infer<typeof publicLandingResponseSchema>;
