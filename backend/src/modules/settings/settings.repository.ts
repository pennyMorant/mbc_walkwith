import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

/** A stored change; before is the setting's seed when none was stored. */
export type SettingChange = { before: AppSetting; after: AppSetting };

/** The value a setting gets, and the audit row recorded with it. */
export type SettingWrite = {
  value: unknown;
  audit?: AuditLogBuilder<SettingChange> | undefined;
};

export interface SettingsRepository {
  list(query: AppSettingListQuery): Promise<AppSetting[]>;
  getByKey(key: string): Promise<AppSetting | null>;
  // The audit row is recorded in the change's transaction.
  update(
    key: string,
    input: AppSettingUpdateRequest,
    audit?: AuditLogBuilder<SettingChange>
  ): Promise<AppSetting | null>;
  /**
   * Like update, for a value built on the stored one: write gets the setting
   * as it is while no one else can change it. It may run twice; the last run
   * counts. When it throws, nothing is stored.
   */
  change(
    key: string,
    write: (before: AppSetting) => SettingWrite
  ): Promise<AppSetting | null>;
}
