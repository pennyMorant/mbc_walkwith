import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemorySermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/in-memory-sermon-discussion-guide.repository.js";
import { SermonDiscussionGuideService } from "../src/modules/sermon-discussion-guides/sermon-discussion-guide.service.js";
import type { SermonService } from "../src/modules/sermons/sermon.service.js";
import { bibleVerseNotes } from "../src/shared/db/schema/bible_verse_notes.js";
import {
  idempotencyConflict,
  newClientRequestColumns,
  openConnections
} from "./client_request_test_helpers.js";
import { contentFixture, testDatabaseUrl } from "./content_postgres_test_support.js";

const viewer = { userType: "external" as const, userId: "ext_synthetic_reader" };
const discussion = {
  questions: [],
  actionSteps: [],
  prayerPrompts: ["Synthetic prayer."]
};

function inMemoryDiscussions() {
  const guideRepository = new InMemorySermonDiscussionGuideRepository(
    new InMemoryAuditRepository()
  );
  const guides = new SermonDiscussionGuideService(guideRepository, {
    getById: async () => ({ status: "published" }),
    getPublishedById: async () => ({ status: "published" })
  } as unknown as SermonService);
  return { guides, guideRepository };
}

const modes = [
  {
    mode: "in memory",
    setup: async () => ({
      ...inMemoryDiscussions(),
      sermonId: randomUUID(),
      adminId: null,
      ready: async () => undefined,
      cleanUp: async () => undefined
    })
  },
  ...(testDatabaseUrl
    ? [
        {
          mode: "in Postgres",
          setup: async () => {
            const { db, guides, guideRepository, sermonId, adminId, cleanUp } =
              await contentFixture();
            const ready = () => openConnections(db, 4);
            return {
              guides,
              guideRepository,
              sermonId,
              adminId,
              ready,
              cleanUp
            };
          }
        }
      ]
    : [])
];

/** A discussion response keyed by its submission id, unique per person. */
describe.each(modes)("discussion response submission ids $mode", ({ setup }) => {
  it("makes one response of a submission sent again, also at once", async () => {
    const { guides, guideRepository, sermonId, adminId, ready, cleanUp } =
      await setup();
    try {
      const save = (expectedRevision: number | null, content = discussion) =>
        guides.saveForSermon(
          sermonId,
          { expectedRevision, ...content },
          { id: adminId, canPublish: true }
        );
      await save(null);
      const { id } = (await guideRepository.getBySermonId(sermonId))!;
      const input = {
        clientRequestId: randomUUID(),
        content: "Synthetic answer.",
        status: "private" as const
      };
      await ready();
      const [first, ...copies] = await Promise.all(
        [1, 2, 3, 4].map(() => guides.createResponse(id, viewer, input))
      );
      expect(copies).toEqual(copies.map(() => first));

      await expect(
        guides.createResponse(id, viewer, { ...input, content: "Other." })
      ).rejects.toMatchObject(idempotencyConflict({}));
      const other = await guides.createResponse(
        id,
        { ...viewer, userId: "ext_another_reader" },
        input
      );
      expect(other.id).not.toBe(first!.id);

      // The first answer arrives even after the discussion was taken off the
      // sermon, which refuses a new response.
      await save(0, { ...discussion, prayerPrompts: [] });
      expect(await guides.createResponse(id, viewer, input)).toEqual(first);
      await expect(
        guides.createResponse(id, viewer, {
          ...input,
          clientRequestId: randomUUID()
        })
      ).rejects.toMatchObject({ code: "sermon_discussion_guide_not_found" });
    } finally {
      await cleanUp();
    }
  });
});

describe.skipIf(!testDatabaseUrl)("verse note submission ids in Postgres", () => {
  it("makes one note of a submission sent several times at once", async () => {
    const { db, notes, tag, cleanUp } = await contentFixture();
    try {
      const author = {
        type: "external" as const,
        externalUserId: `ext_${tag}`,
        displayName: "Synthetic Guest"
      };
      const input = {
        clientRequestId: randomUUID(),
        verseId: "rom.8.28",
        bookId: "rom",
        chapter: 8,
        verse: 28,
        content: "Synthetic reflection."
      };
      await openConnections(db, 4);
      const [first, ...copies] = await Promise.all(
        [1, 2, 3, 4].map(() => notes.create(input, author))
      );
      expect(copies).toEqual(copies.map(() => first));
      const rows = () =>
        db
          .select()
          .from(bibleVerseNotes)
          .where(eq(bibleVerseNotes.externalUserId, author.externalUserId));
      expect(await rows()).toHaveLength(1);
      await notes.update(
        first!.id,
        { content: "Edited since.", externalDisplayName: "New Name" },
        author
      );
      expect(await rows()).toMatchObject([
        { authorDisplayName: "New Name", externalDisplayName: "New Name" }
      ]);
      await notes.update(first!.id, { content: "Edited again." }, author);
      expect(await rows()).toMatchObject([
        { content: "Edited again.", authorDisplayName: "New Name" }
      ]);
      expect(await notes.create(input, author)).toEqual(first);
      await expect(
        notes.create({ ...input, content: "Other." }, author)
      ).rejects.toMatchObject(idempotencyConflict({}));
      await notes.delete(first!.id, author);
      await expect(notes.create(input, author)).rejects.toMatchObject({
        code: "bible_verse_note_not_found"
      });
      expect(await rows()).toHaveLength(1);

      // The table itself refuses a second row of one author's submission.
      const row = {
        ...newClientRequestColumns(),
        verseId: "rom.8.28",
        bookId: "rom",
        chapter: 8,
        verse: 28,
        content: "Synthetic reflection.",
        externalUserId: author.externalUserId
      };
      await db.insert(bibleVerseNotes).values(row);
      await expect(db.insert(bibleVerseNotes).values(row)).rejects.toThrow();
    } finally {
      await cleanUp();
    }
  });
});
