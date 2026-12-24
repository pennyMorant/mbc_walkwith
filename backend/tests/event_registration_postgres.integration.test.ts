import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { and, eq, inArray } from "drizzle-orm";
import type { EventRegistration } from "@mbc/api-contracts";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import type { EventRegistrationLockOperation } from "../src/modules/life/event_registration.repository.js";
import { LifeEventAttendanceService } from "../src/modules/life/life_event_attendance.service.js";
import { LifeEventRegistrationService } from "../src/modules/life/life_event_registration.service.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs, publicPosts } from "../src/shared/db/schema.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describeIfDatabase("event registration Postgres transactions", () => {
  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  it("rolls back every registration and code mutation in a failed lock", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresLifePostRepository(db);
    const suffix = randomUUID();
    const post = await createEvent(repository, suffix);
    const originalCode = await repository.createCheckInCode({
      lifePostId: post.id,
      qrPayload: `mbcg:event-check-in:original-${suffix}`,
      shortCode: `ORIGINAL-${suffix}`,
      expiresAt: null,
      createdByAdminUserId: null
    });
    const rolledBackCode = `mbcg:event-check-in:rollback-${suffix}`;

    try {
      await expect(
        repository.withEventRegistrationLock(post.id, async (store) => {
          await store.createRegistration({
            lifePostId: post.id,
            userId: `member-${suffix}`,
            attendeeName: "Rollback Member",
            attendeeEmail: null,
            partySize: 2,
            note: ""
          });
          expect(await store.countActiveRegistrationPartySize(post.id)).toBe(2);
          await store.disableActiveCheckInCodes(post.id);
          await store.createCheckInCode({
            lifePostId: post.id,
            qrPayload: rolledBackCode,
            shortCode: `ROLLBACK-${suffix}`,
            expiresAt: null,
            createdByAdminUserId: null
          });
          throw new Error("force transaction rollback");
        })
      ).rejects.toThrow("force transaction rollback");

      await expect(repository.listAllRegistrations(post.id)).resolves.toEqual(
        []
      );
      await expect(
        repository.getActiveCheckInCode(post.id)
      ).resolves.toMatchObject({ id: originalCode.id, disabledAt: null });
      await expect(
        repository.getCheckInCodeByValue(rolledBackCode)
      ).resolves.toBeNull();
    } finally {
      await db.delete(publicPosts).where(eq(publicPosts.id, post.id));
    }
  });

  it("commits or rolls back a lock's audit row with its registration change", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresLifePostRepository(db);
    const suffix = randomUUID();
    const post = await createEvent(repository, suffix);
    const action = `life_post.registration.integration_${suffix}`;
    const registerAndAudit: EventRegistrationLockOperation<
      EventRegistration
    > = async (store, audit) => {
      const registration = await store.createRegistration({
        lifePostId: post.id,
        userId: `member-${suffix}`,
        attendeeName: "Audited Member",
        attendeeEmail: null,
        partySize: 1,
        note: ""
      });
      await audit.record({
        actorUserId: null,
        action,
        resourceType: "event_registration",
        resourceId: registration.id
      });
      return registration;
    };
    const auditRows = () =>
      db.select().from(auditLogs).where(eq(auditLogs.action, action));

    try {
      await expect(
        repository.withEventRegistrationLock(post.id, async (store, audit) => {
          await registerAndAudit(store, audit);
          throw new Error("force transaction rollback");
        })
      ).rejects.toThrow("force transaction rollback");
      await expect(repository.listAllRegistrations(post.id)).resolves.toEqual(
        []
      );
      await expect(auditRows()).resolves.toEqual([]);

      const committed = await repository.withEventRegistrationLock(
        post.id,
        registerAndAudit
      );
      await expect(auditRows()).resolves.toMatchObject([
        { resourceId: committed.id }
      ]);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.action, action));
      await db.delete(publicPosts).where(eq(publicPosts.id, post.id));
    }
  });
});

type AdminChangeFixture = {
  repository: PostgresLifePostRepository;
  registrations: LifeEventRegistrationService;
  attendance: LifeEventAttendanceService;
  postId: string;
  suffix: string;
};

/**
 * An admin's registration change and its audit row commit in one
 * transaction: when the audit insert fails, the change rolls back, and the
 * retry makes it once and audits it once.
 */
