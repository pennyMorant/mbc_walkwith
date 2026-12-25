import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryBibleKnowledgeRepository } from "../src/modules/bible-knowledge/in-memory-bible-knowledge.repository.js";
import { PostgresBibleKnowledgeRepository } from "../src/modules/bible-knowledge/postgres-bible-knowledge.repository.js";
import { BibleVerseNoteService } from "../src/modules/bible-verse-notes/bible-verse-note.service.js";
import { InMemoryBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/in-memory-bible-verse-note.repository.js";
import { PostgresBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/postgres-bible-verse-note.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { bibleKnowledgeEntities } from "../src/shared/db/schema/bible_knowledge.js";
import { users } from "../src/shared/db/schema/members.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const database = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
const audit = new InMemoryAuditRepository();

const modes = [
  {
    mode: "in memory",
    knowledge: new InMemoryBibleKnowledgeRepository(audit),
    notes: new InMemoryBibleVerseNoteRepository(audit)
  },
  ...(database
    ? [
        {
          mode: "in Postgres",
          knowledge: new PostgresBibleKnowledgeRepository(database.db),
          notes: new PostgresBibleVerseNoteRepository(database.db)
        }
      ]
    : [])
];

afterAll(() => database?.close());

/** A search finds the same records on either repository. */
describe.each(modes)("content searches $mode", ({ knowledge, notes }) => {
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
