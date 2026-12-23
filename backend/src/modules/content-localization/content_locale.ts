import type { ContentLocale } from "@mbc/api-contracts";

// The content locale for one BCP 47 language tag, or null for a language the
// App does not translate. Tags carry a script and a region in any mix:
// iOS sends `zh-Hans-CN` and `zh-Hant-TW`, older clients `zh-TW` or `zh_CN`.
export function contentLocaleFromTag(tag: string): ContentLocale | null {
  const subtags = tag.trim().replace(/_/g, "-").toLowerCase().split("-");
  switch (subtags[0]) {
    case "zh":
      return subtags.includes("hant") ||
        subtags.includes("tw") ||
        subtags.includes("hk") ||
        subtags.includes("mo")
        ? "zh-Hant"
        : "zh-Hans";
    case "es":
      return "es";
    case "en":
      return "en";
    default:
      return null;
  }
}

// The content locale for an Accept-Language header: its first language the
// App translates, in the header's order, else English.
export function contentLocaleFromHeader(value: string | string[] | undefined): ContentLocale {
  const header = Array.isArray(value) ? value[0] : value;
  for (const entry of header?.split(",") ?? []) {
    const locale = contentLocaleFromTag(entry.split(";")[0] ?? "");
    if (locale) return locale;
  }
  return "en";
}