const adminChanges: {
  change: string;
  action: string;
  prepare: (fixture: AdminChangeFixture) => Promise<string | null>;
  run: (fixture: AdminChangeFixture, prepared: string | null) => Promise<unknown>;
  state: (fixture: AdminChangeFixture, prepared: string | null) => Promise<unknown>;
  before: unknown;
  after: unknown;
}[] = [
  {
    change: "an offline registration",
    action: "life_post.registration.create",
    prepare: async () => null,
    run: ({ registrations, postId }) =>
      registrations.createRegistrationForAdmin(
        postId,
        { attendeeName: "Walk-in Guest", partySize: 2 },
        null
      ),
    state: registrationStatuses,
    before: [],
    after: ["confirmed"]
  },
  {
    change: "a registration update",
    action: "life_post.registration.update",
    prepare: async ({ repository, postId, suffix }) =>
      (
        await repository.createRegistration({
          lifePostId: postId,
          userId: `member-${suffix}`,
          attendeeName: "Updated Member",
          attendeeEmail: null,
          partySize: 1,
          note: ""
        })
      ).id,
    run: ({ registrations, postId }, registrationId) =>
      registrations.updateRegistration(
        postId,
        registrationId!,
        { status: "checked_in" },
        null
      ),
    state: registrationStatuses,
    before: ["confirmed"],
    after: ["checked_in"]
  },
  {
    change: "a check-in code rotation",
    action: "life_post.check_in_code.create_or_rotate",
    prepare: async ({ repository, postId, suffix }) =>
      (
        await repository.createCheckInCode({
          lifePostId: postId,
          qrPayload: `mbcg:event-check-in:first-${suffix}`,
          shortCode: `FIRST-${suffix}`,
          expiresAt: null,
          createdByAdminUserId: null
        })
      ).id,
    run: ({ attendance, postId }) =>
      attendance.createOrRotateCheckInCode(postId, { rotate: true }, null),
    state: async ({ repository, postId }, firstCodeId) =>
      (await repository.getActiveCheckInCode(postId))?.id === firstCodeId,
    before: true,
    after: false
  }
];

describeIfDatabase("event registration admin audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(adminChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, prepare, run, state, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const repository = new PostgresLifePostRepository(db);
      const suffix = randomUUID();
      const post = await createEvent(repository, suffix);
      const fixture: AdminChangeFixture = {
        repository,
        registrations: new LifeEventRegistrationService(repository),
        attendance: new LifeEventAttendanceService(repository),
        postId: post.id,
        suffix
      };
      const auditRows = async () => {
        const registrations = await repository.listAllRegistrations(post.id);
        return db
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, action),
              inArray(auditLogs.resourceId, [
                post.id,
                ...registrations.map((registration) => registration.id)
              ])
            )
          );
      };

      try {
        const prepared = await prepare(fixture);
        vi.spyOn(PostgresAuditRepository.prototype, "record").mockRejectedValueOnce(
          new Error("audit store unavailable")
        );
        await expect(run(fixture, prepared)).rejects.toThrow(
          "audit store unavailable"
        );
        await expect(state(fixture, prepared)).resolves.toEqual(before);
        await expect(auditRows()).resolves.toEqual([]);

        // An admin change answers with the registration or code it
        // changed, never with the post and a member's registration summary.
        const answer = await run(fixture, prepared);
        expect(answer).toMatchObject({ lifePostId: post.id });
        expect(answer).not.toHaveProperty("registrationSummary");
        await expect(state(fixture, prepared)).resolves.toEqual(after);
        await expect(auditRows()).resolves.toHaveLength(1);
      } finally {
        await db.delete(auditLogs).where(
          and(
            eq(auditLogs.action, action),
            inArray(auditLogs.resourceId, [
              post.id,
              ...(await repository.listAllRegistrations(post.id)).map(
                (registration) => registration.id
              )
            ])
          )
        );
        await db.delete(publicPosts).where(eq(publicPosts.id, post.id));
      }
    }
  );
});

async function registrationStatuses({ repository, postId }: AdminChangeFixture) {
  return (await repository.listAllRegistrations(postId)).map(
    (registration) => registration.status
  );
}

function createEvent(repository: PostgresLifePostRepository, suffix: string) {
  return repository.create({
    type: "fellowship",
    title: `Registration transaction ${suffix}`,
    body: "Verifies atomic registration and attendance persistence.",
    meta: "",
    iconName: "event",
    startsAt: null,
    endsAt: null,
    visibility: "members",
    sourceLocale: "zh-Hans",
    sort: 0,
    ctaLabel: null,
    ctaUrl: null,
    registrationEnabled: true,
    registrationCapacity: 10,
    registrationDeadline: null,
    registrationAllowCancellation: true,
    registrationMaxPartySize: 5,
    status: "published"
  });
}
