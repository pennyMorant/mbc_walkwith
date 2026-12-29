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
import { createTestLifePost } from "./life_post_test_fixture.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type Fixture = {
  name: string;
  startsAt: string | null;
  sort: number;
  visibility: LifePostVisibility;
};

// Posts for everyone and for members that tie on priority, on start, on
// having none, and (the twins) on everything but the id.
const posts: Fixture[] = [
  { name: "first", startsAt: "2031-03-01T18:00:00.000Z", sort: 0, visibility: "public" },
  { name: "pinned", startsAt: "2031-03-02T18:00:00.000Z", sort: 5, visibility: "members" },
  { name: "second", startsAt: "2031-03-02T18:00:00.000Z", sort: 0, visibility: "public" },
  { name: "pinned undated", startsAt: null, sort: 5, visibility: "public" },
  { name: "twin", startsAt: null, sort: 0, visibility: "members" },
  { name: "twin", startsAt: null, sort: 0, visibility: "public" }
];
const orders: [LifePostSort | undefined, string[]][] = [
  [undefined, ["pinned", "pinned undated", "second", "first", "twin", "twin"]],
  ["starts_at_asc", ["first", "pinned", "second", "pinned undated", "twin", "twin"]]
];

describe("a Life list cursor", () => {
  it.each([
    "20",
    "0~none~2031-02-31T10:00:00.000Z~a",
    "0~soon~2031-02-01T10:00:00.000Z~a",
    "2147483648~none~2031-02-01T10:00:00.000Z~a",
    "0~none~2031-02-01T10:00:00.000Z~"
  ])("refuses %s", (cursor) => {
    expect(lifePostListQuerySchema.safeParse({ cursor }).success).toBe(false);
  });
});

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
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2031-02-01T10:00:00.000Z"));
    for (const post of posts) {
      await createTestLifePost(repository, postInput(token, post));
    }
    vi.useRealTimers();

    await expectMemberPagesOnce(repository, token);
  });

  it("pages an event's registrations once through, newest first, then by id", async () => {
    const repository = new InMemoryLifePostRepository(
      new InMemoryAuditRepository(),
      testNotificationOutbox()
    );
    const event = await createTestLifePost(
      repository,
      postInput(`synthetic-${randomUUID()}`, posts[0]!)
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
        ids.push((await createTestLifePost(repository, postInput(token, post))).id);
      }
      await db
        .update(publicPosts)
        .set({ updatedAt: new Date("2031-02-01T10:00:00.000Z") })
        .where(inArray(publicPosts.id, ids));
      await expectMemberPagesOnce(repository, token);
    } finally {
      await db.delete(publicPosts).where(inArray(publicPosts.id, ids));
    }
  });

  it("pages an event's registrations once through, newest first, then by id", async () => {
    const db = managed!.db;
    const repository = new PostgresLifePostRepository(db);
    const event = await createTestLifePost(
      repository,
      postInput(`synthetic-${randomUUID()}`, posts[0]!)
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
  const list = (sort: LifePostSort | undefined, limit: number, cursor?: string) =>
    service.listForMember(
      lifePostListQuerySchema.parse({ query: token, sort, limit, cursor }),
      undefined,
      "en"
    );

  for (const [sort, names] of orders) {
    const whole = await list(sort, 100);
    expect(whole.nextCursor).toBeNull();
    expect(whole.items.map((post) => post.meta), `${sort} whole list`).toEqual(names);
    const ids = whole.items.map((post) => post.id);
    expect(ids.slice(-2)).toEqual(ids.slice(-2).sort());
    for (const limit of [1, 2, posts.length]) {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await list(sort, limit, cursor ?? undefined);
        seen.push(...page.items.map((post) => post.id));
        cursor = page.nextCursor;
      } while (cursor);
      expect(seen, `${sort} limit ${limit}`).toEqual(ids);
    }
    // A cursor whose id is no uuid still gives a page.
    const cursor = "0~none~2031-02-01T10:00:00.000Z~life-1";
    expect((await list(sort, 100, cursor)).nextCursor).toBeNull();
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
  post: Fixture
) {
  return lifePostUpsertRequestSchema.parse({
    type: "fellowship",
    title: `${token} ${post.name}`,
    meta: post.name,
    sort: post.sort,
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
