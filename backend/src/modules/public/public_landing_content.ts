import {
  publicLandingActionListSettingSchema,
  publicLandingActionSettingSchema,
  publicLandingAppSettingSchema,
  publicLandingContactSettingSchema,
  publicLandingContentSchema,
  publicLandingEntranceSettingSchema,
  publicLandingEventsConfigSchema,
  publicLandingGallerySettingSchema,
  publicLandingHeroSettingSchema,
  publicLandingIdentitySchema,
  publicLandingMissionSectionSchema,
  publicLandingPeopleSettingSchema,
  publicLandingScheduleSectionSchema,
  publicLandingServiceSettingSchema,
  type AppSetting,
  type PublicLandingContactSection,
  type PublicLandingEvent,
  type PublicLandingGallerySection,
  type PublicLandingHero,
  type PublicLandingPeopleSection,
  type PublicLandingServiceSection,
  type SupportedLocale
} from "@mbc/api-contracts";
import type { ZodType, ZodTypeDef } from "zod";

import { churchContactSettingKeys } from "../settings/church_contact_settings.js";
import { settingValueInvalid } from "../settings/settings-errors.js";
import type { SettingsService } from "../settings/settings.service.js";
import type { MediaService } from "../media/media.service.js";
import {
  churchFactsFromSettings,
  landingChurchFacts,
  type LandingChurchFacts
} from "./public_landing_church_facts.js";
import {
  publicLandingDefaultContent,
  publicLandingDefaultContentByLocale
} from "./public_landing_defaults.js";
import {
  publicLandingDefaultLocale,
  publicLandingSettingCategory,
  publicLandingSettingKey
} from "./public_landing_setting_keys.js";

const churchSettingCategory = "church";
export async function getPublicLandingContent(
  settingsService: SettingsService,
  mediaService: MediaService,
  locale: SupportedLocale = publicLandingDefaultLocale,
  events: PublicLandingEvent[] = []
) {
  const fallbackContent =
    publicLandingDefaultContentByLocale[locale] ?? publicLandingDefaultContent;
  const [settings, churchSettings] = await Promise.all([
    settingsService.list({
      category: publicLandingSettingCategory,
      limit: 300
    }),
    settingsService.list({ category: churchSettingCategory, limit: 100 })
  ]);
  const settingByKey = new Map(settings.map((setting) => [setting.key, setting]));
  const churchSettingByKey = new Map(
    churchSettings.map((setting) => [setting.key, setting])
  );
  const timeZoneSetting = churchSettingByKey.get("church.timezone") ?? null;
  const churchFacts = churchFactsFromSettings(churchSettingByKey);
  const sourceSchedule = settingValue(
    settingByKey,
    publicLandingSettingKey(publicLandingDefaultLocale, "schedule"),
    publicLandingScheduleSectionSchema,
    publicLandingDefaultContent.schedule
  );
  const sourcePeople = settingValue(
    settingByKey,
    publicLandingSettingKey(publicLandingDefaultLocale, "people"),
    publicLandingPeopleSettingSchema,
    peopleSetting(publicLandingDefaultContent.people)
  );
  const localizedSchedule = settingValue(
    settingByKey,
    publicLandingSettingKey(locale, "schedule"),
    publicLandingScheduleSectionSchema,
    fallbackContent.schedule
  );
  const localizedPeople = settingValue(
    settingByKey,
    publicLandingSettingKey(locale, "people"),
    publicLandingPeopleSettingSchema,
    peopleSetting(fallbackContent.people)
  );
  const sourceGallery = settingValue(
    settingByKey,
    publicLandingSettingKey(publicLandingDefaultLocale, "gallery"),
    publicLandingGallerySettingSchema,
    gallerySetting(publicLandingDefaultContent.gallery)
  );
  const localizedGallery = settingValue(
    settingByKey,
    publicLandingSettingKey(locale, "gallery"),
    publicLandingGallerySettingSchema,
    gallerySetting(fallbackContent.gallery)
  );
  const { items: _fallbackEventItems, ...fallbackEventsConfig } =
    fallbackContent.events;
  const eventsConfig = settingValue(
    settingByKey,
    publicLandingSettingKey(locale, "events"),
    publicLandingEventsConfigSchema,
    fallbackEventsConfig
  );

  const content = publicLandingContentSchema.parse({
    locale,
    timeZone: settingString(timeZoneSetting, "America/Los_Angeles"),
    identity: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "identity"),
      publicLandingIdentitySchema,
      fallbackContent.identity
    ),
    brandAction: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "brandAction"),
      publicLandingActionSettingSchema,
      fallbackContent.brandAction
    ),
    navigation: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "navigation"),
      publicLandingActionListSettingSchema,
      fallbackContent.navigation
    ),
    headerActions: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "headerActions"),
      publicLandingActionListSettingSchema,
      fallbackContent.headerActions
    ),
    mobileActions: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "mobileActions"),
      publicLandingActionListSettingSchema,
      fallbackContent.mobileActions
    ),
    hero: {
      ...settingValue(
        settingByKey,
        publicLandingSettingKey(locale, "hero"),
        publicLandingHeroSettingSchema,
        heroSetting(fallbackContent.hero)
      ),
      imageUrl: ""
    },
    mission: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "mission"),
      publicLandingMissionSectionSchema,
      fallbackContent.mission
    ),
    service: {
      ...settingValue(
        settingByKey,
        publicLandingSettingKey(locale, "service"),
        publicLandingServiceSettingSchema,
        serviceSetting(fallbackContent.service)
      ),
      imageUrl: "",
      actions: []
    },
    schedule: withSourceItems(localizedSchedule, sourceSchedule),
    people: {
      ...withSourceItems(localizedPeople, sourcePeople),
      items: withSourceItems(localizedPeople, sourcePeople).items.map(
        (person) => ({ ...person, imageUrl: "" })
      )
    },
    events: {
      ...eventsConfig,
      items: events
    },
    gallery: {
      ...withSourceItems(localizedGallery, sourceGallery),
      items: withSourceItems(localizedGallery, sourceGallery).items.map(
        (item) => ({ ...item, imageUrl: "" })
      )
    },
    entrance: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "entrance"),
      publicLandingEntranceSettingSchema,
      fallbackContent.entrance
    ),
    app: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "app"),
      publicLandingAppSettingSchema,
      fallbackContent.app
    ),
    contact: {
      ...settingValue(
        settingByKey,
        publicLandingSettingKey(locale, "contact"),
        publicLandingContactSettingSchema,
        contactSetting(fallbackContent.contact)
      ),
      address: ""
    },
    footerActions: settingValue(
      settingByKey,
      publicLandingSettingKey(locale, "footerActions"),
      publicLandingActionListSettingSchema,
      fallbackContent.footerActions
    ),
    updatedAt: latestUpdatedAt(
      [
        ...settings,
        ...churchSettings.filter((setting) =>
          landingChurchSettingKeys.has(setting.key)
        )
      ],
      fallbackContent.updatedAt
    )
  });

  return withChurchFacts(
    orderLandingContent(await resolveLandingMedia(content, mediaService)),
    landingChurchFacts(churchFacts, locale)
  );
}

