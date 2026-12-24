import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  sermonListQuerySchema,
  sermonListResponseSchema,
  type SermonListQuery
} from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySermonRepository } from "../src/modules/sermons/in-memory-sermon.repository.js";
import { PostgresSermonRepository } from "../src/modules/sermons/postgres-sermon.repository.js";
import type { SermonRepository } from "../src/modules/sermons/sermon.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { sermons } from "../src/shared/db/schema/sermons.js";
import { expectResponseData } from "./contract_assertions.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";
import { buildTestApp, login } from "./route_test_harness.js";
import { createTestDraft } from "./sermon_test_audit.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Three sermons on one Sunday between two others: the old cursor was the
// first row of the next page, and that page started before its date, so
// every page boundary dropped a row and the sermons sharing its date.
const sermonDates = [
  "2031-03-09",
  "2031-03-02",
  "2031-03-02",
  "2031-03-02",
  "2031-02-23"
];

describe("sermon list pages in memory", () => {
  it("lists every sermon once, in order, a page at a time", async () => {
    const repository = new InMemorySermonRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const speaker = `Synthetic Speaker ${randomUUID()}`;
    for (const sermonDate of sermonDates) {
      await createTestDraft(repository, {
        title: `Synthetic sermon ${sermonDate}`,
        sourceLocale: "en",
        speaker,
        sermonDate
      });
    }

    await expectEveryRowOnce(repository, speaker);
  });
});

describe("sermon list cursor validation", () => {
  it("refuses a malformed cursor on the admin and public lists", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken } = await login(app);
    const malformed = [
      "2031-03-02T00:00:00.000Z",
      "2031-03-02~sermon-a",
      "2031-02-30T00:00:00.000Z~sermon-a",
      "2031-03-02T00:00:00.000Z~not a cursor"
    ];

    try {
      for (const cursor of malformed) {
        const query = `limit=2&cursor=${encodeURIComponent(cursor)}`;
        for (const request of [
          {
            url: `/v1/admin/sermons?${query}`,
            headers: { authorization: `Bearer ${accessToken}` }
          },
          { url: `/v1/sermons?${query}`, headers: {} }
        ]) {
          const response = await app.inject({ method: "GET", ...request });
          expect(response.statusCode, `${request.url}`).toBe(400);
          expect(response.json().error).toMatchObject({
            code: "validation_failed",
            category: "validation_error"
          });
        }
      }

      // The cursor a page returns is one the next request accepts.
      const speaker = `Synthetic Speaker ${randomUUID()}`;
      for (const title of ["First", "Second"]) {
        const created = await app.inject({
          method: "POST",
          url: "/v1/admin/sermons/local-drafts",
          headers: { authorization: `Bearer ${accessToken}` },
          payload: {
            clientRequestId: randomUUID(),
            title,
            speaker,
            sermonDate: "2031-03-02"
          }
        });
        expect(created.statusCode).toBe(200);
      }
      const adminPage = async (cursor: string | null) => {
        const response = await app.inject({
          method: "GET",
          url: `/v1/admin/sermons?limit=1&speaker=${encodeURIComponent(speaker)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
          headers: { authorization: `Bearer ${accessToken}` }
        });
        const page = expectResponseData(
          response,
          sermonListResponseSchema,
          "admin sermon list"
        );
        expect(response.json().meta.pagination.nextCursor).toBe(
          page.nextCursor
        );
        return page;
      };
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await adminPage(cursor);
        seen.push(...page.items.map((sermon) => sermon.title));
        cursor = page.nextCursor ?? null;
      } while (cursor && seen.length <= 2);
      expect([...seen].sort()).toEqual(["First", "Second"]);
    } finally {
      await harness.close();
    }
  });
});

describeIfDatabase("sermon list pages in Postgres", () => {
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

  it("lists every sermon once, in order, a page at a time", async () => {
    const db = managed!.db;
    const speaker = `Synthetic Speaker ${randomUUID()}`;
    await db.insert(sermons).values(
      sermonDates.map((sermonDate) => ({
        title: `Synthetic sermon ${sermonDate}`,
        speaker,
        sermonDate: new Date(sermonDate)
      }))
    );

    try {
      const repository = new PostgresSermonRepository(db);
      await expectEveryRowOnce(repository, speaker);

      // A well-formed cursor whose id is no uuid names a place in the
      // list; it is not a database error.
      const page = await repository.list(
        listQuery(speaker, 5, "2031-03-02T00:00:00.000Z~not-a-uuid")
      );
      expect(page.sermons.map((sermon) => sermon.sermonDate)).toEqual(
        expect.arrayContaining(["2031-02-23"])
      );
    } finally {
      await db.delete(sermons).where(eq(sermons.speaker, speaker));
    }
  });
});

async function expectEveryRowOnce(repository: SermonRepository, speaker: string) {
  const all = await repository.list(listQuery(speaker, 100));
  const expected = all.sermons
    .map((sermon) => ({ id: sermon.id, sermonDate: sermon.sermonDate }))
    .sort((a, b) =>
      a.sermonDate === b.sermonDate
        ? descending(a.id, b.id)
        : descending(a.sermonDate, b.sermonDate)
    )
    .map((sermon) => sermon.id);
  expect(expected).toHaveLength(sermonDates.length);
  expect(all.sermons.map((sermon) => sermon.id)).toEqual(expected);

  for (const limit of [1, 2]) {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await repository.list(listQuery(speaker, limit, cursor));
      expect(page.sermons.length).toBeLessThanOrEqual(limit);
      seen.push(...page.sermons.map((sermon) => sermon.id));
      cursor = page.nextCursor;
    } while (cursor && seen.length <= sermonDates.length);
    expect(seen, `limit ${limit}`).toEqual(expected);
  }
}

function listQuery(
  speaker: string,
  limit: number,
  cursor: string | null = null
): SermonListQuery {
  return sermonListQuerySchema.parse({
    speaker,
    limit,
    ...(cursor ? { cursor } : {})
  });
}

// Code-unit order, as Postgres compares uuids.
function descending(a: string, b: string) {
  return a < b ? 1 : a > b ? -1 : 0;
}
