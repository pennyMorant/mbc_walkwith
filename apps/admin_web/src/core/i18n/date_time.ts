import type { AppLocale } from "./i18n";

const localeTags: Record<AppLocale, string> = {
  en: "en-US",
  es: "es-US",
  "zh-Hans": "zh-CN",
  "zh-Hant": "zh-TW"
};

export function formatAdminDate(value: string, locale: AppLocale): string {
  return format(value, locale, { dateStyle: "medium" });
}

export function formatAdminDateTime(value: string, locale: AppLocale): string {
  return format(value, locale, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * A moment in a table cell: the day and time, with the year only when it is
 * not this year ("Dec 24, 8:34 AM", "2025年5月10日 11:30"). Drawers keep
 * the full form.
 */
export function formatAdminShortDateTime(
  value: string,
  locale: AppLocale,
  now: Date = new Date()
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return format(value, locale, {
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

/**
 * A calendar day without a time ("2026-05-03", a sermon date). It names that
 * day in every time zone; reading it as a moment would show the day before
 * west of UTC.
 */
export function formatAdminCalendarDate(value: string, locale: AppLocale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeTags[locale], {
    dateStyle: "medium",
    timeZone: "UTC"
  }).format(date);
}

/**
 * When something starts and ends. A range on one day names the day once
 * ("2026年5月10日 10:00–11:30"); a range over several days names both.
 */
export function formatAdminDateTimeRange(
  start: string,
  end: string | null | undefined,
  locale: AppLocale
): string {
  const startLabel = formatAdminDateTime(start, locale);
  if (!end) return startLabel;
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (
    !Number.isNaN(startDate.getTime()) &&
    !Number.isNaN(endDate.getTime()) &&
    sameLocalDay(startDate, endDate)
  ) {
    return `${startLabel}–${format(end, locale, { timeStyle: "short" })}`;
  }
  return `${startLabel} – ${formatAdminDateTime(end, locale)}`;
}

function sameLocalDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function format(
  value: string,
  locale: AppLocale,
  options: Intl.DateTimeFormatOptions
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(localeTags[locale], options).format(date);
}
