import { randomUUID } from "node:crypto";
import { apiErrorSchema } from "@mbc/api-contracts";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DatabaseError } from "pg";

import { buildApp } from "../src/app.js";
import { RepositoryDiscipleshipSourceDirectory } from "../src/modules/discipleship/discipleship_directories.js";
import { RepositoryGroupMaterialDirectory } from "../src/modules/groups/group_material_directory.js";
import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { PostgresSermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { loggableError } from "../src/shared/db/database_error_log.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("values the database cannot hold", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const lines: string[] = [];
  const { db, close } = createManagedDb(testDatabaseUrl ?? "postgres://unused");

  beforeAll(async () => {
    app = await buildApp(
      {
        ...testConfig,
        useMockData: false,
        bootstrapDevAdmin: false,
        debugMemberAuthBypass: false,
        databaseUrl: testDatabaseUrl
      },
      { logStream: { write: (line) => lines.push(line) } }
    );
    // Stores what the request sent in JSON, as the content routes do.
    app.post("/v1/test/json", async (request) => {
      await db.execute(sql`select ${JSON.stringify(request.body)}::jsonb`);
      return {};
    });
    // Stores a time the request sent, as the server writes it.
    app.post("/v1/test/time", async (request) => {
      const at = new Date((request.body as { at: string }).at).toISOString();
      await db.execute(sql`select ${at}::timestamptz`);
      return {};
    });
    app.post("/v1/test/built-time", async () => {
      await db.execute(sql`select ${"0000-01-01T00:00:00Z"}::timestamptz`);
      return {};
    });
    // Stores a value the server built from the request.
    app.post("/v1/test/built", async (request) => {
      const { title } = request.body as { title: string };
      const cut = JSON.stringify({ title: title.slice(0, 5) });
      await db.execute(sql`select ${cut}::jsonb`);
      return {};
    });
    app.post("/v1/test/built-id", async () => {
      await db.execute(sql`select ${"server built id"}::uuid`);
      return {};
    });
  });
  afterAll(async () => {
    await app?.close();
    await close();
  });

  it.each([
    ["an id that is no uuid", { method: "GET", url: "/v1/groups/abc" }],
    [
      "a NUL character in a guest's text",
      {
        method: "POST",
        url: "/v1/newcomers",
        payload: {
          clientRequestId: randomUUID(),
          displayName: "Synthetic\u0000Guest",
          email: "guest@example.com"
        }
      }
    ],
    [
      "a NUL character in a JSON field",
      {
        method: "POST",
        url: "/v1/test/json",
        payload: { sections: [{ body: "Synthetic\u0000section" }] }
      }
    ],
    [
      "half an emoji in a JSON field",
      {
        method: "POST",
        url: "/v1/test/json",
        payload: { sections: [{ body: "Synthetic \ud83d" }] }
      }
    ],
    [
      "a list cursor in the year 0",
      { method: "GET", url: "/v1/groups?cursor=0000-01-01T00:00:00.000Z~zz" }
    ],
    [
      "a time filter in the year 0",
      { method: "GET", url: "/v1/sermons?from=0000-01-01T00:00:00Z" }
    ],
    [
      "a time that is in the year 0 only in UTC",
      { method: "POST", url: "/v1/test/time", payload: { at: "0001-01-01T00:00:00+14:00" } }
    ]
  ] as const)("answers %s as the request's fault", async (_, request) => {
    const response = await app.inject(request);
    expect(response.statusCode, response.body).toBe(400);
    expect(apiErrorSchema.parse(response.json()).error).toMatchObject({
      code: "validation_failed",
      category: "validation_error",
      details: {}
    });
  });

  it.each([
    ["text it cut", "/v1/test/built", "abcd😀 synthetic secret", "22P02"],
    ["an id it made", "/v1/test/built-id", "any title", "22P02"],
    ["a time it made", "/v1/test/built-time", "2026-01-01", "22008"]
  ])("answers %s as the server's fault", async (_, url, title, code) => {
    lines.length = 0;
    const response = await app.inject({
      method: "POST",
      url,
      payload: { title }
    });
    expect(response.statusCode, response.body).toBe(500);
    expect(response.json().error.code).toBe("internal_error");
    const failure = lines
      .map((line) => JSON.parse(line))
      .find((line) => line.msg === "request failed");
    expect(failure).toMatchObject({
      level: 50,
      err: { code, parameter: "$1", routine: expect.any(String) }
    });
    expect(lines.join("")).not.toMatch(/abcd|secret|server built id/);
  });

  it("logs which column a request's value did not fit, not the value", async () => {
    lines.length = 0;
    await app.inject({ method: "GET", url: "/v1/groups/synthetic-secret" });
    const refusal = lines
      .map((line) => JSON.parse(line))
      .find((line) => line.level === 40);
    expect(refusal.err).toMatchObject({ code: "22P02", parameter: "$1" });
    expect(JSON.stringify(refusal)).not.toContain("synthetic-secret");
  });

  it("logs a refused row by its constraint, without its values", () => {
    const refused = Object.assign(
      new DatabaseError("violates unique constraint", 1, "error"),
      {
        code: "23505",
        table: "users",
        constraint: "users_email_unique",
        detail: "Key (email)=(guest@example.com) already exists."
      }
    );
    const logged = loggableError(refused);
    expect(logged).toMatchObject({
      message: "violates unique constraint",
      table: "users",
      constraint: "users_email_unique"
    });
    expect(JSON.stringify(logged)).not.toContain("guest@example.com");
  });

  it("finds no material or source behind an id no record can have", async () => {
    const materials = new RepositoryGroupMaterialDirectory(
      new PostgresReadingPlanRepository(db),
      new PostgresSermonDiscussionGuideRepository(db),
      new PostgresCourseRepository(db)
    );
    for (const type of [
      "reading_plan",
      "sermon_discussion_guide",
      "course"
    ] as const) {
      await expect(materials.exists(type, "abc")).resolves.toBe(false);
    }
    const sources = new RepositoryDiscipleshipSourceDirectory(
      new PostgresMemberRepository(db),
      new PostgresNewcomerRepository(db)
    );
    await expect(
      sources.exists({ sourceType: "member", sourceId: null, userId: "abc" })
    ).resolves.toBe(false);
  });
});
