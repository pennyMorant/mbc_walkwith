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

export const publicLandingActionKindSchema = z.enum([
  "anchor",
  "external_link",
  "map",
  "phone",
  "email"
]);

export const publicLandingActionTargetSchema = z.enum(["same_tab", "new_tab"]);

export const publicLandingActionSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string().nullable().default(null),
  href: z.string(),
  iconName: z.string(),
  kind: publicLandingActionKindSchema,
  target: publicLandingActionTargetSchema.default("same_tab"),
  sort: sortValueSchema
});

// Landing settings hold copy and page links only. Map, phone and email
// actions are derived from the church profile settings (`church.mapUrl`,
// `church.contactPhone`, `church.contactEmail`), so an action stored in a
// landing setting links to a page section or to a web page.
export const publicLandingSettingActionKindSchema = z.enum([
  "anchor",
  "external_link"
]);

const pageSectionHrefPattern = /^#[A-Za-z][\w-]*$/;
const webHrefPattern = /^https?:\/\/[^\s]+$/i;

export const publicLandingActionSettingSchema = publicLandingActionSchema
  .extend({ kind: publicLandingSettingActionKindSchema })
  .superRefine((action, context) => {
    const valid =
      action.kind === "anchor"
        ? pageSectionHrefPattern.test(action.href)
        : webHrefPattern.test(action.href);
    if (!valid) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["href"],
        message:
          action.kind === "anchor"
            ? "A page section link looks like #service."
            : "A web link starts with http:// or https://."
      });
    }
  });

export const publicLandingActionListSettingSchema = z.array(
  publicLandingActionSettingSchema
);

export const publicLandingIdentitySchema = z.object({
  name: z.string(),
  englishName: z.string(),
  brandMark: z.string(),
  logoUrl: z.string(),
  mission: z.string(),
  welcome: z.string()
});

export const publicLandingHeroSchema = z.object({
  kicker: z.string(),
  title: z.string(),
  mission: z.string(),
  body: z.string(),
  imageUrl: z.string(),
  imageMediaId: z.string().uuid().nullable().default(null),
  primaryActions: z.array(publicLandingActionSchema)
});

export const publicLandingHeroSettingSchema = publicLandingHeroSchema
  .omit({ imageUrl: true })
  .extend({ primaryActions: publicLandingActionListSettingSchema })
  .strict();

export const publicLandingPillarSchema = z.object({
  title: z.string(),
  body: z.string(),
  iconName: z.string(),
  sort: sortValueSchema
});

export const publicLandingMissionSectionSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  pillars: z.array(publicLandingPillarSchema)
});

export const publicLandingFactSchema = z.object({
  id: z.string(),
  label: z.string(),
  iconName: z.string(),
  sort: sortValueSchema
});

// In the response, `facts` are the stored facts (the localized service
// time) followed by the church address, and `actions` is the map link; both
// derived from the church profile settings.
export const publicLandingServiceSectionSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  imageUrl: z.string(),
  imageMediaId: z.string().uuid().nullable().default(null),
  facts: z.array(publicLandingFactSchema),
  actions: z.array(publicLandingActionSchema)
});

export const publicLandingServiceSettingSchema = publicLandingServiceSectionSchema
  .omit({ imageUrl: true, actions: true })
  .strict();

export const publicLandingEntranceSectionSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  actions: z.array(publicLandingActionSchema)
});

export const publicLandingEntranceSettingSchema =
  publicLandingEntranceSectionSchema.extend({
    actions: publicLandingActionListSettingSchema
  });

export const publicLandingAppSectionSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  previewTitle: z.string(),
  previewItems: z.array(z.string()),
  highlights: z.array(publicLandingPillarSchema),
  actions: z.array(publicLandingActionSchema)
});

export const publicLandingAppSettingSchema = publicLandingAppSectionSchema.extend(
  { actions: publicLandingActionListSettingSchema }
);

