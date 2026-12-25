import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  readingPlanAssignmentSchema,
  readingPlanMyAssignmentListQuerySchema,
  type ReadingPlanAssignment,
  type ReadingPlanAssignmentStatus,
  type ReadingPlanMyAssignmentListQuery
} from "@mbc/api-contracts";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryReadingPlanRepository } from "../src/modules/reading-plans/in-memory-reading-plan.repository.js";
import type { ReadingPlanAssignmentPage } from "../src/modules/reading-plans/reading-plan.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  readingPlanAssignments,
  readingPlans
} from "../src/shared/db/schema/reading_plans.js";
import { newClientRequestColumns } from "./client_request_test_helpers.js";
import { buildTestApp } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type Fixture = {
  name: string;
  // Where the fixture's id sorts among all of theirs, smallest first.
  idRank: number;
  plan: 0 | 1 | 2;
  attemptNumber: number;
  status: ReadingPlanAssignmentStatus;
  endedAt: string | null;
  updatedAt: string;
};

// The list pages were offsets over an order with no last tie-breaker, so
// plans sharing their times could repeat on one page and never show on
// another. Open plans come first by update time; ended ones by end time,
// then update time; ties go by id, newest first. The four plans that ended
// together are written in an id order that is neither the list's nor its
// reverse, so an order that leaves ties to the store does not pass by
// chance.
const fixtures: Fixture[] = [
  open("open-a", 0, 0, "2031-03-05T10:00:00.000Z"),
  open("open-b", 5, 1, "2031-03-05T10:00:00.000Z"),
  open("open-c", 3, 2, "2031-03-04T10:00:00.000Z"),
  ended("ended-a", 6, 0, 1, "2031-03-03T10:00:00.000Z", "2031-03-03T10:00:00.000Z"),
  ended("ended-b", 1, 0, 2, "2031-03-03T10:00:00.000Z", "2031-03-03T10:00:00.000Z"),
  ended("ended-e", 7, 0, 3, "2031-03-03T10:00:00.000Z", "2031-03-03T10:00:00.000Z"),
  ended("ended-f", 2, 0, 4, "2031-03-03T10:00:00.000Z", "2031-03-03T10:00:00.000Z"),
  ended("ended-c", 4, 1, 1, "2031-03-03T10:00:00.000Z", "2031-03-03T11:00:00.000Z"),
  ended("ended-d", 8, 2, 1, "2031-03-01T10:00:00.000Z", "2031-03-06T10:00:00.000Z")
];

