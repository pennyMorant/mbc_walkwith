import { z } from "zod";

import { supportedLocaleSchema } from "./public.js";

export const appSettingSchema = z.object({
  key: z.string(),
  category: z.string(),
  label: z.string(),
  description: z.string().default(""),
  value: z.unknown(),
  updatedAt: z.string()
});

export const appSettingListQuerySchema = z.object({
  category: z.string().optional(),
  query: z.string().trim().optional(),
  limit: z.coerce.number().int().positive().max(200).default(100)
});

export const appSettingUpdateRequestSchema = z.object({
  value: z.unknown()
});

export const appSettingListResponseSchema = z.object({
  items: z.array(appSettingSchema)
});

export type AppSetting = z.infer<typeof appSettingSchema>;
export type AppSettingListQuery = z.infer<typeof appSettingListQuerySchema>;
export type AppSettingUpdateRequest = z.infer<
  typeof appSettingUpdateRequestSchema
>;
export type AppSettingListResponse = z.infer<
  typeof appSettingListResponseSchema
>;

// What the public site and the App still lack: one item per fact a visitor
// or member would look for, each naming the setting that holds it.
export const settingCompletenessCheckSchema = z.enum([
  "service_time",
  "church_address",
  "church_map_url",
  "church_contact",
  "church_about",
  "privacy_policy",
  "terms_of_use"
]);

export const settingSurfaceSchema = z.enum(["public_web", "app"]);

export const settingCompletenessItemSchema = z.object({
  check: settingCompletenessCheckSchema,
  // The language of a localized setting (the service time), else null.
  locale: supportedLocaleSchema.nullable(),
  surfaces: z.array(settingSurfaceSchema).min(1),
  complete: z.boolean(),
  // The setting to fill in; the admin page opens it directly.
  setting: appSettingSchema
});

export const settingCompletenessResponseSchema = z.object({
  items: z.array(settingCompletenessItemSchema)
});

export type SettingCompletenessCheck = z.infer<
  typeof settingCompletenessCheckSchema
>;
export type SettingSurface = z.infer<typeof settingSurfaceSchema>;
export type SettingCompletenessItem = z.infer<
  typeof settingCompletenessItemSchema
>;
export type SettingCompletenessResponse = z.infer<
  typeof settingCompletenessResponseSchema
>;
