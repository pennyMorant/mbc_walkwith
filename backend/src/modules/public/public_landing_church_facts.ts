import type {
  AppSetting,
  PublicLandingAction,
  PublicLandingFact,
  SupportedLocale
} from "@mbc/api-contracts";

import { churchContactSettingKeys } from "../settings/church_contact_settings.js";

/**
 * The church's address, map link, phone and email, as entered once in the
 * Church profile settings. The App's About card reads the same settings;
 * the public site gets them only through the landing response built here.
 */
export type ChurchFacts = {
  address: string;
  mapUrl: string;
  phone: string;
  email: string;
};

export type LandingChurchFacts = {
  /** The address as a service fact, after the stored service-time facts. */
  addressFact: PublicLandingFact | null;
  /** The map link beside the service facts. */
  serviceActions: PublicLandingAction[];
  /** Map, phone and email, before the stored contact links. */
  contactLinks: PublicLandingAction[];
  address: string;
};

type ChurchFactLabels = {
  directions: string;
  call: string;
  email: string;
};

const churchFactLabels: Record<SupportedLocale, ChurchFactLabels> = {
  "zh-Hans": { directions: "查看地图", call: "打电话", email: "发邮件" },
  "zh-Hant": { directions: "查看地圖", call: "打電話", email: "寄電郵" },
  en: { directions: "Get directions", call: "Call", email: "Email" },
  es: { directions: "Cómo llegar", call: "Llamar", email: "Escribir" }
};

export function churchFactsFromSettings(
  settings: Map<string, AppSetting>
): ChurchFacts {
  return {
    address: settingText(settings.get(churchContactSettingKeys.address)),
    mapUrl: settingText(settings.get(churchContactSettingKeys.mapUrl)),
    phone: settingText(settings.get(churchContactSettingKeys.phone)),
    email: settingText(settings.get(churchContactSettingKeys.email))
  };
}

export function landingChurchFacts(
  facts: ChurchFacts,
  locale: SupportedLocale
): LandingChurchFacts {
  const labels = churchFactLabels[locale];
  const mapAction = facts.mapUrl
    ? derivedAction({
        id: "church-map",
        title: labels.directions,
        subtitle: facts.address || null,
        href: facts.mapUrl,
        iconName: "mdi-map-marker-outline",
        kind: "map",
        target: "new_tab"
      })
    : null;
  const phoneAction = facts.phone
    ? derivedAction({
        id: "church-phone",
        title: facts.phone,
        subtitle: labels.call,
        href: `tel:${dialablePhone(facts.phone)}`,
        iconName: "mdi-phone-outline",
        kind: "phone",
        target: "same_tab"
      })
    : null;
  const emailAction = facts.email
    ? derivedAction({
        id: "church-email",
        title: facts.email,
        subtitle: labels.email,
        href: `mailto:${facts.email}`,
        iconName: "mdi-email-outline",
        kind: "email",
        target: "same_tab"
      })
    : null;

  return {
    addressFact: facts.address
      ? {
          id: "church-address",
          label: facts.address,
          iconName: "mdi-map-marker-outline",
          sort: 0
        }
      : null,
    serviceActions: mapAction ? [mapAction] : [],
    contactLinks: [mapAction, phoneAction, emailAction].filter(
      (action): action is PublicLandingAction => action !== null
    ),
    address: facts.address
  };
}

function derivedAction(
  action: Omit<PublicLandingAction, "sort">
): PublicLandingAction {
  return { ...action, sort: 0 };
}

function dialablePhone(phone: string) {
  return phone.replace(/[^\d+]/g, "");
}

function settingText(setting: AppSetting | undefined) {
  return typeof setting?.value === "string" ? setting.value.trim() : "";
}