const landingChurchSettingKeys = new Set([
  "church.timezone",
  ...Object.values(churchContactSettingKeys)
]);

/**
 * Places the church profile facts after the stored, ordered content: the
 * address follows the service-time facts, and the map, phone and email
 * links come before the stored contact links.
 */
function withChurchFacts(
  content: ReturnType<typeof orderLandingContent>,
  facts: LandingChurchFacts
) {
  return {
    ...content,
    service: {
      ...content.service,
      facts: facts.addressFact
        ? [...content.service.facts, facts.addressFact]
        : content.service.facts,
      actions: facts.serviceActions
    },
    contact: {
      ...content.contact,
      address: facts.address,
      links: [...facts.contactLinks, ...content.contact.links]
    }
  };
}

async function resolveLandingMedia(
  content: ReturnType<typeof publicLandingContentSchema.parse>,
  mediaService: MediaService
) {
  const assets = await mediaService.findPublicByIds([
    ...mediaIds(content.hero.imageMediaId),
    ...mediaIds(content.service.imageMediaId),
    ...content.people.items.flatMap((person) => mediaIds(person.imageMediaId)),
    ...content.gallery.items.flatMap((item) => mediaIds(item.mediaId))
  ]);
  const people = content.people.items.map((person) => ({
    ...person,
    imageUrl: mediaUrl(assets, person.imageMediaId)
  }));
  const galleryItems = content.gallery.items.flatMap((item) => {
    const asset = item.mediaId ? assets.get(item.mediaId) : undefined;
    return asset
      ? [
          {
            ...item,
            imageUrl: asset.url ?? "",
            altText: item.altText || asset.altText
          }
        ]
      : [];
  });
  return {
    ...content,
    hero: {
      ...content.hero,
      imageUrl: mediaUrl(assets, content.hero.imageMediaId)
    },
    service: {
      ...content.service,
      imageUrl: mediaUrl(assets, content.service.imageMediaId)
    },
    people: { ...content.people, items: people },
    gallery: {
      ...content.gallery,
      items: galleryItems
    }
  };
}

