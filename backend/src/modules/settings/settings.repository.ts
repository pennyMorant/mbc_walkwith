import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

/** A stored change; before is the setting's seed when none was stored. */
export type SettingChange = { before: AppSetting; after: AppSetting };

export interface SettingsRepository {
  list(query: AppSettingListQuery): Promise<AppSetting[]>;
  getByKey(key: string): Promise<AppSetting | null>;
  // The audit row is recorded in the change's transaction.
  update(
    key: string,
    input: AppSettingUpdateRequest,
    audit?: AuditLogBuilder<SettingChange>
  ): Promise<AppSetting | null>;
}
