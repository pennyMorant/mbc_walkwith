import { supportedLocaleFromTag, type ContentLocale } from "@mbc/api-contracts";

// The content locale for an Accept-Language header: its first language the
// App translates, in the header's order, else English. A language with
// `q=0` is one the client refuses.
export function contentLocaleFromHeader(value: string | string[] | undefined): ContentLocale {
  const header = Array.isArray(value) ? value[0] : value;
  for (const entry of header?.split(",") ?? []) {
    const [tag = "", ...params] = entry.split(";");
    if (params.some((param) => /^\s*q\s*=\s*0(\.0*)?\s*$/i.test(param))) continue;
    const locale = supportedLocaleFromTag(tag);
    if (locale) return locale;
  }
  return "en";
}
