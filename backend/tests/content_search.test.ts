import { randomUUID } from "node:crypto";
import { lifePostCreateRequestSchema } from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryBibleKnowledgeRepository } from "../src/modules/bible-knowledge/in-memory-bible-knowledge.repository.js";
import { PostgresBibleKnowledgeRepository } from "../src/modules/bible-knowledge/postgres-bible-knowledge.repository.js";
import { BibleVerseNoteService } from "../src/modules/bible-verse-notes/bible-verse-note.service.js";
import { InMemoryBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/in-memory-bible-verse-note.repository.js";
import { PostgresBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/postgres-bible-verse-note.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { InMemoryLifePostRepository } from "../src/modules/life/in-memory-life-post.repository.js";
import { LifePostWriteService } from "../src/modules/life/life_post_write.service.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { bibleKnowledgeEntities } from "../src/shared/db/schema/bible_knowledge.js";
import { paymentProviderEvents } from "../src/shared/db/schema/giving.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import { users } from "../src/shared/db/schema/members.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const database = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
const audit = new InMemoryAuditRepository();

const modes = [
  {
    mode: "in memory",
    knowledge: new InMemoryBibleKnowledgeRepository(audit),
    notes: new InMemoryBibleVerseNoteRepository(audit),
    posts: new InMemoryLifePostRepository(audit, testNotificationOutbox()),
    giving: new InMemoryGivingRepository(audit)
  },
  ...(database
    ? [
        {
          mode: "in Postgres",
          knowledge: new PostgresBibleKnowledgeRepository(database.db),
          notes: new PostgresBibleVerseNoteRepository(database.db),
          posts: new PostgresLifePostRepository(database.db),
          giving: new PostgresGivingRepository(database.db)
        }
      ]
    : [])
];

afterAll(() => database?.close());

/** A search finds the same records on either repository. */
describe.each(modes)("content searches $mode", (repositories) => {
  const { knowledge, notes, posts, giving } = repositories;

  it("finds a Bible knowledge entry by each field an editor sees", async () => {
    const tag = randomUUID().slice(0, 8);
    const id = `synthetic-${tag}`;
    const entry = {
      id,
      type: "place" as const,
      locale: "en" as const,
      translationId: "web" as const,
      name: `Name${tag}`,
      category: `Category${tag}`,
      summary: `Summary${tag}`,
      description: `Description${tag}`,
      sections: [],
      aliases: ["Other", `Alias${tag}`],
      verseAliases: {},
      status: "draft" as const
    };
    try {
      await knowledge.create(entry, null);
      const found = async (query: string) =>
        (
          await knowledge.list({
            locale: "en",
            translationId: "web" as const,
            query,
            limit: 100
          })
        ).items.map((item) => item.id);
      for (const field of ["name", "category", "summary", "description", "alias"]) {
        expect(await found(`${field}${tag}`), field).toEqual([id]);
      }
      expect(await found(id)).toEqual([id]);
      expect(await found("place")).toContain(id);
      // Text that only two fields side by side would hold.
      expect(await found(`other alias${tag}`)).toEqual([]);
    } finally {
      await database?.db
        .delete(bibleKnowledgeEntities)
        .where(eq(bibleKnowledgeEntities.id, id));
    }
  });

  it("finds a Life post by its title or its body, not by both together", async () => {
    const tag = randomUUID().slice(0, 8);
    const post = await new LifePostWriteService(posts, {
      assertPublicImageReference: async () => undefined
    }).create(
      lifePostCreateRequestSchema.parse({
        clientRequestId: randomUUID(),
        type: "fellowship",
        title: `Title${tag}`,
        body: `Body${tag}`,
        meta: `Meta${tag}`
      }),
      null
    );
    try {
      const found = async (query: string) =>
        (await posts.list({ query, limit: 100, offset: 0 })).map(({ id }) => id);
      expect(await found(`title${tag}`)).toEqual([post.id]);
      expect(await found(`body${tag}`)).toEqual([post.id]);
      expect(await found(`title${tag} body${tag}`)).toEqual([]);
      expect(await found(`meta${tag}`)).toEqual([]);
    } finally {
      await database?.db.delete(publicPosts).where(eq(publicPosts.id, post.id));
    }
  });

  it("finds a payment event by its id or type, not by a filtered field", async () => {
    const providerEventId = `evt_${randomUUID()}`;
    await giving.recordProviderEvent({
      provider: "stripe",
      providerEventId,
      eventType: "charge.succeeded",
      payload: {}
    });
    try {
      const found = async (query: string) =>
        (await giving.listProviderEvents({ query, limit: 200 })).items.filter(
          (event) => event.providerEventId === providerEventId
        ).length;
      expect(await found(providerEventId)).toBe(1);
      expect(await found("charge.succeeded")).toBe(1);
      expect(await found("stripe")).toBe(0);
    } finally {
      await database?.db
        .delete(paymentProviderEvents)
        .where(eq(paymentProviderEvents.providerEventId, providerEventId));
    }
  });

  it("finds a member's verse note by the author name it shows", async () => {
    const memberUserId = randomUUID();
    const displayName = `Synthetic Reader ${memberUserId}`;
    await database?.db.insert(users).values({
      id: memberUserId,
      email: `reader-${memberUserId}@example.com`,
      displayName
    });
    try {
      const note = await new BibleVerseNoteService(notes).create(
        {
          clientRequestId: randomUUID(),
          verseId: "rom.8.28",
          bookId: "rom",
          chapter: 8,
          verse: 28,
          content: "Synthetic note."
        },
        { type: "member", memberUserId, displayName }
      );
      const { items } = await notes.listAdmin({
        query: `reader ${memberUserId}`,
        limit: 10
      });
      expect(items.map((item) => item.id)).toEqual([note.id]);
    } finally {
      await database?.db.delete(users).where(eq(users.id, memberUserId));
    }
  });
});
