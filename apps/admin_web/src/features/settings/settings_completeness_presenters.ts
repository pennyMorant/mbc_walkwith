import type {
  SettingCompletenessCheck,
  SettingCompletenessItem,
  SettingSurface
} from "@mbc/api-contracts";

import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

type Translate = (key: string) => string;

/** One row per fact; a per-language fact lists the languages still empty. */
export type CompletenessRow = {
  check: SettingCompletenessCheck;
  surfaces: SettingSurface[];
  missing: SettingCompletenessItem[];
};

export function completenessRows(items: SettingCompletenessItem[]) {
  const rows = new Map<SettingCompletenessCheck, CompletenessRow>();
  for (const item of items) {
    const row = rows.get(item.check) ?? {
      check: item.check,
      surfaces: item.surfaces,
      missing: []
    };
    if (!item.complete) {
      row.missing.push(item);
    }
    rows.set(item.check, row);
  }
  return [...rows.values()];
}

export function missingCompletenessRows(items: SettingCompletenessItem[]) {
  return completenessRows(items).filter((row) => row.missing.length > 0);
}

export function completenessProgress(
  items: SettingCompletenessItem[],
  t: Translate
) {
  const rows = completenessRows(items);
  const filled = rows.filter((row) => row.missing.length === 0).length;
  return t("settings.completeness.progress")
    .replace("{filled}", String(filled))
    .replace("{total}", String(rows.length));
}

export function completenessRowTitle(row: CompletenessRow, t: Translate) {
  return t(`settings.completeness.check.${row.check}`);
}

export function completenessRowHint(row: CompletenessRow, t: Translate) {
  return t(`settings.completeness.hint.${row.check}`);
}

/** The button text: the language for a per-language fact, else "Fill in". */
export function completenessItemAction(
  item: SettingCompletenessItem,
  t: Translate
) {
  return item.locale
    ? t(`locale.${item.locale}`)
    : t("settings.completeness.fill");
}

/** "Fill in Service time · English", for screen readers. */
export function completenessItemLabel(
  item: SettingCompletenessItem,
  t: Translate
) {
  const title = t(`settings.completeness.check.${item.check}`);
  const target = item.locale ? `${title} · ${t(`locale.${item.locale}`)}` : title;
  return t("settings.completeness.fillTarget").replace("{target}", target);
}

const surfaceOrder: SettingSurface[] = ["public_web", "app"];

export function completenessSurfaceLabels(row: CompletenessRow, t: Translate) {
  return surfaceOrder
    .filter((surface) => row.surfaces.includes(surface))
    .map((surface) => t(`settings.completeness.surface.${surface}`));
}

export function completenessIcon(check: SettingCompletenessCheck) {
  if (check === "service_time") return "mdi-clock-outline";
  if (check === "church_address") return "mdi-map-marker-outline";
  if (check === "church_map_url") return "mdi-map-outline";
  if (check === "church_contact") return "mdi-phone-outline";
  if (check === "church_about") return "mdi-text-box-outline";
  return "mdi-file-document-outline";
}

/** The panel's badge: a warning while any fact is missing, else success. */
export function completenessTone(items: SettingCompletenessItem[]): AdminStatusTone {
  return missingCompletenessRows(items).length > 0 ? "warning" : "success";
}
