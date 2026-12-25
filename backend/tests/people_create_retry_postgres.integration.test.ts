import { randomUUID } from "node:crypto";
import {
  courseCreateRequestSchema,
  discipleshipJourneyCreateRequestSchema,
  memberCreateRequestSchema,
  ministryGroupCreateRequestSchema,
  newcomerCreateRequestSchema
} from "@mbc/api-contracts";
import { and, eq, inArray, or } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { CourseService } from "../src/modules/courses/course.service.js";
import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import { DiscipleshipService } from "../src/modules/discipleship/discipleship.service.js";
import { PostgresDiscipleshipRepository } from "../src/modules/discipleship/postgres-discipleship.repository.js";
import { GroupService } from "../src/modules/groups/group.service.js";
import { PostgresGroupRepository } from "../src/modules/groups/postgres-group.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { NewcomerService } from "../src/modules/newcomers/newcomer.service.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { PostgresServingRepository } from "../src/modules/serving/postgres-serving.repository.js";
import { ServingService } from "../src/modules/serving/serving.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { users } from "../src/shared/db/schema/members.js";
import { newcomerProfiles } from "../src/shared/db/schema/newcomers.js";
import {
  idempotencyConflict,
  openConnections
} from "./client_request_test_helpers.js";
import {
  peopleCreates,
  type Json,
  type Parents,
  type PeopleCreate,
  type PeopleServices
} from "./people_client_request_creates.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

afterEach(() => {
  vi.restoreAllMocks();
});

describeIfDatabase.each(peopleCreates)(
  "submissions creating $what in Postgres",
  (create) => {
    it("creates one record for a repeated or concurrent submission and audits it once", () =>
      withPeople(async ({ db, parents, submit, created }) => {
        const repeated = {
          clientRequestId: randomUUID(),
          ...create.request(parents, 1)
        };
        const first = await submit(create, repeated);
        await expect(
          submit(create, { ...repeated, ...create.respelled })
        ).resolves.toEqual(first);
        expect(JSON.stringify(first)).not.toContain("clientRequest");

        // Copies of one submission in flight at once wait on its lock, and
        // each later one finds the first's record.
        const concurrent = {
          clientRequestId: randomUUID(),
          ...create.request(parents, 2)
        };
        await openConnections(db, 6);
        const [left, ...others] = await Promise.all(
          Array.from({ length: 6 }, () => submit(create, concurrent))
        );
        expect(others).toEqual(others.map(() => left));

        await expect(
          submit(create, { ...repeated, ...create.change })
        ).rejects.toMatchObject({
          ...idempotencyConflict(create.evidence(first.id, parents)),
          statusCode: 409
        });
        const ids = [first.id, left!.id].sort();
        expect(await created(create)).toEqual({ ids, audited: ids });
      }));

    it("creates nothing when the audit fails, and one record on the retry", () =>
      withPeople(async ({ parents, submit, created }) => {
        const request = {
          clientRequestId: randomUUID(),
          ...create.request(parents, 1)
        };
        const write = vi
          .spyOn(PostgresAuditRepository.prototype, "recordAll")
          .mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(submit(create, request)).rejects.toThrow(
          "audit store unavailable"
        );
        write.mockRestore();
        expect(await created(create)).toEqual({ ids: [], audited: [] });

        const { id } = await submit(create, request);
        await submit(create, request);
        expect(await created(create)).toEqual({ ids: [id], audited: [id] });
      }));
  }
);

describeIfDatabase("a retry whose references are gone, in Postgres", () => {
  const references: [what: string, request: Json][] = [
    ["a discipleship task", { referenceType: "sermon", referenceId: "gone" }],
    ["a discipleship assignment", {}],
    ["a group material", { materialType: "course", materialId: "gone" }],
    ["a serving assignment", {}]
  ];

  it.each(references)("gets %s again", (what, reference) =>
    withPeople(async ({ parents, submit, created, forgetReferences }) => {
      const create = peopleCreates.find((item) => item.what === what)!;
      const request = {
        clientRequestId: randomUUID(),
        ...create.request(parents, 1),
        ...reference
      };
      const first = await submit(create, request);
      forgetReferences();

      await expect(submit(create, request)).resolves.toEqual(first);
      await expect(
        submit(create, { ...request, clientRequestId: randomUUID() })
      ).rejects.toMatchObject({ code: expect.stringMatching(/reference|source|member/) });
      expect((await created(create)).ids).toEqual([first.id]);
    })
  );
});

