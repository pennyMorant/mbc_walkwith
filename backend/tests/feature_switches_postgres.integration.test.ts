import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { GivingCheckoutService } from "../src/modules/giving/giving_checkout.service.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createStripeGivingProvider } from "../src/modules/giving/stripe-giving.provider.js";
import { PostgresPrayerRepository } from "../src/modules/prayer/postgres-prayer.repository.js";
import { PrayerService } from "../src/modules/prayer/prayer.service.js";
import {
  FeatureSwitches,
  featureSwitchSettingKeys
} from "../src/modules/settings/feature_switches.js";
import { PostgresSettingsRepository } from "../src/modules/settings/postgres-settings.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { givingTransactions } from "../src/shared/db/schema/giving.js";
import { prayerRequests } from "../src/shared/db/schema/prayer.js";
import { appSettings } from "../src/shared/db/schema/settings.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const switchKeys = Object.values(featureSwitchSettingKeys);

/**
 * Other files' services read in-memory switches (`seedFeatureSwitches`), so
 * turning the stored switches off here refuses no other test's writes.
 */
describeIfDatabase("feature switches in Postgres", () => {
  it("reads the stored switch on every request and refuses writes while it is off", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const settings = new PostgresSettingsRepository(db);
    const switches = new FeatureSwitches(settings);
    const prayers = new PrayerService(new PostgresPrayerRepository(db), switches);
    const giving = new GivingCheckoutService(
      new PostgresGivingRepository(db),
      switches,
      settings,
      testConfig.publicWebOrigin,
      createStripeGivingProvider(testConfig)
    );
    const title = `Feature switch ${randomUUID()}`;
    const donorEmail = `switch-${randomUUID()}@example.com`;
    const submit = () =>
      prayers.create(
        {
          clientRequestId: randomUUID(),
          title,
          body: "Synthetic prayer text.",
          visibility: "private",
          submitterName: "Synthetic Guest"
        },
        null
      );
    const storedPrayers = () =>
      db.select().from(prayerRequests).where(eq(prayerRequests.title, title));
    const checkout = () =>
      giving.createCheckoutSession({
        amountCents: 2500,
        currency: "USD",
        donorName: "Synthetic Donor",
        donorEmail,
        donorAddress: ""
      });
    const storedGifts = () =>
      db
        .select()
        .from(givingTransactions)
        .where(eq(givingTransactions.donorEmail, donorEmail));

    try {
      // No stored row: the seed default, on.
      await db.delete(appSettings).where(inArray(appSettings.key, switchKeys));
      expect(await switches.isEnabled("prayer")).toBe(true);
      expect(await switches.isEnabled("giving")).toBe(true);

      await settings.update("features.prayerEnabled", { value: false });
      await settings.update("features.givingEnabled", { value: false });
      await expect(submit()).rejects.toMatchObject({
        code: "feature_disabled",
        evidence: { feature: "prayer" }
      });
      await expect(checkout()).rejects.toMatchObject({
        code: "feature_disabled",
        evidence: { feature: "giving" }
      });
      await expect(storedPrayers()).resolves.toEqual([]);
      await expect(storedGifts()).resolves.toEqual([]);

      // A value the admin API would refuse, stored some other way, is off.
      await db
        .update(appSettings)
        .set({ value: { enabled: true } })
        .where(eq(appSettings.key, "features.prayerEnabled"));
      expect(await switches.isEnabled("prayer")).toBe(false);

      await settings.update("features.prayerEnabled", { value: true });
      await settings.update("features.givingEnabled", { value: true });
      await submit();
      await checkout();
      expect(await storedPrayers()).toHaveLength(1);
      expect(await storedGifts()).toHaveLength(1);
    } finally {
      const ids = (await storedPrayers()).map((row) => row.id);
      if (ids.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
      }
      await db.delete(prayerRequests).where(eq(prayerRequests.title, title));
      await db
        .delete(givingTransactions)
        .where(eq(givingTransactions.donorEmail, donorEmail));
      await db.delete(appSettings).where(inArray(appSettings.key, switchKeys));
    }
  });
});
