import { randomUUID } from "node:crypto";
import {
  localSermonPackageRequestSchema,
  type Sermon
} from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresSermonRepository } from "../src/modules/sermons/postgres-sermon.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { SermonService } from "../src/modules/sermons/sermon.service.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  sermonAudioCleanupTasks,
  sermons
} from "../src/shared/db/schema/sermons.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  service: SermonService;
  cleanupService: SermonAudioCleanupService;
  storage: FakeStorage;
  title: string;
  // The admin submission that creates the draft; a retry sends it again.
  draftRequestId: string;
  // The sermon the change is made to, when it exists beforehand.
  sermon: Sermon | null;
  cleanupTaskId: string | null;
};

// Objects stored and not deleted, by storage path.
type FakeStorage = { objects: Set<string>; failNextDelete: boolean };

type State = {
  sermons: string[];
  cleanups: string[];
  objects: number;
};

const context = (sermon: Sermon) => ({
  canPublish: true,
  expectedRevision: sermon.revision,
  actorUserId: null
});

const reviewedContent = {
  transcript: {
    text: "Reviewed synthetic transcript.",
    source: "manual_review",
    updatedAt: null
  },
  outline: [{ title: "Opening", startSeconds: 0, summary: "Opening." }],
  references: [
    {
      reference: "Romans 8:28",
      verseId: "rom.8.28",
      note: "Main text",
      startSeconds: 10
    }
  ]
};

async function createDraft(fixture: Fixture) {
  fixture.sermon = await fixture.service.createDraft(
    {
      clientRequestId: fixture.draftRequestId,
      title: fixture.title,
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12"
    },
    null
  );
}

async function attachAudio(fixture: Fixture, fileName: string) {
  return fixture.service.attachAudio(
    fixture.sermon!.id,
    { buffer: Buffer.from(fileName), fileName, mimeType: "audio/mpeg" },
    context(fixture.sermon!)
  );
}

async function withAudio(fixture: Fixture, fileName = "prepared.mp3") {
  await createDraft(fixture);
  fixture.sermon = await attachAudio(fixture, fileName);
}

async function publishable(fixture: Fixture) {
  await withAudio(fixture);
  fixture.sermon = await fixture.service.update(
    fixture.sermon!.id,
    { ...reviewedContent, status: "needs_review" },
    context(fixture.sermon!)
  );
}

async function failedReplacementCleanup(fixture: Fixture) {
  await withAudio(fixture, "first.mp3");
  fixture.storage.failNextDelete = true;
  fixture.sermon = await attachAudio(fixture, "second.mp3");
  const { items: tasks } = await fixture.cleanupService.list({ limit: 50 });
  fixture.cleanupTaskId = tasks.find(
    (task) => task.sermonId === fixture.sermon!.id
  )!.id;
}

const empty: State = { sermons: [], cleanups: [], objects: 0 };

/**
 * A sermon change and its audit row commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once. Object storage stays outside the transaction: an
 * upload whose binding rolled back deletes the object it stored, and a
 * cleanup retry's deletion is repeated by the retry.
 */
const sermonChanges: {
  change: string;
  action: string;
  prepare: (fixture: Fixture) => Promise<unknown>;
  run: (fixture: Fixture) => Promise<unknown>;
  before: State;
  after: State;
}[] = [
  {
    change: "a draft",
    action: "sermon.create_local_draft",
    prepare: async () => undefined,
    run: createDraft,
    before: empty,
    after: { ...empty, sermons: ["draft r0 audio:missing"] }
  },
  {
    change: "an edit",
    action: "sermon.update",
    prepare: createDraft,
    run: ({ service, sermon }) =>
      service.update(sermon!.id, { summary: "Edited." }, context(sermon!)),
    before: { ...empty, sermons: ["draft r0 audio:missing"] },
    after: { ...empty, sermons: ["draft r1 audio:missing"] }
  },
  {
    change: "an edit that publishes",
    action: "sermon.publish",
    prepare: publishable,
    run: ({ service, sermon }) =>
      service.update(sermon!.id, { status: "published" }, context(sermon!)),
    before: { ...empty, sermons: ["needs_review r2 audio:ready"], objects: 1 },
    after: { ...empty, sermons: ["published r3 audio:ready"], objects: 1 }
  },
  {
    change: "a publish",
    action: "sermon.publish",
    prepare: publishable,
    run: ({ service, sermon }) => service.publish(sermon!.id, context(sermon!)),
    before: { ...empty, sermons: ["needs_review r2 audio:ready"], objects: 1 },
    after: { ...empty, sermons: ["published r3 audio:ready"], objects: 1 }
  },
  {
    change: "a local package",
    action: "sermon.import_local_package",
    prepare: createDraft,
    run: ({ service, sermon }) =>
      service.importLocalPackage(
        sermon!.id,
        localSermonPackageRequestSchema.parse({
          ...reviewedContent,
          submitForReview: true
        }),
        context(sermon!)
      ),
    before: { ...empty, sermons: ["draft r0 audio:missing"] },
    after: { ...empty, sermons: ["needs_review r1 audio:missing"] }
  },
  ...(
    [
      ["needs_review", "sermon.submit_review"],
      ["draft", "sermon.return_draft"],
      ["failed", "sermon.mark_failed"]
    ] as const
  ).map(([status, action]) => ({
    change: `a change to ${status}`,
    action,
    prepare: async (fixture: Fixture) => {
      await createDraft(fixture);
      fixture.sermon = await fixture.service.update(
        fixture.sermon!.id,
        { summary: "Prepared." },
        context(fixture.sermon!)
      );
    },
    run: ({ service, sermon }: Fixture) =>
      service.changeStatus(sermon!.id, status, context(sermon!)),
    before: { ...empty, sermons: ["draft r1 audio:missing"] },
    after: { ...empty, sermons: [`${status} r2 audio:missing`] }
  })),
  {
    change: "an archive",
    action: "sermon.archive",
    prepare: createDraft,
    run: ({ service, sermon }) => service.archive(sermon!.id, context(sermon!)),
    before: { ...empty, sermons: ["draft r0 audio:missing"] },
    after: { ...empty, sermons: ["archived r1 audio:missing"] }
  },
  {
    change: "a delete",
    action: "sermon.delete",
    prepare: withAudio,
    run: ({ service, sermon }) => service.delete(sermon!.id, context(sermon!)),
    before: { ...empty, sermons: ["draft r1 audio:ready"], objects: 1 },
    after: { ...empty, cleanups: ["sermon_deleted:succeeded:1"] }
  },
  {
    change: "an audio upload",
    action: "sermon.upload_audio",
    prepare: createDraft,
    run: (fixture) => attachAudio(fixture, "upload.mp3"),
    before: {
      sermons: ["draft r0 audio:missing"],
      cleanups: ["unbound_upload:succeeded:1"],
      objects: 0
    },
    after: {
      sermons: ["draft r1 audio:ready"],
      cleanups: ["unbound_upload:succeeded:1"],
      objects: 1
    }
  },
  {
    change: "an audio removal",
    action: "sermon.remove_audio",
    prepare: withAudio,
    run: ({ service, sermon }) =>
      service.removeAudio(sermon!.id, context(sermon!)),
    before: { ...empty, sermons: ["draft r1 audio:ready"], objects: 1 },
    after: {
      sermons: ["draft r2 audio:missing"],
      cleanups: ["audio_removed:succeeded:1"],
      objects: 0
    }
  },
  {
    change: "an audio cleanup retry",
    action: "sermon.audio_cleanup.retry",
    prepare: failedReplacementCleanup,
    run: ({ cleanupService, cleanupTaskId }) =>
      cleanupService.retry(cleanupTaskId!, null),
    // The first attempt's deletion is not undone: deleting is idempotent.
    before: {
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:failed:1"],
      objects: 1
    },
    after: {
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:succeeded:2"],
      objects: 1
    }
  }
];

