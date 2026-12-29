import type {
  AppSetting,
  PublicLandingContent,
  PublicLandingEvent,
  SupportedLocale
} from "@mbc/api-contracts";
import type { z } from "zod";

import type { MediaService } from "../media/media.service.js";
import { churchContactSettingKeys } from "../settings/church_contact_settings.js";
import { defaultChurchTimeZone } from "../settings/church_time_zone.js";
import { publicLandingDefaultUpdatedAt } from "../settings/public_landing/public_landing_defaults.js";
import {
  publicLandingDefaultLocale,
  publicLandingSettingCategory,
  publicLandingSettingId,
  publicLandingSettingKey,
  type PublicLandingSettingId
} from "../settings/public_landing/public_landing_setting_keys.js";
import { publicLandingSettingSchemas } from "../settings/public_landing/public_landing_setting_schemas.js";
import { settingValueInvalid } from "../settings/settings-errors.js";
import type { SettingsService } from "../settings/settings.service.js";
import {
  churchFactsFromSettings,
  landingChurchFacts
} from "./public_landing_church_facts.js";

const landingChurchSettingKeys = new Set([
  "church.timezone",
  ...Object.values(churchContactSettingKeys)
]);

/**
 * What the website shows besides its own words: the landing settings of the
 * language, the church profile, and the upcoming events.
 */
export async function getPublicLandingContent(
  settingsService: SettingsService,
  mediaService: MediaService,
  locale: SupportedLocale = publicLandingDefaultLocale,
  events: PublicLandingEvent[] = []
): Promise<PublicLandingContent> {
  const [landingSettings, churchSettings] = await Promise.all([
    settingsService.list({ category: publicLandingSettingCategory, limit: 300 }),
    settingsService.list({ category: "church", limit: 100 })
  ]);
  const settings = new Map(
    [...landingSettings, ...churchSettings].map((setting) => [setting.key, setting])
  );
  const source = <Id extends PublicLandingSettingId>(id: Id) =>
    landingSetting(settings, publicLandingDefaultLocale, id);

  // A list or image a language leaves empty comes from the default one; the
  // service times do not, they are words in that language.
  const service = landingSetting(settings, locale, "service");
  const schedule = withItems(
    landingSetting(settings, locale, "schedule"),
    source("schedule")
  );
  const people = withItems(
    landingSetting(settings, locale, "people"),
    source("people")
  );
  const gallery = withItems(
    landingSetting(settings, locale, "gallery"),
    source("gallery")
  );
  const heroImageId = source("hero").imageMediaId;
  const serviceImageId = service.imageMediaId ?? source("service").imageMediaId;

  const assets = await mediaService.findPublicByIds(
    [
      heroImageId,
      serviceImageId,
      ...people.map((person) => person.imageMediaId),
      ...gallery.map((item) => item.mediaId)
    ].filter((id) => id !== null)
  );
  const imageUrl = (mediaId: string | null) =>
    mediaId ? (assets.get(mediaId)?.url ?? "") : "";
  const facts = landingChurchFacts(churchFactsFromSettings(settings), locale);

  return {
    locale,
    timeZone: settingString(settings.get("church.timezone"), defaultChurchTimeZone),
    hero: { imageMediaId: heroImageId, imageUrl: imageUrl(heroImageId) },
    service: {
      imageMediaId: serviceImageId,
      imageUrl: imageUrl(serviceImageId),
      facts: byDisplayPriority(service.facts),
      actions: facts.serviceActions
    },
    schedule: { items: byDisplayPriority(schedule) },
    people: {
      items: byDisplayPriority(people).map((person) => ({
        ...person,
        imageUrl: imageUrl(person.imageMediaId)
      }))
    },
    events: {
      items: orderLandingEvents(events).slice(0, source("events").maxItems)
    },
    gallery: {
      items: byDisplayPriority(gallery).flatMap((item) => {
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
      })
    },
    contact: { address: facts.address, links: facts.contactLinks },
    updatedAt: latestUpdatedAt(settings)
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

function withItems<T>(localized: { items: T[] }, source: { items: T[] }) {
  return localized.items.length > 0 ? localized.items : source.items;
}

function settingString(setting: AppSetting | undefined, fallback: string) {
  return typeof setting?.value === "string" && setting.value.trim()
    ? setting.value.trim()
    : fallback;
}

type LandingSettingValue<Id extends PublicLandingSettingId> = z.output<
  (typeof publicLandingSettingSchemas)[Id]
>;

/** The stored setting, or its seed: the settings list always has one. */
function landingSetting<Id extends PublicLandingSettingId>(
  settings: Map<string, AppSetting>,
  locale: SupportedLocale,
  id: Id
): LandingSettingValue<Id> {
  const key = publicLandingSettingKey(locale, id);
  const parsed = publicLandingSettingSchemas[id].safeParse(settings.get(key)?.value);
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }
  return parsed.data as LandingSettingValue<Id>;
}

function latestUpdatedAt(settings: Map<string, AppSetting>) {
  return [...settings.values()]
    .filter(
      ({ key }) =>
        landingChurchSettingKeys.has(key) || publicLandingSettingId(key) !== null
    )
    .reduce(
      (latest, { updatedAt }) =>
        new Date(updatedAt) > new Date(latest) ? updatedAt : latest,
      publicLandingDefaultUpdatedAt
    );
}
