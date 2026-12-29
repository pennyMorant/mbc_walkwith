import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { LifePostUpsertRequest } from "@mbc/api-contracts";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pageMemberEventRegistrations } from "../src/modules/life/member_event_registration_page.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  eventRegistrations,
  publicPosts
} from "../src/shared/db/schema/life.js";
import { createTestLifePost } from "./life_post_test_fixture.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describeIfDatabase("member event registrations in Postgres", () => {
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

  it("pages the member's active registrations on readable posts without skipping a row", async () => {
    const db = managed!.db;
    const repository = new PostgresLifePostRepository(db);
    const userId = `member-${randomUUID()}`;
    const event = (
      title: string,
      overrides: Partial<LifePostUpsertRequest> = {}
    ) =>
      createTestLifePost(repository, {
        type: "fellowship",
        title,
        body: "Member registration list fixture.",
        meta: "",
        location: "",
        iconName: "event",
        startsAt: "2031-05-01T18:00:00.000Z",
        endsAt: null,
        visibility: "members",
        sourceLocale: "zh-Hans",
        sort: 0,
        ctaLabel: null,
        ctaUrl: null,
        registrationEnabled: true,
        registrationCapacity: null,
        registrationDeadline: null,
        registrationAllowCancellation: true,
        registrationMaxPartySize: 5,
        status: "published",
        ...overrides
      });
    const fair = await event("Spring Fair");
    const concert = await event("Spring Concert", { visibility: "public" });
    const walk = await event("Prayer Walk", { startsAt: null });
    const vigil = await event("Prayer Vigil", { startsAt: null });
    const hidden = await event("Board Games", { visibility: "private" });
    const draft = await event("Workday", { status: "draft" });
    const cancelled = await event("Hike");
    const posts = [fair, concert, walk, vigil, hidden, draft, cancelled];
    const registerFor = (lifePostId: string, user = userId) =>
      repository.createRegistration({
        lifePostId,
        userId: user,
        attendeeName: "Listed Member",
        attendeeEmail: null,
        partySize: 1,
        note: ""
      });

    try {
      const listed = [];
      for (const post of [fair, concert, walk, vigil]) {
        listed.push(await registerFor(post.id));
      }
      await registerFor(hidden.id);
      await registerFor(draft.id);
      await registerFor(cancelled.id);
      await repository.cancelRegistration(cancelled.id, userId);
      await registerFor(fair.id, `other-${userId}`);
      // Registered within one millisecond: the two posts without a start
      // time sort on the same whole millisecond, then by registration id.
      const [walkRegistration, vigilRegistration] = listed.slice(2);
      for (const [id, createdAt] of [
        [walkRegistration!.id, "2031-01-01T00:00:00.123456Z"],
        [vigilRegistration!.id, "2031-01-01T00:00:00.123789Z"]
      ] as const) {
        await db
          .update(eventRegistrations)
          .set({ createdAt: sql`${createdAt}::timestamptz` })
          .where(eq(eventRegistrations.id, id));
      }

      const byIdDescending = (ids: string[]) => [...ids].sort().reverse();
      const expected = [
        ...byIdDescending([listed[0]!.id, listed[1]!.id]),
        ...byIdDescending([walkRegistration!.id, vigilRegistration!.id])
      ];

      const whole = await repository.listActiveRegistrationsForUser(userId, {
        limit: 50
      });
      expect(whole.nextCursor).toBeNull();
      expect(whole.items.map((item) => item.registration.id)).toEqual(expected);
      // The in-memory repository pages the same rows the same way.
      expect(
        pageMemberEventRegistrations(whole.items, { limit: 50 }).items.map(
          (item) => item.registration.id
        )
      ).toEqual(expected);

      const walked: string[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < 10; page += 1) {
        const next = await repository.listActiveRegistrationsForUser(userId, {
          limit: 1,
          ...(cursor ? { cursor } : {})
        });
        walked.push(...next.items.map((item) => item.registration.id));
        if (!next.nextCursor) break;
        cursor = next.nextCursor;
      }
      expect(walked).toEqual(expected);
      expect(whole.items[0]).toMatchObject({
        post: { id: expect.any(String), status: "published" },
        registration: { userId, status: "confirmed" }
      });
    } finally {
      await db.delete(publicPosts).where(
        inArray(
          publicPosts.id,
          posts.map((post) => post.id)
        )
      );
    }
  });
});
