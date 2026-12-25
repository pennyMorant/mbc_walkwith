import type { AuditLogInput } from "../audit/audit.repository.js";
import type { SettingChange } from "./settings.repository.js";

/** The audit row for an admin's setting change; written in its transaction. */
export function settingUpdateAudit(
  actorUserId: string | null,
  { before, after }: SettingChange
): AuditLogInput {
  return {
    actorUserId,
    action: "setting.update",
    resourceType: "setting",
    resourceId: after.key,
    beforeJson: before,
    afterJson: after
  };
}
