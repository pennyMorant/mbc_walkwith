import { randomUUID } from "node:crypto";
import { createLocalSermonDraftRequestSchema } from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresSermonRepository } from "../src/modules/sermons/postgres-sermon.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { SermonService } from "../src/modules/sermons/sermon.service.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { sermons } from "../src/shared/db/schema/sermons.js";
import { openConnections } from "./client_request_test_helpers.js";
import { noSermonCovers } from "./sermon_cover_media.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("admin sermon draft submissions in Postgres", () => {
  it("creates one draft for a repeated or concurrent submission and audits it once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    // Drafts touch no audio: storage refuses every call.
    const storage = new SermonAudioStorageService({
      newStoragePath: () => "memory:unused",
      saveAudio: () => Promise.reject(new Error("not used")),
      deleteAudio: () => Promise.reject(new Error("not used")),
      readAudio: () => Promise.reject(new Error("not used"))
    });
    const service = new SermonService(
      new PostgresSermonRepository(db),
      storage,
      new SermonAudioCleanupService(
        new PostgresSermonAudioCleanupRepository(db),
        storage,
        new PostgresAuditRepository(db)
      ),
      noSermonCovers
    );
    const title = `Synthetic draft submission ${randomUUID()}`;
    const submit = (clientRequestId: string, sermonDate = "2026-07-12") =>
      service.createDraft(
        createLocalSermonDraftRequestSchema.parse({
          clientRequestId,
          title,
          speaker: "Synthetic Pastor",
          sermonDate,
          topics: ["Hope"],
          transcript: { text: "Synthetic manuscript.", source: "manual" }
        }),
        null
      );

    try {
      const repeatedId = randomUUID();
      const first = await submit(repeatedId);
      await expect(submit(repeatedId)).resolves.toEqual(first);

      // Copies of one submission in flight at once wait on the submission
      // lock, and each later one finds the first's draft.
      const concurrentId = randomUUID();
      await openConnections(db, 6);
      const [left, ...others] = await Promise.all(
        Array.from({ length: 6 }, () => submit(concurrentId))
      );
      expect(others).toEqual(others.map(() => left));

      await expect(submit(repeatedId, "2026-07-19")).rejects.toMatchObject({
        code: "idempotency_conflict",
        statusCode: 409,
        evidence: { sermonId: first.id }
      });
      const rows = await db
        .select({ id: sermons.id })
        .from(sermons)
        .where(eq(sermons.title, title));
      expect(rows.map((row) => row.id).sort()).toEqual(
        [first.id, left!.id].sort()
      );
      const audits = await db
        .select({ resourceId: auditLogs.resourceId })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "sermon.create_local_draft"),
            inArray(auditLogs.resourceId, [first.id, left!.id])
          )
        );
      expect(audits.map((row) => row.resourceId).sort()).toEqual(
        [first.id, left!.id].sort()
      );
    } finally {
      const ids = (
        await db
          .select({ id: sermons.id })
          .from(sermons)
          .where(eq(sermons.title, title))
      ).map((row) => row.id);
      if (ids.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
        await db.delete(sermons).where(inArray(sermons.id, ids));
      }
    }
  });
});
