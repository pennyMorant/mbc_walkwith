import type { AppSetting } from "@mbc/api-contracts";

import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

import { isPublicLandingStructuredSetting } from "./public_landing_editor";

export type SettingEditorType =
  | "boolean"
  | "number"
  | "select"
  | "string"
  | "json"
  | "landing";

type PreviewOption = { title: string; value: string };
type SettingPreviewOptions = {
  localeItems: PreviewOption[];
  registrationModeItems: PreviewOption[];
  t: (key: string) => string;
};

export function settingEditorType(setting: AppSetting): SettingEditorType {
  if (isPublicLandingStructuredSetting(setting.key)) return "landing";
  if (
    setting.key === "app.defaultLocale" ||
    setting.key === "church.timezone" ||
    setting.key === "member.registrationMode"
  ) {
    return "select";
  }
  if (typeof setting.value === "boolean") return "boolean";
  if (typeof setting.value === "number") return "number";
  if (
    typeof setting.value === "string" ||
    setting.value === null ||
    setting.value === undefined
  ) {
    return "string";
  }
  return "json";
}

export function settingPreview(
  setting: AppSetting,
  options: SettingPreviewOptions
) {
  if (typeof setting.value === "boolean") {
    return setting.value
      ? options.t("common.enabled")
      : options.t("common.disabled");
  }
  if (
    setting.value === null ||
    setting.value === undefined ||
    setting.value === ""
  ) {
    return options.t("common.notSet");
  }
  if (setting.key === "app.defaultLocale") {
    return previewOptionTitle(setting.value, options.localeItems);
  }
  if (setting.key === "member.registrationMode") {
    return previewOptionTitle(setting.value, options.registrationModeItems);
  }
  if (typeof setting.value === "object") {
    if (Array.isArray(setting.value)) {
      return `${setting.value.length} ${options.t("settings.arrayItems")}`;
    }
    return objectPreview(setting.value, options.t);
  }
  return String(setting.value);
}

/**
 * An on/off setting shows its value as a badge (on reads as success, off as
 * neutral); any other value is plain text, so null.
 */
export function settingPreviewTone(setting: AppSetting): AdminStatusTone | null {
  if (typeof setting.value !== "boolean") {
    return null;
  }
  return setting.value ? "success" : "neutral";
}

function previewOptionTitle(value: unknown, items: PreviewOption[]) {
  return items.find((item) => item.value === value)?.title ?? String(value);
}

/** How much a website setting holds; any other object says only that it is one. */
function objectPreview(value: object, t: (key: string) => string) {
  if ("maxItems" in value) return String(value.maxItems);
  const items =
    "items" in value ? value.items : "facts" in value ? value.facts : null;
  if (Array.isArray(items)) {
    return items.length > 0
      ? `${items.length} ${t("settings.arrayItems")}`
      : t("common.notSet");
  }
  if ("imageMediaId" in value) {
    return t(value.imageMediaId ? "settings.landing.imageSet" : "common.notSet");
  }
  return t("settings.objectValue");
}
