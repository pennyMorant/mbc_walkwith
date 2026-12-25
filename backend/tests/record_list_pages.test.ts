import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  adminBibleVerseNoteListQuerySchema,
  bibleVerseNoteListQuerySchema,
  givingStatementListQuerySchema,
  givingTransactionListQuerySchema,
  mediaAssetListQuerySchema,
  mediaCleanupListQuerySchema,
  memberGivingStatementListQuerySchema,
  memberGivingTransactionListQuerySchema,
  paymentProviderEventListQuerySchema,
  readingPlanAssignmentListQuerySchema,
  readingPlanListQuerySchema,
  sermonAudioCleanupListQuerySchema,
  sermonDiscussionGuideListQuerySchema,
  sermonDiscussionResponseListQuerySchema
} from "@mbc/api-contracts";
import { inArray } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/in-memory-bible-verse-note.repository.js";
import { PostgresBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/postgres-bible-verse-note.repository.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { InMemoryMediaRepository } from "../src/modules/media/in-memory-media.repository.js";
import { InMemoryMediaCleanupRepository } from "../src/modules/media/in_memory_media_cleanup.repository.js";
import { PostgresMediaRepository } from "../src/modules/media/postgres-media.repository.js";
import { PostgresMediaCleanupRepository } from "../src/modules/media/postgres_media_cleanup.repository.js";
import { InMemoryReadingPlanRepository } from "../src/modules/reading-plans/in-memory-reading-plan.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { InMemorySermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/in-memory-sermon-discussion-guide.repository.js";
import { PostgresSermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { InMemorySermonAudioCleanupRepository } from "../src/modules/sermons/in_memory_sermon_audio_cleanup.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import type { BibleVerseNoteRepository } from "../src/modules/bible-verse-notes/bible-verse-note.repository.js";
import type { SermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/sermon-discussion-guide.repository.js";
import type { ReadingPlanRepository } from "../src/modules/reading-plans/reading-plan.repository.js";
import type { MediaCleanupRepository } from "../src/modules/media/media_cleanup.repository.js";
import type { SermonAudioCleanupRepository } from "../src/modules/sermons/sermon_audio_cleanup.repository.js";
import type { MediaRepository } from "../src/modules/media/media.repository.js";
import { createManagedDb, type AppDb } from "../src/shared/db/client.js";
import { bibleVerseNotes } from "../src/shared/db/schema/bible_verse_notes.js";
import {
  annualStatements,
  givingTransactions,
  paymentProviderEvents
} from "../src/shared/db/schema/giving.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../src/shared/db/schema/media.js";
import {
  readingPlanAssignments,
  readingPlans
} from "../src/shared/db/schema/reading_plans.js";
import {
  sermonDiscussionGuides,
  sermonDiscussionResponses
} from "../src/shared/db/schema/sermon_discussion_guides.js";
import { sermonAudioCleanupTasks, sermons } from "../src/shared/db/schema/sermons.js";
import type { ListPage } from "../src/shared/pagination/list_cursor.js";
import { newClientRequestColumns } from "./client_request_test_helpers.js";
import {
  expectEveryRowOnce,
  fixtureRows,
  type FixtureRow
} from "./record_list_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** One run's own values, so filters keep other tests' rows out. */
type Run = { tag: string; parentId: string };
type Page = { limit: number; cursor?: string };

/**
 * A list whose rows were all but the newest `limit` unreachable. [row] is a
 * stored row; `match` fields differ on the one row the filter leaves out.
 */
type ListCase<Repository> = {
  name: string;
  table: PgTable & { id: PgColumn };
  timeColumn: string;
  row: (fixture: FixtureRow, run: Run) => Record<string, unknown>;
  memory: () => Repository;
  /** The in-memory store: times are ones no write can set. */
  store: (repository: Repository) => unknown;
  postgres: (db: AppDb) => Repository;
  /** The page request, through the schema: it accepts every cursor. */
  list: (
    repository: Repository,
    page: Page,
    run: Run
  ) => Promise<ListPage<{ id: string }>>;
  parent?: (db: AppDb, run: Run) => Promise<() => Promise<unknown>>;
};

function listCase<Repository>(value: ListCase<Repository>) {
  return value as unknown as ListCase<unknown>;
}

const audit = () => new InMemoryAuditRepository();
const field = (name: string) => (repository: unknown) =>
  (repository as Record<string, unknown>)[name];

const transactionRow = (fixture: FixtureRow, run: Run) => ({
  userId: run.tag,
  donorName: "Synthetic Donor",
  donorEmail: null,
  provider: "manual",
  providerTransactionId: null,
  amountCents: 1000,
  currency: "USD",
  category: fixture.matches ? run.tag : `${run.tag}-other`,
  status: "succeeded",
  createdAt: fixture.at
});
const statementRow = (fixture: FixtureRow, run: Run) => ({
  userId: run.tag,
  donorName: "Synthetic Donor",
  taxYear: 2030,
  status: fixture.matches ? "ready" : "failed"
});
const noteRow = (fixture: FixtureRow, run: Run) => ({
  ...newClientRequestColumns(),
  verseId: run.tag,
  bookId: "rom",
  chapter: 8,
  verse: 28,
  content: "Synthetic note",
  authorType: "external",
  authorDisplayName: "Synthetic Reader",
  externalUserId: run.tag,
  status: fixture.matches ? "published" : "hidden"
});
const giving = {
  memory: (): GivingRepository => new InMemoryGivingRepository(audit()),
  postgres: (db: AppDb) => new PostgresGivingRepository(db)
};
const notes = {
  memory: (): BibleVerseNoteRepository => new InMemoryBibleVerseNoteRepository(audit()),
  postgres: (db: AppDb) => new PostgresBibleVerseNoteRepository(db)
};
const guides = {
  memory: (): SermonDiscussionGuideRepository => new InMemorySermonDiscussionGuideRepository(audit()),
  postgres: (db: AppDb) => new PostgresSermonDiscussionGuideRepository(db)
};
const plans = {
  memory: (): ReadingPlanRepository => new InMemoryReadingPlanRepository(audit()),
  postgres: (db: AppDb) => new PostgresReadingPlanRepository(db)
};

async function createSermon(db: AppDb, run: Run) {
  await db.insert(sermons).values({
    id: run.parentId,
    title: "Synthetic sermon",
    speaker: "Synthetic Speaker",
    sermonDate: new Date("2031-03-02T00:00:00.000Z")
  } as never);
  return () => db.delete(sermons).where(inArray(sermons.id, [run.parentId]));
}

const cases = [
  listCase({
    name: "gifts",
    table: givingTransactions,
    timeColumn: "givenAt",
    row: transactionRow,
    ...giving,
    store: field("transactions"),
    list: (repository, page, run) =>
      repository.listTransactions(
        givingTransactionListQuerySchema.parse({ ...page, category: run.tag })
      )
  }),
  listCase({
    name: "a member's gifts",
    table: givingTransactions,
    timeColumn: "givenAt",
    row: transactionRow,
    ...giving,
    store: field("transactions"),
    list: (repository, page, run) =>
      repository.listTransactionsForUser(
        run.tag,
        memberGivingTransactionListQuerySchema.parse({
          ...page,
          category: run.tag
        })
      )
  }),
  listCase({
    name: "giving statements",
    table: annualStatements,
    timeColumn: "updatedAt",
    row: statementRow,
    ...giving,
    store: (repository: GivingRepository) => field("statements")(field("statements")(repository)),
    list: (repository, page, run) =>
      repository.listStatements(
        givingStatementListQuerySchema.parse({
          ...page,
          query: run.tag,
          status: "ready"
        })
      )
  }),
  listCase({
    name: "a member's giving statements",
    table: annualStatements,
    timeColumn: "updatedAt",
    row: statementRow,
    ...giving,
    store: (repository: GivingRepository) => field("statements")(field("statements")(repository)),
    list: (repository, page, run) =>
      repository.listStatementsForUser(
        run.tag,
        memberGivingStatementListQuerySchema.parse({ ...page, status: "ready" })
      )
  }),
  listCase({
    name: "payment provider events",
    table: paymentProviderEvents,
    timeColumn: "receivedAt",
    row: (fixture, run) => ({
      provider: run.tag,
      providerEventId: `evt_${fixture.id}`,
      eventType: "synthetic",
      status: fixture.matches ? "ignored" : "processed"
    }),
    ...giving,
    store: (repository: GivingRepository) =>
      field("providerEvents")(field("providerEvents")(repository)),
    list: (repository, page, run) =>
      repository.listProviderEvents(
        paymentProviderEventListQuerySchema.parse({
          ...page,
          provider: run.tag,
          status: "ignored"
        })
      )
  }),
  listCase({
    name: "media assets",
    table: mediaAssets,
    timeColumn: "createdAt",
    row: (fixture) => ({
      ...newClientRequestColumns(),
      kind: "document",
      visibility: fixture.matches ? "private" : "public",
      storageKey: `synthetic/${fixture.id}`,
      publicUrl: "",
      originalFileName: "synthetic.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1
    }),
    memory: (): MediaRepository =>
      new InMemoryMediaRepository(
        audit(),
        new InMemoryMediaCleanupRepository(audit())
      ),
    store: field("assets"),
    postgres: (db) => new PostgresMediaRepository(db),
    list: (repository, page) =>
      repository.list(
        mediaAssetListQuerySchema.parse({
          ...page,
          kind: "document",
          visibility: "private"
        })
      )
  }),
  listCase({
    name: "media cleanup tasks",
    table: mediaObjectCleanupTasks,
    timeColumn: "updatedAt",
    row: (fixture) => ({
      mediaAssetId: fixture.id,
      storageKey: `synthetic/${fixture.id}`,
      reason: "unbound_upload",
      status: fixture.matches ? "succeeded" : "failed",
      nextAttemptAt: new Date("2099-01-01T00:00:00.000Z")
    }),
    memory: (): MediaCleanupRepository => new InMemoryMediaCleanupRepository(audit()),
    store: field("tasks"),
    postgres: (db) => new PostgresMediaCleanupRepository(db),
    list: (repository, page) =>
      repository.list(
        mediaCleanupListQuerySchema.parse({ ...page, status: "succeeded" })
      )
  }),
  listCase({
    name: "sermon audio cleanup tasks",
    table: sermonAudioCleanupTasks,
    timeColumn: "updatedAt",
    row: (fixture) => ({
      sermonId: randomUUID(),
      storagePath: `synthetic/${fixture.id}`,
      reason: "audio_replaced",
      status: fixture.matches ? "succeeded" : "failed",
      nextAttemptAt: new Date("2099-01-01T00:00:00.000Z")
    }),
    memory: (): SermonAudioCleanupRepository => new InMemorySermonAudioCleanupRepository(audit()),
    store: field("tasks"),
    postgres: (db) => new PostgresSermonAudioCleanupRepository(db),
    list: (repository, page) =>
      repository.list(
        sermonAudioCleanupListQuerySchema.parse({
          ...page,
          status: "succeeded"
        })
      )
  }),
  listCase({
    name: "sermon discussion guides",
    table: sermonDiscussionGuides,
    timeColumn: "updatedAt",
    row: (fixture, run) => ({
      ...newClientRequestColumns(),
      sermonId: run.parentId,
      title: "Synthetic guide",
      summary: "",
      status: fixture.matches ? "draft" : "archived"
    }),
    ...guides,
    store: field("guides"),
    parent: createSermon,
    list: (repository, page, run) =>
      repository.listGuides(
        sermonDiscussionGuideListQuerySchema.parse({
          ...page,
          sermonId: run.parentId,
          status: "draft"
        })
      )
  }),
  listCase({
    name: "sermon discussion responses",
    table: sermonDiscussionResponses,
    timeColumn: "updatedAt",
    row: (fixture, run) => ({
      ...newClientRequestColumns(),
      guideId: run.parentId,
      userType: "external",
      userId: run.tag,
      status: fixture.matches ? "shared_with_group" : "private",
      content: "Synthetic response"
    }),
    ...guides,
    store: field("responses"),
    parent: async (db, run) => {
      const removeSermon = await createSermon(db, run);
      await db.insert(sermonDiscussionGuides).values({
        ...newClientRequestColumns(),
        id: run.parentId,
        sermonId: run.parentId,
        title: "Synthetic guide"
      });
      return removeSermon;
    },
    list: (repository, page, run) =>
      repository.listResponses(
        sermonDiscussionResponseListQuerySchema.parse({
          ...page,
          guideId: run.parentId,
          status: "shared_with_group"
        })
      )
  }),
  listCase({
    name: "a verse's notes",
    table: bibleVerseNotes,
    timeColumn: "createdAt",
    row: noteRow,
    ...notes,
    store: field("notes"),
    list: (repository, page, run) =>
      repository.listPublished(
        bibleVerseNoteListQuerySchema.parse({ ...page, verseId: run.tag })
      )
  }),
  listCase({
    name: "verse notes for moderation",
    table: bibleVerseNotes,
    timeColumn: "createdAt",
    row: noteRow,
    ...notes,
    store: field("notes"),
    list: (repository, page, run) =>
      repository.listAdmin(
        adminBibleVerseNoteListQuerySchema.parse({
          ...page,
          query: run.tag,
          status: "published"
        })
      )
  }),
  listCase({
    name: "reading plans",
    table: readingPlans,
    timeColumn: "updatedAt",
    row: (fixture, run) => ({
      ...newClientRequestColumns(),
      title: `Synthetic plan ${run.tag}`,
      description: "",
      status: fixture.matches ? "published" : "draft",
      visibility: "public",
      locale: "en"
    }),
    ...plans,
    store: field("plans"),
    list: (repository, page, run) =>
      repository.listPlans(
        readingPlanListQuerySchema.parse({
          ...page,
          query: run.tag,
          status: "published"
        })
      )
  }),
  listCase({
    name: "reading plan assignments",
    table: readingPlanAssignments,
    timeColumn: "updatedAt",
    row: (fixture, run) => ({
      planId: run.parentId,
      userType: "external",
      userId: `${run.tag}-${fixture.id}`,
      status: fixture.matches ? "active" : "paused"
    }),
    ...plans,
    store: field("assignments"),
    parent: async (db, run) => {
      await db.insert(readingPlans).values({
        ...newClientRequestColumns(),
        id: run.parentId,
        title: "Synthetic plan"
      });
      return () =>
        db.delete(readingPlans).where(inArray(readingPlans.id, [run.parentId]));
    },
    list: (repository, page, run) =>
      repository.listAssignments(
        readingPlanAssignmentListQuerySchema.parse({
          ...page,
          planId: run.parentId,
          status: "active"
        })
      )
  })
];

const newRun = (): Run => ({
  tag: `t-${randomUUID().slice(0, 30)}`,
  parentId: randomUUID()
});

describe("record list pages in memory", () => {
  it.each(cases)("list every one of $name once, in order", async (item) => {
    const run = newRun();
    const rows = fixtureRows();
    const repository = item.memory();
    const store = item.store(repository) as Map<string, unknown>;
    for (const row of rows) {
      store.set(row.id, {
        ...item.row(row, run),
        id: row.id,
        [item.timeColumn]: row.at
      });
    }
    await expectEveryRowOnce(rows, (page) => item.list(repository, page, run));
  });
});

describeIfDatabase("record list pages in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;

  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  afterAll(async () => {
    await managed?.close();
  });

  it.each(cases)("list every one of $name once, in order", async (item) => {
    const db = managed!.db;
    const run = newRun();
    const rows = fixtureRows();
    const removeParent = await item.parent?.(db, run);
    try {
      for (const row of rows) {
        const { createdAt: _createdAt, ...values } = item.row(row, run);
        await db.insert(item.table).values({
          ...values,
          id: row.id,
          [item.timeColumn]: new Date(row.at)
        } as never);
      }
      const repository = item.postgres(db);
      await expectEveryRowOnce(rows, (page) =>
        item.list(repository, page, run)
      );
    } finally {
      await db.delete(item.table).where(
        inArray(
          item.table.id,
          rows.map((row) => row.id)
        )
      );
      await removeParent?.();
    }
  });
});