// In the response, `address` and the map, phone and email entries of
// `links` come from the church profile settings; the stored links (social
// media, App stores) follow them.
export const publicLandingContactSectionSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  address: z.string(),
  links: z.array(publicLandingActionSchema),
  copyright: z.string()
});

export const publicLandingContactSettingSchema =
  publicLandingContactSectionSchema
    .omit({ address: true })
    .extend({ links: publicLandingActionListSettingSchema });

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
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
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
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  items: z.array(publicLandingPersonSchema)
});

export const publicLandingPeopleSettingSchema =
  publicLandingPeopleSectionSchema.extend({
    items: z.array(publicLandingPersonSettingSchema)
  });

export const publicLandingEventsConfigSchema = z.object({
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  emptyText: z.string(),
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

export const publicLandingEventsSectionSchema =
  publicLandingEventsConfigSchema.extend({
    items: z.array(publicLandingEventSchema)
  });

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
  eyebrow: z.string(),
  title: z.string(),
  body: z.string(),
  items: z.array(publicLandingGalleryItemSchema)
});

export const publicLandingGallerySettingSchema =
  publicLandingGallerySectionSchema.extend({
    items: z.array(publicLandingGalleryItemSettingSchema)
  });

export const publicLandingContentSchema = z.object({
  locale: supportedLocaleSchema,
  timeZone: z.string().min(1),
  identity: publicLandingIdentitySchema,
  hero: publicLandingHeroSchema,
  mission: publicLandingMissionSectionSchema,
  service: publicLandingServiceSectionSchema,
  schedule: publicLandingScheduleSectionSchema,
  people: publicLandingPeopleSectionSchema,
  events: publicLandingEventsSectionSchema,
  gallery: publicLandingGallerySectionSchema,
  entrance: publicLandingEntranceSectionSchema,
  app: publicLandingAppSectionSchema,
  contact: publicLandingContactSectionSchema,
  footerActions: z.array(publicLandingActionSchema),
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

/** The page's content, and whether the site takes gifts (`/give`). */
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
export type PublicLandingActionKind = z.infer<
  typeof publicLandingActionKindSchema
>;
export type PublicLandingActionTarget = z.infer<
  typeof publicLandingActionTargetSchema
>;
export type PublicLandingAction = z.infer<typeof publicLandingActionSchema>;
export type PublicLandingSettingActionKind = z.infer<
  typeof publicLandingSettingActionKindSchema
>;
export type PublicLandingActionSetting = z.infer<
  typeof publicLandingActionSettingSchema
>;
export type PublicLandingIdentity = z.infer<typeof publicLandingIdentitySchema>;
export type PublicLandingHero = z.infer<typeof publicLandingHeroSchema>;
export type PublicLandingHeroSetting = z.infer<
  typeof publicLandingHeroSettingSchema
>;
export type PublicLandingPillar = z.infer<typeof publicLandingPillarSchema>;
export type PublicLandingMissionSection = z.infer<
  typeof publicLandingMissionSectionSchema
>;
export type PublicLandingFact = z.infer<typeof publicLandingFactSchema>;
export type PublicLandingServiceSection = z.infer<
  typeof publicLandingServiceSectionSchema
>;
export type PublicLandingServiceSetting = z.infer<
  typeof publicLandingServiceSettingSchema
>;
export type PublicLandingEntranceSection = z.infer<
  typeof publicLandingEntranceSectionSchema
>;
export type PublicLandingEntranceSetting = z.infer<
  typeof publicLandingEntranceSettingSchema
>;
export type PublicLandingAppSection = z.infer<
  typeof publicLandingAppSectionSchema
>;
export type PublicLandingAppSetting = z.infer<
  typeof publicLandingAppSettingSchema
>;
export type PublicLandingContactSection = z.infer<
  typeof publicLandingContactSectionSchema
>;
export type PublicLandingContactSetting = z.infer<
  typeof publicLandingContactSettingSchema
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
export type PublicLandingEventsConfig = z.infer<
  typeof publicLandingEventsConfigSchema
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
