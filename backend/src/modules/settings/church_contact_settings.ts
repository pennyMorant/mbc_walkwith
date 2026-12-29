import { z } from "zod";

import { settingValueInvalid } from "./settings-errors.js";

/**
 * The one place the church's address, map link, phone and email are kept.
 * The App's About card reads them from the public settings; the public
 * site's landing response derives its address fact, map link and contact
 * links from them.
 */
export const churchContactSettingKeys = {
  address: "church.address",
  mapUrl: "church.mapUrl",
  phone: "church.contactPhone",
  email: "church.contactEmail"
} as const;

const phoneCharacters = /^[+\d\s().-]+$/;

const optional = (schema: z.ZodType<string>) =>
  z.union([z.literal(""), schema]);

const churchContactSchemas = new Map<string, z.ZodType<string>>([
  [churchContactSettingKeys.address, z.string().max(300)],
  [
    churchContactSettingKeys.mapUrl,
    optional(
      z
        .string()
        .url()
        .refine((value) => /^https?:\/\//i.test(value), {
          message: "The map link starts with http:// or https://."
        })
    )
  ],
  [
    churchContactSettingKeys.phone,
    optional(
      z
        .string()
        .max(40)
        .refine(
          (value) =>
            phoneCharacters.test(value) &&
            (value.match(/\d/g)?.length ?? 0) >= 3,
          { message: "A phone number holds digits, spaces, + ( ) . and -." }
        )
    )
  ],
  [churchContactSettingKeys.email, optional(z.string().email().max(200))],
  // Printed on donation receipts (GivingCheckoutService).
  ["church.taxId", z.string().max(40)]
]);

export type ChurchContactSettingParseResult =
  | { handled: false }
  | { handled: true; value: string };

/** Trims and checks a church contact value before it is stored. */
export function parseChurchContactSettingValue(
  key: string,
  value: unknown
): ChurchContactSettingParseResult {
  const schema = churchContactSchemas.get(key);
  if (!schema) {
    return { handled: false };
  }
  const parsed = schema.safeParse(
    typeof value === "string" ? value.trim() : value
  );
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }
  return { handled: true, value: parsed.data };
}
