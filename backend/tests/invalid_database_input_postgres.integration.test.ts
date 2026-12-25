import { randomUUID } from "node:crypto";
import { apiErrorSchema } from "@mbc/api-contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildApp } from "../src/app.js";
import { RepositoryDiscipleshipSourceDirectory } from "../src/modules/discipleship/discipleship_directories.js";
import { RepositoryGroupMaterialDirectory } from "../src/modules/groups/group_material_directory.js";
import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { PostgresSermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("values the database cannot hold", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  const { db, close } = createManagedDb(testDatabaseUrl ?? "postgres://unused");

  beforeAll(async () => {
    app = await buildApp({
      ...testConfig,
      useMockData: false,
      bootstrapDevAdmin: false,
      debugMemberAuthBypass: false,
      databaseUrl: testDatabaseUrl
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
