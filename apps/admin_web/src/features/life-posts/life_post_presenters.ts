import type {
  LifePost,
  LifePostStatus,
  LifePostVisibility
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems } from "@/core/i18n/code_labels";
import {
  formatAdminDateTime,
  formatAdminDateTimeRange
} from "@/core/i18n/date_time";
import type { AppLocale } from "@/core/i18n/i18n";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

type Translate = (key: string) => string;

export type LifeLabelGroup =
  | "type"
  | "status"
  | "visibility"
  | "registrationStatus"
  | "checkInMethod"
  | "icon";

/** The name for a code the Life API returns (`lifeLabel.*` in `core/i18n/life_messages.ts`). */
export function lifeLabel(t: Translate, group: LifeLabelGroup, value: string) {
  return codeLabel(t, `lifeLabel.${group}`, value);
}

/** Select items naming each code; a filter puts "All" (the blank value) first. */
export function lifeLabelItems<T extends string>(
  t: Translate,
  group: LifeLabelGroup,
  values: readonly T[]
) {
  return codeLabelItems(t, `lifeLabel.${group}`, values);
}

export function lifePostPriorityLabel(sort: number, t: Translate) {
  if (sort >= 100) {
    return t("life.sort.veryImportant");
  }
  if (sort >= 50) {
    return t("life.sort.important");
  }
  return t("life.sort.normal");
}

/**
 * The line under a post's title in the library: who sees it, and its
 * priority when it is raised above normal.
 */
export function lifePostAudienceLine(post: LifePost, t: Translate) {
  const visibility = lifeLabel(t, "visibility", post.visibility);
  return post.sort >= 50
    ? `${visibility} · ${lifePostPriorityLabel(post.sort, t)}`
    : visibility;
}

/**
 * When a post happens: its start and end in the admin's language (a range on
 * one day names the day once), else the time note the App card shows in its
 * place, else "Not scheduled".
 */
export function formatLifePostWhen(
  post: Pick<LifePost, "startsAt" | "endsAt" | "meta">,
  t: Translate,
  locale: AppLocale
) {
  if (post.startsAt) {
    return formatAdminDateTimeRange(post.startsAt, post.endsAt, locale);
  }
  return post.meta.trim() || t("lifePage.notScheduled");
}

/** Registered against capacity ("12/40"), or "Off" when registration is closed. */
export function lifePostRegistrationCount(post: LifePost, t: Translate) {
  if (!post.registrationEnabled) {
    return t("lifePage.registrationsOff");
  }
  const count = String(post.registrationSummary.registeredCount);
  const capacity = post.registrationSummary.capacity;
  return capacity === null
    ? t("lifePage.registrationsNoLimit").replace("{count}", count)
    : `${count}/${capacity}`;
}

/** "Updated {time}" in the admin's language. */
export function lifePostUpdatedLine(
  post: Pick<LifePost, "updatedAt">,
  t: Translate,
  locale: AppLocale
) {
  return t("lifePage.updated").replace(
    "{time}",
    formatAdminDateTime(post.updatedAt, locale)
  );
}

/** A post's status badge: published reads as done, review as waiting. */
export function lifePostStatusTone(status: LifePostStatus): AdminStatusTone {
  const tones: Record<LifePostStatus, AdminStatusTone> = {
    draft: "neutral",
    needs_review: "warning",
    published: "success",
    archived: "neutral"
  };
  return tones[status];
}

/** The publish checklist's badge. */
export function lifePostReadinessTone(ready: boolean): AdminStatusTone {
  return ready ? "success" : "warning";
}

export function lifePostIconLabel(iconName: string, t: Translate) {
  return lifeLabel(t, "icon", iconName);
}

/** A moment in the admin's language; blank when there is none. */
export function formatLifeDateTime(
  value: string | null | undefined,
  locale: AppLocale
) {
  return value ? formatAdminDateTime(value, locale) : "";
}

export function isoFromDatetimeLocal(value: string) {
  const clean = value.trim();
  return clean ? new Date(clean).toISOString() : null;
}

export function datetimeLocalFromIso(value: string | null | undefined) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function nullableTrimmed(value: string) {
  const clean = value.trim();
  return clean || null;
}