type Test = {
  db: ReturnType<typeof createManagedDb>["db"];
  parents: Parents;
  submit: (create: PeopleCreate, request: Json) => Promise<{ id: string }>;
  /** The rows the test's submissions made, and those with an audit row. */
  created: (
    create: PeopleCreate
  ) => Promise<{ ids: string[]; audited: string[] }>;
  /** From here on, no sermon, material or member the creates name exists. */
  forgetReferences: () => void;
};

/** The services on one database, with a parent record of each kind. */
async function withPeople(run: (test: Test) => Promise<void>) {
  const { db, close } = createManagedDb(testDatabaseUrl!);
  let exist = true;
  const references = { exists: async () => exist };
  const members = new PostgresMemberRepository(db);
  const services: PeopleServices = {
    courses: new CourseService(new PostgresCourseRepository(db)),
    discipleship: new DiscipleshipService(
      new PostgresDiscipleshipRepository(db),
      references,
      references,
      { userExists: async () => exist }
    ),
    groups: new GroupService(
      new PostgresGroupRepository(db),
      members,
      references
    ),
    newcomers: new NewcomerService(
      new PostgresNewcomerRepository(db),
      { userExists: async () => exist }
    ),
    serving: new ServingService(new PostgresServingRepository(db), members)
  };
  // The ids of every submission, the parents' too, find what to delete.
  const requestIds: string[] = [];
  const requestId = () => {
    const id = randomUUID();
    requestIds.push(id);
    return id;
  };
  const rowsOf = async ({ table }: PeopleCreate, among = requestIds) =>
    (
      await db
        .select({ id: table.id })
        .from(table)
        .where(inArray(table.clientRequestId, [...among, randomUUID()]))
    ).map((row) => row.id as string);

  const member = await members.create(
    memberCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      email: `people-retry-${randomUUID()}@example.com`,
      displayName: "Synthetic Retry Member"
    })
  );
  const newcomer = await services.newcomers.create(
    newcomerCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      displayName: "Synthetic Newcomer",
      email: "synthetic-newcomer@example.com"
    })
  );
  try {
    const team = await services.serving.createTeam(
      {
        clientRequestId: requestId(),
        name: "Parent team",
        description: "",
        status: "active"
      },
      null
    );
    const parents: Parents = {
      memberId: member.id,
      newcomerId: newcomer.id,
      teamId: team.id,
      roleId: (
        await services.serving.createRole(
          {
            clientRequestId: requestId(),
            teamId: team.id,
            name: "Parent role",
            description: "",
            status: "active"
          },
          null
        )
      ).id,
      courseId: (
        await services.courses.create(
          courseCreateRequestSchema.parse({
            clientRequestId: requestId(),
            title: "Parent course"
          }),
          null
        )
      ).id,
      journeyId: (
        await services.discipleship.createJourney(
          discipleshipJourneyCreateRequestSchema.parse({
            clientRequestId: requestId(),
            title: "Parent journey",
            status: "active"
          }),
          null
        )
      ).id,
      groupId: (
        await services.groups.create(
          ministryGroupCreateRequestSchema.parse({
            clientRequestId: requestId(),
            name: "Parent group"
          }),
          null
        )
      ).id
    };
    const parentRequests = requestIds.length;
    await run({
      db,
      parents,
      forgetReferences: () => {
        exist = false;
        vi.spyOn(members, "getById").mockResolvedValue(null);
      },
      submit: (create, request) => {
        requestIds.push(request.clientRequestId as string);
        return create.submit(services, parents, request);
      },
      created: async (create) => {
        const ids = await rowsOf(create, requestIds.slice(parentRequests));
        const audits = await db
          .select({ resourceId: auditLogs.resourceId })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, create.action),
              inArray(auditLogs.resourceId, [...ids, ""])
            )
          );
        return {
          ids: ids.sort(),
          audited: audits.map((row) => row.resourceId!).sort()
        };
      }
    });
  } finally {
    // In reverse, children before the records they belong to.
    for (const create of [...peopleCreates].reverse()) {
      const ids = await rowsOf(create);
      await db
        .delete(auditLogs)
        .where(
          or(
            inArray(auditLogs.resourceId, [...ids, newcomer.id]),
            eq(auditLogs.actorUserId, member.id)
          )
        );
      if (ids.length > 0) {
        await db.delete(create.table).where(inArray(create.table.id, ids));
      }
    }
    await db
      .delete(newcomerProfiles)
      .where(eq(newcomerProfiles.id, newcomer.id));
    await db.delete(users).where(eq(users.id, member.id));
    await close();
  }
}