function mediaIds(mediaId: string | null) {
  return mediaId ? [mediaId] : [];
}

function mediaUrl(
  assets: Awaited<ReturnType<MediaService["findPublicByIds"]>>,
  mediaId: string | null
) {
  return mediaId ? (assets.get(mediaId)?.url ?? "") : "";
}

function heroSetting(hero: PublicLandingHero) {
  const { imageUrl: _imageUrl, ...setting } = hero;
  return setting;
}

function serviceSetting(service: PublicLandingServiceSection) {
  const { imageUrl: _imageUrl, actions: _actions, ...setting } = service;
  return setting;
}

function contactSetting(contact: PublicLandingContactSection) {
  const { address: _address, ...setting } = contact;
  return setting;
}

function peopleSetting(people: PublicLandingPeopleSection) {
  return {
    ...people,
    items: people.items.map(({ imageUrl: _imageUrl, ...person }) => person)
  };
}

function gallerySetting(gallery: PublicLandingGallerySection) {
  return {
    ...gallery,
    items: gallery.items.map(({ imageUrl: _imageUrl, ...item }) => item)
  };
}

function orderLandingContent(
  content: ReturnType<typeof publicLandingContentSchema.parse>
) {
  return {
    ...content,
    navigation: byDisplayPriority(content.navigation),
    headerActions: byDisplayPriority(content.headerActions),
    mobileActions: byDisplayPriority(content.mobileActions),
    hero: {
      ...content.hero,
      primaryActions: byDisplayPriority(content.hero.primaryActions),
      quickActions: byDisplayPriority(content.hero.quickActions)
    },
    mission: {
      ...content.mission,
      pillars: byDisplayPriority(content.mission.pillars)
    },
    service: {
      ...content.service,
      facts: byDisplayPriority(content.service.facts),
      actions: byDisplayPriority(content.service.actions)
    },
    schedule: {
      ...content.schedule,
      items: byDisplayPriority(content.schedule.items)
    },
    people: {
      ...content.people,
      items: byDisplayPriority(content.people.items)
    },
    events: {
      ...content.events,
      items: orderLandingEvents(content.events.items).slice(
        0,
        content.events.maxItems
      )
    },
    gallery: {
      ...content.gallery,
      items: byDisplayPriority(content.gallery.items)
    },
    entrance: {
      ...content.entrance,
      actions: byDisplayPriority(content.entrance.actions)
    },
    app: {
      ...content.app,
      highlights: byDisplayPriority(content.app.highlights),
      actions: byDisplayPriority(content.app.actions)
    },
    contact: {
      ...content.contact,
      links: byDisplayPriority(content.contact.links)
    },
    footerActions: byDisplayPriority(content.footerActions)
  };
}

export function orderLandingEvents(
  events: PublicLandingEvent[]
): PublicLandingEvent[] {
  return [...events].sort(
    (left, right) =>
      right.sort - left.sort ||
      nullableDateValue(left.startsAt) - nullableDateValue(right.startsAt) ||
      left.id.localeCompare(right.id)
  );
}

function byDisplayPriority<T extends { sort: number }>(items: T[]): T[] {
  return items
    .map((item, sourceIndex) => ({ item, sourceIndex }))
    .sort(
      (left, right) =>
        right.item.sort - left.item.sort ||
        left.sourceIndex - right.sourceIndex
    )
    .map(({ item }) => item);
}

function nullableDateValue(value: string | null) {
  return value === null ? Number.MAX_SAFE_INTEGER : Date.parse(value);
}

function withSourceItems<T extends { items: unknown[] }>(
  localized: T,
  source: T
): T {
  return localized.items.length > 0
    ? localized
    : { ...localized, items: source.items };
}

function settingString(setting: AppSetting | null, fallback: string) {
  return typeof setting?.value === "string" && setting.value.trim()
    ? setting.value.trim()
    : fallback;
}

/**
 * The stored setting, or the locale default when none is stored; both go
 * through the setting's schema, so a default holds only what an admin
 * could store.
 */
function settingValue<T>(
  settings: Map<string, AppSetting>,
  key: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  fallback: unknown
): T {
  const setting = settings.get(key);
  if (!setting) {
    return schema.parse(fallback);
  }
  const parsed = schema.safeParse(setting.value);
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }
  return parsed.data;
}

function latestUpdatedAt(settings: AppSetting[], fallbackUpdatedAt: string) {
  return settings.reduce((latest, setting) => {
    return new Date(setting.updatedAt) > new Date(latest)
      ? setting.updatedAt
      : latest;
  }, fallbackUpdatedAt);
}
