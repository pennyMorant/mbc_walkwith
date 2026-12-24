import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { jobListQuerySchema, type Job } from "@mbc/api-contracts";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryJobRepository } from "../src/modules/jobs/in-memory-job.repository.js";
import type { JobRepository } from "../src/modules/jobs/job.repository.js";
import { PostgresJobRepository } from "../src/modules/jobs/postgres-job.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { jobs } from "../src/shared/db/schema/jobs.js";
import { buildTestApp, login } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Three jobs created in one millisecond between two others: the old cursor
// was the first job of the next page, and that page started before its
// time, so every page boundary dropped a job and those sharing its time.
const createdTimes = [
  "2031-03-02T10:00:01.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-02T09:59:59.000Z"
];

describe("job list pages in memory", () => {
  it("lists every job once, in order, a page at a time", async () => {
    const resourceId = `sermon-${randomUUID()}`;
    const repository = new InMemoryJobRepository(
      createdTimes.map((createdAt, index) =>
        makeJob({ id: `job-${index}-${randomUUID()}`, resourceId, createdAt })
      )
    );

    await expectEveryJobOnce(repository, resourceId, createdTimes.length);
  });

  it("refuses a malformed cursor", async () => {
    const harness = await buildTestApp();
    const { accessToken } = await login(harness.app);
    try {
      for (const cursor of [
        "2031-03-02T10:00:00.000Z",
        "2031-03-02T24:00:00.000Z~job-1",
        "job-1"
      ]) {
        const response = await harness.app.inject({
          method: "GET",
          url: `/v1/admin/jobs?cursor=${encodeURIComponent(cursor)}`,
          headers: { authorization: `Bearer ${accessToken}` }
        });
        expect(response.statusCode, cursor).toBe(400);
        expect(response.json().error).toMatchObject({
          code: "validation_failed",
          category: "validation_error"
        });
      }
    } finally {
      await harness.close();
    }
  });
});

describeIfDatabase("job list pages in Postgres", () => {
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

  it("lists every job once, in order, a page at a time", async () => {
    const db = managed!.db;
    const resourceId = `sermon-${randomUUID()}`;
    // Two more jobs in one millisecond, written with microseconds as a
    // default now() writes them: the cursor carries whole milliseconds.
    const microsecondTimes = [
      "2031-03-02T09:59:58.123700Z",
      "2031-03-02T09:59:58.123400Z"
    ];
    await db.insert(jobs).values(
      [...createdTimes, ...microsecondTimes].map((createdAt) => ({
        type: "transcript_import",
        resourceType: "sermon",
        resourceId,
        createdAt: sql`${createdAt}::timestamptz`
      }))
    );

    try {
      await expectEveryJobOnce(
        new PostgresJobRepository(db),
        resourceId,
        createdTimes.length + microsecondTimes.length
      );
    } finally {
      await db.delete(jobs).where(eq(jobs.resourceId, resourceId));
    }
  });
});

async function expectEveryJobOnce(
  repository: JobRepository,
  resourceId: string,
  count: number
) {
  const all = await repository.list(listQuery(resourceId, 100));
  const expected = [...all.jobs]
    .sort((a, b) =>
      a.createdAt === b.createdAt
        ? descending(a.id, b.id)
        : descending(a.createdAt, b.createdAt)
    )
    .map((job) => job.id);
  expect(expected).toHaveLength(count);
  expect(all.jobs.map((job) => job.id)).toEqual(expected);

  for (const limit of [1, 2]) {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await repository.list(listQuery(resourceId, limit, cursor));
      expect(page.jobs.length).toBeLessThanOrEqual(limit);
      seen.push(...page.jobs.map((job) => job.id));
      cursor = page.nextCursor;
    } while (cursor && seen.length <= count);
    expect(seen, `limit ${limit}`).toEqual(expected);
  }
}

function listQuery(resourceId: string, limit: number, cursor: string | null = null) {
  return jobListQuerySchema.parse({
    resourceId,
    limit,
    ...(cursor ? { cursor } : {})
  });
}

// Code-unit order, as Postgres compares uuids and ISO times.
function descending(a: string, b: string) {
  return a < b ? 1 : a > b ? -1 : 0;
}

function makeJob(overrides: Partial<Job>): Job {
  const now = "2031-03-02T10:00:00.000Z";
  return {
    id: "job-1",
    type: "transcript_import",
    status: "queued",
    resourceType: "sermon",
    resourceId: "sermon-1",
    payload: {},
    result: null,
    errorMessage: null,
    attempts: 0,
    maxAttempts: 3,
    availableAt: now,
    startedAt: null,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}
