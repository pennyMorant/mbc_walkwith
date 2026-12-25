import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PostgresSermonRepository } from "../src/modules/sermons/postgres-sermon.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { sermonReferences, sermons } from "../src/shared/db/schema/sermons.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("sermon recommendations in Postgres", () => {
  const { db, close } = createManagedDb(testDatabaseUrl ?? "postgres://unused");
  const repository = new PostgresSermonRepository(db);
  // A book of its own: integration files share the database.
  const bookId = `book${randomUUID().slice(0, 8)}`;
  const [older, newer] = [randomUUID(), randomUUID()] as const;

  beforeAll(async () => {
    await db.insert(sermons).values(
      [older, newer].map((id, index) => ({
        id,
        title: "Synthetic sermon",
        speaker: "Pastor",
        status: "published" as const,
        sermonDate: new Date(`2026-0${index + 1}-04T00:00:00.000Z`)
      }))
    );
    await db.insert(sermonReferences).values(
      [`${bookId}.1.1`, `${bookId}.2.1`].map((verseId, index) => ({
        sermonId: index === 0 ? older : newer,
        verseId,
        referenceText: verseId
      }))
    );
  });
  afterAll(async () => {
    await db.delete(sermons).where(inArray(sermons.id, [older, newer]));
    await close();
  });

  it.each([
    ["the whole book, newest first", {}, [newer, older]],
    ["a chapter", { chapter: 1 }, [older]],
    ["the verse first", { verseId: `${bookId}.1.1` }, [older, newer]]
  ])("recommends sermons for %s", async (_, place, expected) => {
    const found = await repository.recommendations({ bookId, limit: 5, ...place });
    expect(found.map((sermon) => sermon.id)).toEqual(expected);
  });
});
