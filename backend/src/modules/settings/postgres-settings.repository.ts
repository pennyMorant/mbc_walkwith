import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";
import { and, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb, AppTransaction } from "../../shared/db/client.js";
import { appSettings } from "../../shared/db/schema/settings.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  SettingChange,
  SettingsRepository,
  SettingWrite
} from "./settings.repository.js";
import { seedSettingByKey, seedSettings } from "./settings_seed_data.js";

export class PostgresSettingsRepository implements SettingsRepository {
  constructor(private readonly db: AppDb) {}

  async list(query: AppSettingListQuery): Promise<AppSetting[]> {
    const filters = [
      query.category ? eq(appSettings.category, query.category) : undefined,
      query.query
        ? or(
            containsText(appSettings.key, query.query),
            containsText(appSettings.category, query.query),
            containsText(appSettings.label, query.query),
            containsText(appSettings.description, query.query)
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(appSettings)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(appSettings.key)
      .limit(query.limit + seedSettings.length);
    return mergeSeedSettings(rows.map(settingFromRow), query);
  }

  async getByKey(key: string): Promise<AppSetting | null> {
    const [row] = await this.db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    return row ? settingFromRow(row) : (seedSettingByKey.get(key) ?? null);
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
    return this.db.transaction(async (transaction) => {
      const stored = await storeSetting(transaction, key, write);
      if (!stored) {
        return null;
      }
      const { change, audit } = stored;
      if (audit) {
        await new PostgresAuditRepository(transaction).record(audit(change));
      }
      return change.after;
    });
  }
}

// A setting never changed before has no row, only its seed: the first change
// inserts one. When another first change inserts it meanwhile, this one waits
// for that and then changes the row it left.
async function storeSetting(
  transaction: AppTransaction,
  key: string,
  write: (before: AppSetting) => SettingWrite
): Promise<{ change: SettingChange; audit: SettingWrite["audit"] } | null> {
  const stored = await updateStoredSetting(transaction, key, write);
  const seed = seedSettingByKey.get(key);
  if (stored || !seed) {
    return stored;
  }
  const { value, audit } = write(seed);
  const [inserted] = await transaction
    .insert(appSettings)
    .values({
      key,
      category: seed.category,
      label: seed.label,
      description: seed.description,
      value,
      updatedAt: new Date()
    })
    .onConflictDoNothing({ target: appSettings.key })
    .returning();
  return inserted
    ? { change: { before: seed, after: settingFromRow(inserted) }, audit }
    : updateStoredSetting(transaction, key, write);
}

async function updateStoredSetting(
  transaction: AppTransaction,
  key: string,
  write: (before: AppSetting) => SettingWrite
) {
  const [row] = await transaction
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .for("update");
  if (!row) {
    return null;
  }
  const before = settingFromRow(row);
  const { value, audit } = write(before);
  const [after] = await transaction
    .update(appSettings)
    .set({ value, updatedAt: new Date() })
    .where(eq(appSettings.key, key))
    .returning();
  return { change: { before, after: settingFromRow(after!) }, audit };
}

type AppSettingRow = typeof appSettings.$inferSelect;

function settingFromRow(row: AppSettingRow): AppSetting {
  return {
    key: row.key,
    category: row.category,
    label: row.label,
    description: row.description,
    value: row.value,
    updatedAt: row.updatedAt.toISOString()
  };
}

function mergeSeedSettings(
  rows: AppSetting[],
  query: AppSettingListQuery
): AppSetting[] {
  const merged = new Map(rows.map((setting) => [setting.key, setting]));
  for (const setting of seedSettings) {
    if (!merged.has(setting.key) && settingMatchesQuery(setting, query)) {
      merged.set(setting.key, setting);
    }
  }
  return [...merged.values()]
    .filter((setting) => settingMatchesQuery(setting, query))
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(0, query.limit);
}

function settingMatchesQuery(setting: AppSetting, query: AppSettingListQuery) {
  if (query.category && setting.category !== query.category) {
    return false;
  }
  const normalizedQuery = query.query?.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }
  return [setting.key, setting.category, setting.label, setting.description]
    .join(" ")
    .toLowerCase()
    .includes(normalizedQuery);
}
