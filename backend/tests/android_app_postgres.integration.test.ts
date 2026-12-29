import { eq } from "drizzle-orm";
import { expect, it } from "vitest";

import { AndroidAppService } from "../src/modules/app-releases/android_app.service.js";
import { PostgresSettingsRepository } from "../src/modules/settings/postgres-settings.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { appSettings } from "../src/shared/db/schema/settings.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const key = "app.androidTest";
const apk = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(96)]);

it.skipIf(!testDatabaseUrl)(
  "offers a version, takes it back and offers the next in Postgres",
  async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const service = new AndroidAppService(
      new PostgresSettingsRepository(db),
      () => async (path) => `https://media.example.org/${path}`,
      (async () => new Response(null)) as unknown as typeof fetch
    );
    const publish = (name: string) =>
      service.publish({ name, content: apk }, null);
    try {
      // Nothing to take back is no change.
      await service.withdraw(null);
      await publish("walkwith-1.0.0-1.apk");
      expect((await service.current())!.version).toBe("1.0.0");

      await service.withdraw(null);
      expect(await service.current()).toBeNull();
      await expect(publish("walkwith-0.9.0-0.apk")).rejects.toMatchObject({
        code: "android_app_not_newer"
      });

      // Two at once: whichever ends last, the higher build stays.
      await Promise.allSettled([
        publish("walkwith-1.0.2-3.apk"),
        publish("walkwith-1.0.1-2.apk")
      ]);
      expect((await service.current())!.version).toBe("1.0.2");
      const audits = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.resourceId, key));
      expect(audits.length).toBeGreaterThanOrEqual(3);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, key));
      await db.delete(appSettings).where(eq(appSettings.key, key));
      await close();
    }
  }
);
