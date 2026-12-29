import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { PostgresChurchDirectoryRepository } from "../src/modules/church-directory/postgres_church_directory.repository.js";
import { PostgresMediaCleanupRepository } from "../src/modules/media/postgres_media_cleanup.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { churchDirectoryHouseholds } from "../src/shared/db/schema/church_directory.js";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.runIf(databaseUrl)("a directory photo in Postgres", () => {
  it("is not deleted while it is in use, though its upload looked failed", async () => {
    const { db, close } = createManagedDb(databaseUrl!);
    const directory = new PostgresChurchDirectoryRepository(db);
    const cleanup = new PostgresMediaCleanupRepository(db);
    const householdId = randomUUID();
    const audit = () => ({
      actorUserId: null,
      action: "directory_household.photo",
      resourceType: "directory_household",
      resourceId: householdId
    });
    try {
      const person = {
        id: null,
        nameZh: "陈",
        nameEn: "",
        isChild: false,
        isShown: false,
        phone: "",
        email: "",
        showsPhone: true,
        showsEmail: true
      };
      await directory.save(householdId, { city: "", people: [person] }, 0, audit);
      const id = randomUUID();
      const storageKey = `local:${id}.jpg`;
      const upload = { mediaAssetId: id, storageKey, reason: "unbound_upload" as const };
      const task = await cleanup.schedule(upload, new Date());
      await directory.savePhoto(
        { id, householdId, personId: null, storageKey, mimeType: "image/jpeg" },
        task!.id,
        audit
      );
      // The answer to the commit was lost, so the upload gives its object up.
      await cleanup.restart(upload, new Date());
      await expect(
        cleanup.claim({ key: storageKey, reason: "unbound_upload" }, new Date())
      ).resolves.toBeNull();
    } finally {
      await db.delete(churchDirectoryHouseholds).where(eq(churchDirectoryHouseholds.id, householdId));
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, householdId));
      await close();
    }
  });
});
