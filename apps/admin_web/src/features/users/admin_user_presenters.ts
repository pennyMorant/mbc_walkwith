import type { AdminRole, AdminUserStatus } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

export const adminUserStatuses = ["active", "disabled"] as const satisfies readonly AdminUserStatus[];

export function adminRoleLabel(t: Translate, role: AdminRole) {
  return codeLabel(t, "adminUserLabel.role", role);
}

export function adminUserStatusLabel(t: Translate, status: AdminUserStatus) {
  return codeLabel(t, "adminUserLabel.status", status);
}

export function adminRoleSelectItems(t: Translate, roles: readonly AdminRole[]) {
  return codeLabelItems(t, "adminUserLabel.role", roles);
}

export function adminUserStatusItems(t: Translate) {
  return codeLabelItems(t, "adminUserLabel.status", adminUserStatuses);
}
