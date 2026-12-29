import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresSettingsRepository } from "../src/modules/settings/postgres-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { appSettings } from "../src/shared/db/schema/settings.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

// A seeded setting no other Postgres test writes.
const seededKey = "legal.termsOfUseUrl";
const firstUrl = "https://example.com/first";
const secondUrl = "https://example.com/second";

describeIfDatabase("setting audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function withSettings(
    run: (fixture: {
      service: SettingsService;
      actor: string;
      storedKey: string;
      audits: (key: string) => Promise<{ before: unknown; after: unknown }[]>;
    }) => Promise<void>
  ) {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const actor = randomUUID();
    const storedKey = `synthetic.${randomUUID()}`;
    const keys = [seededKey, storedKey];
    await db.delete(appSettings).where(inArray(appSettings.key, keys));
    await db.insert(appSettings).values({
      key: storedKey,
      category: "synthetic",
      label: "Synthetic",
      value: "stored"
    });
    try {
      await run({
        service: new SettingsService(new PostgresSettingsRepository(db), {
          async assertPublicImageReference() {}
        }),
        actor,
        storedKey,
        audits: async (key) => {
          const rows = await db
            .select()
            .from(auditLogs)
            .where(
              and(
                eq(auditLogs.actorUserId, actor),
                eq(auditLogs.action, "setting.update"),
                eq(auditLogs.resourceId, key)
              )
            )
            .orderBy(auditLogs.createdAt);
          return rows.map((row) => ({
            before: (row.beforeJson as { value: unknown }).value,
            after: (row.afterJson as { value: unknown }).value
          }));
        }
      });
    } finally {
      await db.delete(appSettings).where(inArray(appSettings.key, keys));
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actor));
      await close();
    }
  }

  it("rolls a change back with its failed audit and audits the retry once", () =>
    withSettings(async ({ service, actor, storedKey, audits }) => {
      for (const [key, before] of [
        [seededKey, ""],
        [storedKey, "stored"]
      ] as const) {
        const change = () =>
          service.updateByAdmin(key, { value: firstUrl }, actor);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "recordAll"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(change()).rejects.toThrow("audit store unavailable");
        expect((await service.getByKey(key))?.value).toBe(before);
        expect(await audits(key)).toEqual([]);

        await change();
        expect((await service.getByKey(key))?.value).toBe(firstUrl);
        expect(await audits(key)).toEqual([{ before, after: firstUrl }]);
      }
    }));

  // The church's phone came back as a number, and no page showed it.
  it("reads a text of digits back as text", () =>
    withSettings(async ({ service, actor, storedKey }) => {
      for (const value of ["5555550100", "true", "", 7, false, { a: ["1"] }]) {
        await service.updateByAdmin(storedKey, { value }, actor);
        expect((await service.getByKey(storedKey))?.value).toEqual(value);
      }
    }));

  it("audits concurrent first changes one after the other", () =>
    withSettings(async ({ service, actor, audits }) => {
      await Promise.all(
        [firstUrl, secondUrl].map((value) =>
          service.updateByAdmin(seededKey, { value }, actor)
        )
      );
      const rows = await audits(seededKey);
      expect(rows).toHaveLength(2);
      expect(rows[0]!.before).toBe("");
      expect(rows[1]!.before).toBe(rows[0]!.after);
      expect((await service.getByKey(seededKey))?.value).toBe(rows[1]!.after);
    }));

  it("audits nothing for a setting that does not exist", () =>
    withSettings(async ({ service, actor, audits }) => {
      const key = `synthetic.${randomUUID()}`;
      await expect(
        service.updateByAdmin(key, { value: true }, actor)
      ).resolves.toBeNull();
      expect(await audits(key)).toEqual([]);
    }));
});
