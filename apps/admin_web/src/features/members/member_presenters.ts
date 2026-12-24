import {
  memberProfileSchema,
  memberRoleSchema,
  memberStatusSchema,
  type MemberRole,
  type MemberStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export const memberStatuses = memberStatusSchema.options;
export const memberRoles = memberRoleSchema.options;
export const memberAppLocales = memberProfileSchema.shape.appLocale.removeDefault().options;

export function memberStatusLabel(t: Translate, status: MemberStatus) {
  return codeLabel(t, "memberLabel.status", status);
}

/** The member's church roles, translated, in the order the API lists them. */
export function memberRolesLabel(t: Translate, roles: readonly MemberRole[]) {
  return roles.map((role) => codeLabel(t, "memberLabel.role", role)).join(", ");
}

/** "简体中文" for zh-Hans in a Chinese admin, "Simplified Chinese" in English. */
export function memberLanguageLabel(t: Translate, appLocale: string) {
  return codeLabel(t, "locale", appLocale);
}

export function memberStatusItems(t: Translate, allTitle?: string) {
  return codeLabelItems(t, "memberLabel.status", memberStatuses, allTitle);
}

export function memberRoleItems(t: Translate) {
  return codeLabelItems(t, "memberLabel.role", memberRoles);
}

export function memberLanguageItems(t: Translate) {
  return codeLabelItems(t, "locale", memberAppLocales);
}

/**
 * The member's fellowship group by name. `groupNames` is null while the
 * names load, which shows nothing rather than the group's id; a group the
 * list does not hold (removed, or past the first page) says so.
 */
export function memberGroupLabel(
  t: Translate,
  groupId: string | null,
  groupNames: ReadonlyMap<string, string> | null
) {
  if (!groupId) return t("members.noGroup");
  if (!groupNames) return "";
  return groupNames.get(groupId) ?? t("members.groupNotListed");
}

/**
 * The fellowship group choices: "No group", then the groups by name. A
 * current group the list does not hold stays selectable under "Group not
 * found", so the picker never shows its id.
 */
export function memberGroupItems(
  t: Translate,
  groupOptions: ReadonlyArray<{ title: string; value: string }>,
  currentGroupId: string
) {
  const items = [{ title: t("members.noGroup"), value: "" }, ...groupOptions];
  if (currentGroupId && !groupOptions.some((group) => group.value === currentGroupId)) {
    items.push({ title: t("members.groupNotListed"), value: currentGroupId });
  }
  return items;
}

export function memberStatusTone(status: MemberStatus): AdminStatusTone {
  if (status === "active") return "success";
  if (status === "inactive") return "neutral";
  if (status === "pending") return "warning";
  return "danger";
}
