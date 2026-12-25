import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";
import { and, eq, ilike, or } from "drizzle-orm";

import type { AppDb, AppTransaction } from "../../shared/db/client.js";
import { appSettings } from "../../shared/db/schema/settings.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  SettingChange,
  SettingsRepository
} from "./settings.repository.js";
import { seedSettingByKey, seedSettings } from "./settings_seed_data.js";

export class PostgresSettingsRepository implements SettingsRepository {
  constructor(private readonly db: AppDb) {}

  async list(query: AppSettingListQuery): Promise<AppSetting[]> {
    const filters = [
      query.category ? eq(appSettings.category, query.category) : undefined,
      query.query
        ? or(
            ilike(appSettings.key, `%${query.query}%`),
            ilike(appSettings.category, `%${query.query}%`),
            ilike(appSettings.label, `%${query.query}%`),
            ilike(appSettings.description, `%${query.query}%`)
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

  async update(
    key: string,
    input: AppSettingUpdateRequest,
    audit?: AuditLogBuilder<SettingChange>
  ): Promise<AppSetting | null> {
    return this.db.transaction(async (transaction) => {
      const change = await storeSetting(transaction, key, input);
      if (!change) {
        return null;
      }
      if (audit) {
        await new PostgresAuditRepository(transaction).record(audit(change));
      }
      return change.after;
    });
  }
}

// The first change of a seeded setting inserts its row. A concurrent first
// change waits for that insert and then updates the row it left.
async function storeSetting(
  transaction: AppTransaction,
  key: string,
  input: AppSettingUpdateRequest
): Promise<SettingChange | null> {
  const stored = { value: input.value, updatedAt: new Date() };
  const seed = seedSettingByKey.get(key);
  if (seed) {
    const [inserted] = await transaction
      .insert(appSettings)
      .values({
        key,
        category: seed.category,
        label: seed.label,
        description: seed.description,
        ...stored
      })
      .onConflictDoNothing({ target: appSettings.key })
      .returning();
    if (inserted) {
      return { before: seed, after: settingFromRow(inserted) };
    }
  }
  const [before] = await transaction
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .for("update");
  if (!before) {
    return null;
  }
  const [after] = await transaction
    .update(appSettings)
    .set(stored)
    .where(eq(appSettings.key, key))
    .returning();
  return { before: settingFromRow(before), after: settingFromRow(after!) };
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
