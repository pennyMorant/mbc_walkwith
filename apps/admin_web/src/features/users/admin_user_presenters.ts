import type { AdminRole, AdminUserStatus } from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

import type { AdminUserEditStatus } from "./admin_user_workspace_models";

/** The statuses an owner chooses from. */
export const adminUserStatuses = ["active", "disabled"] as const satisfies readonly AdminUserEditStatus[];

export function adminRoleLabel(t: Translate, role: AdminRole) {
  return codeLabel(t, "adminUserLabel.role", role);
}

export function adminUserStatusLabel(t: Translate, status: AdminUserStatus) {
  return codeLabel(t, "adminUserLabel.status", status);
}

/** One that waits asks for attention; a disabled one stays quiet. */
export function adminUserStatusTone(status: AdminUserStatus): AdminStatusTone {
  if (status === "pending") return "warning";
  return status === "active" ? "success" : "neutral";
}

export function adminRoleSelectItems(t: Translate, roles: readonly AdminRole[]) {
  return codeLabelItems(t, "adminUserLabel.role", roles);
}

export function adminUserStatusItems(t: Translate) {
  return codeLabelItems(t, "adminUserLabel.status", adminUserStatuses);
}
