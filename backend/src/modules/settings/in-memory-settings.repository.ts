import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";

import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  SettingChange,
  SettingsRepository,
  SettingWrite
} from "./settings.repository.js";
import { seedSettings } from "./settings_seed_data.js";

export class InMemorySettingsRepository implements SettingsRepository {
  private settings = new Map<string, AppSetting>(
    seedSettings.map((setting) => [setting.key, setting])
  );

  constructor(private readonly audit: AuditLogWriter) {}

  async list(query: AppSettingListQuery): Promise<AppSetting[]> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    return [...this.settings.values()]
      .filter((setting) => {
        if (query.category && setting.category !== query.category) {
          return false;
        }
        if (normalizedQuery) {
          return [
            setting.key,
            setting.category,
            setting.label,
            setting.description
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        }
        return true;
      })
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, query.limit);
  }

  async getByKey(key: string): Promise<AppSetting | null> {
    return this.settings.get(key) ?? null;
  }

  update(
    key: string,
    input: AppSettingUpdateRequest,
    audit?: AuditLogBuilder<SettingChange>
  ): Promise<AppSetting | null> {
    return this.change(key, () => ({ value: input.value, audit }));
  }

  async change(
    key: string,
    write: (before: AppSetting) => SettingWrite
  ): Promise<AppSetting | null> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const before = this.settings.get(key);
        if (!before) {
          return null;
        }
        const { value, audit } = write(before);
        const after: AppSetting = {
          ...before,
          value,
          updatedAt: new Date().toISOString()
        };
        this.settings.set(key, after);
        if (audit) {
          await writer.record(audit({ before, after }));
        }
        return after;
      },
      rememberEntries(this.settings, (_, settingKey) => settingKey === key)
    );
  }
}
