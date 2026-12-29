import type { PublicEvent, SupportedLocale } from "@mbc/api-contracts";

/**
 * The head tags a message app reads to show a shared event's title, time,
 * place and picture, or its recap's cover and text once there is one. It runs
 * no script, so the website's host puts these into the page
 * (docs/surfaces/public_web.md §4). An event without a picture has none here:
 * the website adds its own.
 */
export function publicEventShareTags(input: {
  /** Its name, from the settings; empty when none is set. */
  churchName: string;
  event: PublicEvent;
  locale: SupportedLocale;
  /** The website's address, without a path. */
  origin: string;
  timeZone: string;
}): string {
  const { churchName, event, locale, origin, timeZone } = input;
  const url = `${origin}/events/${encodeURIComponent(event.id)}`;
  const picture = event.recap?.coverUrl ?? event.imageUrl;
  const image = absoluteUrl(picture ?? "", origin);
  const when = event.startsAt
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: "full",
        timeStyle: "short",
        timeZone
      }).format(new Date(event.startsAt))
    : "";
  const description =
    event.recap?.summary ||
    [when, event.location, event.summary].filter(Boolean).join(" · ");
  const card = picture ? "summary_large_image" : "summary";
  return [
    `<title>${escapeHtml([event.title, churchName].filter(Boolean).join(" · "))}</title>`,
    meta("name", "description", description),
    meta("property", "og:type", "website"),
    ...(churchName ? [meta("property", "og:site_name", churchName)] : []),
    meta("property", "og:title", event.title),
    meta("property", "og:description", description),
    meta("property", "og:url", url),
    ...(image ? [meta("property", "og:image", image)] : []),
    meta("name", "twitter:card", card),
    `<link rel="canonical" href="${escapeHtml(url)}" />`
  ].join("\n");
}

function meta(attribute: "name" | "property", key: string, content: string) {
  return `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`;
}

function absoluteUrl(value: string, origin: string) {
  return value && URL.canParse(value, origin) ? new URL(value, origin).href : null;
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
