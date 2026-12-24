import type { ContentLocale } from "@mbc/api-contracts";

import { contentLocaleFromTag } from "../content-localization/content_locale.js";
import type { PushDeliveryTarget } from "./push.repository.js";

/** [targets] by the content locale of each device. */
export function groupTargetsByLocale(targets: PushDeliveryTarget[]) {
  const groups = new Map<ContentLocale, typeof targets>();
  for (const target of targets) {
    const locale = contentLocaleForDevice(target.device.locale);
    groups.set(locale, [...(groups.get(locale) ?? []), target]);
  }
  return groups;
}

/** Each member's content locale: that of their most recently seen device. */
export function preferredLocalesByMember(targets: PushDeliveryTarget[]) {
  const latest = new Map<string, { locale: ContentLocale; lastSeenAt: string }>();
  for (const target of targets) {
    if (!target.userId) continue;
    const existing = latest.get(target.userId);
    if (!existing || target.device.lastSeenAt > existing.lastSeenAt) {
      latest.set(target.userId, {
        locale: contentLocaleForDevice(target.device.locale),
        lastSeenAt: target.device.lastSeenAt
      });
    }
  }
  return new Map([...latest.entries()].map(([userId, value]) => [userId, value.locale]));
}

export function contentLocaleForDevice(locale: string): ContentLocale {
  return contentLocaleFromTag(locale) ?? "en";
}