describe("reading plan list pages in memory", () => {
  it("lists every plan once, in order, a page at a time", async () => {
    const userId = `external-${randomUUID()}`;
    const planIds = [randomUUID(), randomUUID(), randomUUID()];
    const ids = fixtureIds();
    const assignments = fixtures.map((fixture, index) =>
      assignment(fixture, ids[index]!, planIds, userId)
    );

    // The fixture's times are ones the repository's own writes cannot set,
    // so they go straight into its store.
    const repository = new InMemoryReadingPlanRepository(
      new InMemoryAuditRepository()
    );
    const store = (
      repository as unknown as {
        assignments: Map<string, ReadingPlanAssignment>;
      }
    ).assignments;
    for (const item of assignments) {
      store.set(item.id, item);
    }

    await expectEveryPlanOnce(assignments, (query) =>
      repository.listAssignmentsForViewer({ userType: "external", userId }, query)
    );
  });

  it("refuses a malformed cursor", async () => {
    const harness = await buildTestApp();
    try {
      for (const cursor of [
        "20",
        "open~2031-03-05T10:00:00.000Z",
        "closed~2031-03-05T10:00:00.000Z~plan-a",
        "open~2031-02-30T10:00:00.000Z~plan-a"
      ]) {
        const response = await harness.app.inject({
          method: "GET",
          url: `/v1/me/reading-plans?scope=history&cursor=${encodeURIComponent(cursor)}`,
          headers: { "x-external-user-id": `external-${randomUUID()}` }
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

describeIfDatabase("reading plan list pages in Postgres", () => {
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

  it("lists every plan once, in order, a page at a time", async () => {
    const db = managed!.db;
    const userId = `external-${randomUUID()}`;
    const plans = await db
      .insert(readingPlans)
      .values(
        ["One", "Two", "Three"].map((title) => ({
          ...newClientRequestColumns(),
          title: `Synthetic plan ${title}`,
          status: "published" as const
        }))
      )
      .returning({ id: readingPlans.id });
    const planIds = plans.map((plan) => plan.id);
    try {
      const ids = fixtureIds();
      await db.insert(readingPlanAssignments).values(
        fixtures.map((fixture, index) => ({
          id: ids[index]!,
          planId: planIds[fixture.plan]!,
          userType: "external" as const,
          userId,
          attemptNumber: fixture.attemptNumber,
          status: fixture.status,
          endedAt: fixture.endedAt ? new Date(fixture.endedAt) : null,
          updatedAt: new Date(fixture.updatedAt)
        }))
      );
      const assignments = fixtures.map((fixture, index) =>
        assignment(fixture, ids[index]!, planIds, userId)
      );

      const repository = new PostgresReadingPlanRepository(db);
      await expectEveryPlanOnce(assignments, (query) =>
        repository.listAssignmentsForViewer(
          { userType: "external", userId },
          query
        )
      );
    } finally {
      await db
        .delete(readingPlanAssignments)
        .where(eq(readingPlanAssignments.userId, userId));
      await db.delete(readingPlans).where(inArray(readingPlans.id, planIds));
    }
  });
});

async function expectEveryPlanOnce(
  assignments: ReadingPlanAssignment[],
  list: (
    query: ReadingPlanMyAssignmentListQuery
  ) => Promise<ReadingPlanAssignmentPage>
) {
  const byName = new Map(
    fixtures.map((fixture, index) => [fixture.name, assignments[index]!.id])
  );
  const idsDescending = (...names: string[]) =>
    names.map((name) => byName.get(name)!).sort().reverse();
  const active = [...idsDescending("open-a", "open-b"), byName.get("open-c")!];
  const history = [
    byName.get("ended-c")!,
    ...idsDescending("ended-a", "ended-b", "ended-e", "ended-f"),
    byName.get("ended-d")!
  ];

  for (const [scope, expected] of [
    ["all", [...active, ...history]],
    ["active", active],
    ["history", history]
  ] as const) {
    for (const limit of [1, 2, 100]) {
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        // Every cursor a page returns is one the request schema accepts.
        const page = await list(
          readingPlanMyAssignmentListQuerySchema.parse({ scope, limit, cursor })
        );
        expect(page.items.length).toBeLessThanOrEqual(limit);
        seen.push(...page.items.map((item) => item.id));
        cursor = page.nextCursor ?? undefined;
      } while (cursor && seen.length <= fixtures.length);
      expect(seen, `${scope} limit ${limit}`).toEqual(expected);
    }
  }
}

function open(
  name: string,
  idRank: number,
  plan: 0 | 1 | 2,
  updatedAt: string
): Fixture {
  return {
    name,
    idRank,
    plan,
    attemptNumber: 9,
    status: "active",
    endedAt: null,
    updatedAt
  };
}

function ended(
  name: string,
  idRank: number,
  plan: 0 | 1 | 2,
  attemptNumber: number,
  endedAt: string,
  updatedAt: string
): Fixture {
  return {
    name,
    idRank,
    plan,
    attemptNumber,
    status: "abandoned",
    endedAt,
    updatedAt
  };
}

function assignment(
  fixture: Fixture,
  id: string,
  planIds: string[],
  userId: string
): ReadingPlanAssignment {
  return readingPlanAssignmentSchema.parse({
    id,
    planId: planIds[fixture.plan],
    planTitle: "Synthetic plan",
    planDurationDays: 1,
    attemptNumber: fixture.attemptNumber,
    userType: "external",
    userId,
    status: fixture.status,
    endedAt: fixture.endedAt,
    createdAt: "2031-03-01T00:00:00.000Z",
    updatedAt: fixture.updatedAt
  });
}

/** Fixture ids, each at its fixture's index, ranked by its idRank. */
function fixtureIds() {
  const sorted = fixtures.map(() => randomUUID()).sort();
  return fixtures.map((fixture) => sorted[fixture.idRank]!);
}
