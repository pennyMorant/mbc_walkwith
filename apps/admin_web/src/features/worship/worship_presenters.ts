import type { WorshipService } from "@mbc/api-contracts";

import type { AppLocale } from "@/core/i18n/i18n";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

type Translate = (key: string) => string;

/** The days of a week, Sunday first, as the reader names them. */
export function weekdayItems(locale: AppLocale) {
  const name = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    timeZone: "UTC"
  });
  // 2026-02-01 was a Sunday.
  return Array.from({ length: 7 }, (_, value) => ({
    value,
    title: name.format(new Date(Date.UTC(2026, 1, 1 + value)))
  }));
}

/** When a service is, in the church's time, wherever the reader is. */
export function serviceWhen(
  { startsAt }: Pick<WorshipService, "startsAt">,
  timeZone: string,
  locale: AppLocale
) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone
  }).format(new Date(startsAt));
}

/** Over, live or the next one, and whether that misses its link; null for a later one. */
export function serviceStatus(
  service: WorshipService,
  services: WorshipService[],
  t: Translate,
  now = new Date()
): { label: string; tone: AdminStatusTone } | null {
  const isOver = (item: WorshipService) => new Date(item.endsAt) <= now;
  if (isOver(service)) return { label: t("worship.over"), tone: "neutral" };
  if (new Date(service.startsAt) <= now) {
    return service.youtubeVideoId
      ? { label: t("worship.live"), tone: "success" }
      : { label: t("worship.liveNoLink"), tone: "warning" };
  }
  if (services.find((item) => !isOver(item)) !== service) return null;
  return service.youtubeVideoId
    ? { label: t("worship.next"), tone: "accent" }
    : { label: t("worship.nextNoLink"), tone: "warning" };
}