describeIfDatabase("sermon audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(sermonChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, prepare, run, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const fake: FakeStorage = { objects: new Set(), failNextDelete: false };
      const storage = new SermonAudioStorageService({
        saveAudio: async (input) => {
          const storagePath = `memory:${input.sermonId}/${randomUUID()}`;
          fake.objects.add(storagePath);
          return {
            storagePath,
            url: `/v1/sermons/${input.sermonId}/audio`,
            fileName: input.fileName,
            mimeType: input.mimeType,
            sizeBytes: input.buffer.length,
            uploadedAt: new Date()
          };
        },
        deleteAudio: async (storagePath) => {
          if (fake.failNextDelete) {
            fake.failNextDelete = false;
            throw new Error("storage unavailable");
          }
          fake.objects.delete(storagePath ?? "");
        },
        readAudio: () => Promise.reject(new Error("not used"))
      });
      const cleanupService = new SermonAudioCleanupService(
        new PostgresSermonAudioCleanupRepository(db),
        storage,
        new PostgresAuditRepository(db)
      );
      const fixture: Fixture = {
        service: new SermonService(
          new PostgresSermonRepository(db),
          storage,
          cleanupService
        ),
        cleanupService,
        storage: fake,
        title: `Audit atomicity ${randomUUID()}`,
        draftRequestId: randomUUID(),
        sermon: null,
        cleanupTaskId: null
      };
      const sermonIds = async () => [
        ...new Set([
          ...(
            await db
              .select({ id: sermons.id })
              .from(sermons)
              .where(eq(sermons.title, fixture.title))
          ).map((row) => row.id),
          ...(fixture.sermon ? [fixture.sermon.id] : [])
        ])
      ];
      const cleanups = async () => {
        const ids = await sermonIds();
        return ids.length === 0
          ? []
          : db
              .select()
              .from(sermonAudioCleanupTasks)
              .where(inArray(sermonAudioCleanupTasks.sermonId, ids));
      };
      const state = async (): Promise<State> => ({
        sermons: (
          await db.select().from(sermons).where(eq(sermons.title, fixture.title))
        ).map(
          (row) => `${row.status} r${row.revision} audio:${row.audioStatus}`
        ),
        cleanups: (await cleanups()).map(
          (task) => `${task.reason}:${task.status}:${task.attempts}`
        ),
        objects: fake.objects.size
      });
      const resourceIds = async () => [
        ...(await sermonIds()),
        ...(await cleanups()).map((task) => task.id)
      ];
      const auditActions = async () => {
        const ids = await resourceIds();
        return ids.length === 0
          ? []
          : (
              await db
                .select({ action: auditLogs.action })
                .from(auditLogs)
                .where(
                  and(
                    eq(auditLogs.action, action),
                    inArray(auditLogs.resourceId, ids)
                  )
                )
            ).map((row) => row.action);
      };

      try {
        await prepare(fixture);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        await expect(auditActions()).resolves.toEqual([]);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        await expect(auditActions()).resolves.toEqual([action]);
      } finally {
        const ids = await resourceIds();
        if (ids.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
        }
        const sermonIdList = await sermonIds();
        if (sermonIdList.length > 0) {
          await db
            .delete(sermonAudioCleanupTasks)
            .where(inArray(sermonAudioCleanupTasks.sermonId, sermonIdList));
          await db.delete(sermons).where(inArray(sermons.id, sermonIdList));
        }
      }
    }
  );
});
