import { inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import type { MediaService } from "../src/modules/media/media.service.js";
import { getPublicLandingContent } from "../src/modules/public/public_landing_content.js";
import { churchContactSettingKeys } from "../src/modules/settings/church_contact_settings.js";
import { PostgresSettingsRepository } from "../src/modules/settings/postgres-settings.repository.js";
import { SettingsService } from "../src/modules/settings/settings.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { appSettings } from "../src/shared/db/schema/settings.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const keys = [
  ...Object.values(churchContactSettingKeys),
  "publicLanding.contact",
  "publicLanding.schedule"
];

// The landing reads no media here; church facts carry no images.
const noMedia = {
  findPublicByIds: async () => new Map()
} as unknown as MediaService;

describeIfDatabase("public landing church facts in Postgres", () => {
  it("derives the site's contact details from the stored church profile", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const settings = new SettingsService(new PostgresSettingsRepository(db), {
      assertPublicImageReference: async () => undefined
    });

    try {
      await db.delete(appSettings).where(inArray(appSettings.key, keys));
      const seeded = await getPublicLandingContent(settings, noMedia, "en");
      expect(seeded.contact.address).toBe("");
      expect(seeded.contact.links).toEqual([]);
      expect(seeded.service.actions).toEqual([]);

      await settings.update("church.address", { value: " Example Hall " });
      await settings.update("church.mapUrl", {
        value: "https://maps.example.org/?q=example-hall"
      });
      await settings.update("church.contactEmail", {
        value: "office@example.org"
      });
      await expect(
        settings.update("church.contactPhone", { value: "not a number" })
      ).rejects.toMatchObject({ code: "setting_value_invalid" });
      // Left from when the website's texts were settings: kept, and unused.
      await db.insert(appSettings).values([
        {
          key: "publicLanding.contact",
          category: "public_landing",
          label: "Footer",
          description: "",
          value: { title: "Old footer" }
        },
        {
          key: "publicLanding.schedule",
          category: "public_landing",
          label: "Schedule",
          description: "",
          value: {
            title: "Old heading",
            items: [
              { id: "study", title: "Study", dayLabel: "Fri", timeLabel: "7 PM", location: "" }
            ]
          }
        }
      ]);
      expect(await settings.update("publicLanding.contact", { value: {} })).toBeNull();
      expect(
        (await settings.list({ category: "public_landing", limit: 200 })).map(({ key }) => key)
      ).not.toContain("publicLanding.contact");

      const landing = await getPublicLandingContent(settings, noMedia, "zh-Hans");
      expect(landing.schedule).toEqual({
        items: [expect.objectContaining({ id: "study", sort: 0 })]
      });
      expect(landing.service.facts).toEqual([]);
      expect(landing.service.actions.map((action) => action.title)).toEqual([
        "查看地图"
      ]);
      expect(landing.contact.address).toBe("Example Hall");
      expect(landing.contact.links.map((link) => link.id)).toEqual([
        "church-email"
      ]);
    } finally {
      await db.delete(appSettings).where(inArray(appSettings.key, keys));
    }
  });

  it("reports the missing church facts from stored and seeded settings", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const settings = new SettingsService(new PostgresSettingsRepository(db), {
      assertPublicImageReference: async () => undefined
    });
    const completeFor = async () =>
      (await settings.completeness())
        .filter((item) => item.complete)
        .map((item) => item.check);

    try {
      await db.delete(appSettings).where(inArray(appSettings.key, keys));
      expect(await completeFor()).not.toContain("church_address");

      await settings.update("church.address", { value: "Example Hall" });
      await settings.update("church.contactPhone", { value: "555-0100" });
      expect(await completeFor()).toEqual(
        expect.arrayContaining(["church_address", "church_contact"])
      );
      const contact = (await settings.completeness()).find(
        (item) => item.check === "church_contact"
      );
      expect(contact?.setting.value).toBe("555-0100");
    } finally {
      await db.delete(appSettings).where(inArray(appSettings.key, keys));
    }
  });
});
