import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  eventRegistrationListQuerySchema,
  lifePostListQuerySchema,
  lifePostUpsertRequestSchema,
  type LifePostSort,
  type LifePostVisibility
} from "@mbc/api-contracts";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { ContentLocalizationService } from "../src/modules/content-localization/content-localization.service.js";
import { InMemoryContentLocalizationRepository } from "../src/modules/content-localization/in-memory-content-localization.repository.js";
import { InMemoryLifePostRepository } from "../src/modules/life/in-memory-life-post.repository.js";
import type { LifePostRepository } from "../src/modules/life/life-post.repository.js";
import { LifePostService } from "../src/modules/life/life-post.service.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import type { MediaService } from "../src/modules/media/media.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { eventRegistrations, publicPosts } from "../src/shared/db/schema/life.js";
import { createdByTest } from "./life_post_test_audit.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Public and members-only posts, each list's earliest events first. The
// member list merges both lists and takes its page; with sort=starts_at_asc
// it merged them by priority instead, so each page was a slice of another
// order and pages repeated some posts and skipped others.
const posts: { startsAt: string; visibility: LifePostVisibility }[] = [
  { startsAt: "2031-03-01T18:00:00.000Z", visibility: "public" },
  { startsAt: "2031-03-02T18:00:00.000Z", visibility: "members" },
  { startsAt: "2031-03-03T18:00:00.000Z", visibility: "public" },
  { startsAt: "2031-03-04T18:00:00.000Z", visibility: "members" },
  { startsAt: "2031-03-05T18:00:00.000Z", visibility: "members" }
];

describe("Life list pages in memory", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("pages the member list once through, in the order asked for", async () => {
    const repository = new InMemoryLifePostRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const token = `synthetic-${randomUUID()}`;
    for (const post of posts) {
      await repository.create(postInput(token, post), createdByTest);
    }

    await expectMemberPagesOnce(repository, token);
  });

  it("pages an event's registrations once through, newest first, then by id", async () => {
    const repository = new InMemoryLifePostRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const event = await repository.create(
      postInput(`synthetic-${randomUUID()}`, posts[0]!),
      createdByTest
    );
    // Registered within one millisecond.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-03-01T10:00:00.000Z"));
    for (let index = 0; index < 5; index += 1) {
      await repository.createRegistration(registrationInput(event.id, index));
    }
    vi.useRealTimers();

    await expectRegistrationPagesOnce(repository, event.id, 5);
  });
});

describeIfDatabase("Life list pages in Postgres", () => {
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

  it("pages the member list once through, in the order asked for", async () => {
    const db = managed!.db;
    const repository = new PostgresLifePostRepository(db);
    const token = `synthetic-${randomUUID()}`;
    const ids: string[] = [];
    try {
      for (const post of posts) {
        ids.push((await repository.create(postInput(token, post), createdByTest)).id);
      }
      await expectMemberPagesOnce(repository, token);
    } finally {
      await db.delete(publicPosts).where(inArray(publicPosts.id, ids));
    }
  });

  it("pages an event's registrations once through, newest first, then by id", async () => {
    const db = managed!.db;
    const repository = new PostgresLifePostRepository(db);
    const event = await repository.create(
      postInput(`synthetic-${randomUUID()}`, posts[0]!),
      createdByTest
    );
    try {
      for (let index = 0; index < 5; index += 1) {
        await repository.createRegistration(registrationInput(event.id, index));
      }
      await db
        .update(eventRegistrations)
        .set({ createdAt: sql`'2031-03-01T10:00:00.123456Z'::timestamptz` })
        .where(eq(eventRegistrations.lifePostId, event.id));

      await expectRegistrationPagesOnce(repository, event.id, 5);
    } finally {
      await db.delete(publicPosts).where(eq(publicPosts.id, event.id));
    }
  });
});

async function expectMemberPagesOnce(repository: LifePostRepository, token: string) {
  const service = new LifePostService(
    repository,
    { findPublicByIds: async () => new Map() } as unknown as MediaService,
    new ContentLocalizationService(new InMemoryContentLocalizationRepository(new InMemoryAuditRepository()))
  );
  const list = async (sort: LifePostSort | undefined, limit: number, offset: number) =>
    (
      await service.listForMember(
        lifePostListQuerySchema.parse({ query: token, sort, limit, offset }),
        undefined,
        "en"
      )
    ).map((post) => post.startsAt);

  const ascending = posts.map((post) => post.startsAt);
  for (const [sort, expected] of [
    ["starts_at_asc", ascending],
    [undefined, [...ascending].reverse()]
  ] as const) {
    expect(await list(sort, 100, 0), `${sort} whole list`).toEqual(expected);
    for (const limit of [1, 2]) {
      const seen: (string | null | undefined)[] = [];
      for (let offset = 0; offset < posts.length + limit; offset += limit) {
        seen.push(...(await list(sort, limit, offset)));
      }
      expect(seen, `${sort} limit ${limit}`).toEqual(expected);
    }
  }
}

async function expectRegistrationPagesOnce(
  repository: LifePostRepository,
  lifePostId: string,
  count: number
) {
  const list = (limit: number, offset: number) =>
    repository.listRegistrations(
      lifePostId,
      eventRegistrationListQuerySchema.parse({ limit, offset })
    );
  const whole = await list(100, 0);
  expect(whole.total).toBe(count);
  const expected = whole.items.map((registration) => registration.id).sort().reverse();
  expect(whole.items.map((registration) => registration.id)).toEqual(expected);
  for (const limit of [1, 2]) {
    const seen: string[] = [];
    for (let offset = 0; offset < count; offset += limit) {
      seen.push(...(await list(limit, offset)).items.map((registration) => registration.id));
    }
    expect(seen, `limit ${limit}`).toEqual(expected);
  }
}

function postInput(
  token: string,
  post: { startsAt: string; visibility: LifePostVisibility }
) {
  return lifePostUpsertRequestSchema.parse({
    type: "fellowship",
    title: `${token} ${post.startsAt}`,
    body: "Synthetic Life list fixture.",
    startsAt: post.startsAt,
    visibility: post.visibility,
    sourceLocale: "en",
    registrationEnabled: true,
    registrationMaxPartySize: 5,
    status: "published"
  });
}

function registrationInput(lifePostId: string, index: number) {
  return {
    lifePostId,
    userId: `member-${randomUUID()}`,
    attendeeName: `Synthetic Attendee ${index}`,
    attendeeEmail: null,
    partySize: 1,
    note: ""
  };
}
