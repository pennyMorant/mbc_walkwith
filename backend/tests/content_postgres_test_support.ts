import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { expect, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { BibleKnowledgeService } from "../src/modules/bible-knowledge/bible-knowledge.service.js";
import { PostgresBibleKnowledgeRepository } from "../src/modules/bible-knowledge/postgres-bible-knowledge.repository.js";
import { BibleVerseNoteService } from "../src/modules/bible-verse-notes/bible-verse-note.service.js";
import { PostgresBibleVerseNoteRepository } from "../src/modules/bible-verse-notes/postgres-bible-verse-note.repository.js";
import { NewcomerService } from "../src/modules/newcomers/newcomer.service.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { ReadingPlanService } from "../src/modules/reading-plans/reading-plan.service.js";
import { PostgresSermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { SermonDiscussionGuideService } from "../src/modules/sermon-discussion-guides/sermon-discussion-guide.service.js";
import type { SermonService } from "../src/modules/sermons/sermon.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { bibleKnowledgeEntities } from "../src/shared/db/schema/bible_knowledge.js";
import { bibleVerseNotes } from "../src/shared/db/schema/bible_verse_notes.js";
import { newcomerProfiles } from "../src/shared/db/schema/newcomers.js";
import {
  readingPlanAssignments,
  readingPlanDays,
  readingPlans
} from "../src/shared/db/schema/reading_plans.js";
import {
  sermonDiscussionGuides,
  sermonDiscussionResponses
} from "../src/shared/db/schema/sermon_discussion_guides.js";
import { sermons } from "../src/shared/db/schema/sermons.js";

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/** Text no audit row may hold. */
export const privateText = "Synthetic private text kept out of audit rows.";

export const readingDay = {
  dayNumber: 1,
  title: "Day 1",
  description: "",
  references: [
    {
      bookId: "john",
      chapter: 3,
      startVerse: 1,
      endVerse: 3,
      referenceLabel: "John 3:1-3"
    }
  ]
};

export type ContentFixture = Awaited<ReturnType<typeof contentFixture>>;

/**
 * The content services on Postgres repositories, with an admin and a
 * published sermon of their own. The pool names itself, so a test can tell
 * its own waiting sessions from those of the files running beside it.
 */
export async function contentFixture() {
  const applicationName = `content-${randomUUID()}`;
  const url = new URL(testDatabaseUrl!);
  url.searchParams.set("application_name", applicationName);
  const { db, close } = createManagedDb(url.toString());
  const tag = randomUUID();
  const [admin] = await db
    .insert(adminUsers)
    .values({
      email: `content-${tag}@example.com`,
      name: "Synthetic Content Admin",
      role: "viewer",
      passwordHash: "not-a-real-hash"
    })
    .returning({ id: adminUsers.id });
  const [sermon] = await db
    .insert(sermons)
    .values({
      title: `Synthetic sermon ${tag}`,
      speaker: "Synthetic Speaker",
      sermonDate: new Date("2026-07-05T18:00:00.000Z"),
      status: "published"
    })
    .returning({ id: sermons.id });
  const adminId = admin!.id;
  const sermonId = sermon!.id;
  const published = { getById: async () => ({ status: "published" }) };
  const sermonService = {
    ...published,
    getPublishedById: published.getById
  } as unknown as SermonService;
  const guideRepository = new PostgresSermonDiscussionGuideRepository(db);
  const newcomers = new NewcomerService(
    new PostgresNewcomerRepository(db),
    { userExists: async () => true }
  );
  const plans = new ReadingPlanService(new PostgresReadingPlanRepository(db), {
    memberExists: async () => true
  });
  const guides = new SermonDiscussionGuideService(
    guideRepository,
    sermonService,
    { exists: async () => true }
  );
  const knowledge = new BibleKnowledgeService(
    new PostgresBibleKnowledgeRepository(db)
  );
  const notes = new BibleVerseNoteService(
    new PostgresBibleVerseNoteRepository(db)
  );
  const entityKey = { id: `synthetic-${tag}`, locale: "en", translationId: "web" };

  return {
    db,
    applicationName,
    adminId,
    sermonId,
    tag,
    entityKey,
    guideRepository,
    newcomers,
    plans,
    guides,
    knowledge,
    notes,
    newcomer: async () =>
      (
        await newcomers.create({
          clientRequestId: randomUUID(),
          displayName: `Synthetic Friend ${tag}`,
          email: "synthetic.friend@example.com",
          preferredLanguage: "en",
          source: "app",
          interest: privateText
        })
      ).id,
    plan: async () =>
      (
        await plans.createPlan(
          {
            clientRequestId: randomUUID(),
            title: `Synthetic plan ${tag}`,
            description: privateText,
            status: "draft",
            visibility: "public",
            locale: "en",
            durationDays: 1
          },
          adminId
        )
      ).id,
    guide: async () =>
      (
        await guides.createGuide(
          {
            clientRequestId: randomUUID(),
            sermonId,
            sourceLocale: "en",
            title: "Synthetic guide",
            summary: privateText,
            status: "review",
            audienceType: "public",
            questions: [],
            actionSteps: [],
            prayerPrompts: ["Synthetic prayer."],
            generatedMetadata: {}
          },
          adminId
        )
      ).id,
    entity: () =>
      knowledge.create(
        {
          id: entityKey.id,
          type: "place",
          locale: "en",
          translationId: "web",
          name: "Synthetic Place",
          category: "Synthetic",
          summary: "Synthetic summary.",
          description: "Synthetic description.",
          sections: [],
          aliases: [],
          verseAliases: {},
          status: "draft"
        },
        adminId
      ),
    note: async () =>
      (
        await notes.create(
          {
            clientRequestId: randomUUID(),
            verseId: "rom.8.28",
            bookId: "rom",
            chapter: 8,
            verse: 28,
            content: privateText
          },
          {
            type: "external",
            externalUserId: `ext_${tag}`,
            displayName: "Synthetic Reader"
          }
        )
      ).id,
    // The admin's audit rows; a guest's own submission has no actor.
    audits: () =>
      db
        .select({
          action: auditLogs.action,
          resourceId: auditLogs.resourceId,
          beforeJson: auditLogs.beforeJson,
          afterJson: auditLogs.afterJson
        })
        .from(auditLogs)
        .where(eq(auditLogs.actorUserId, adminId)),
    async cleanUp() {
      const newcomerIds = await db
        .delete(newcomerProfiles)
        .where(eq(newcomerProfiles.displayName, `Synthetic Friend ${tag}`))
        .returning({ id: newcomerProfiles.id });
      if (newcomerIds.length > 0) {
        await db.delete(auditLogs).where(
          inArray(
            auditLogs.resourceId,
            newcomerIds.map(({ id }) => id)
          )
        );
      }
      const planIds = db
        .select({ id: readingPlans.id })
        .from(readingPlans)
        .where(sql`${readingPlans.title} like ${`Synthetic plan ${tag}%`}`);
      await db
        .delete(readingPlanAssignments)
        .where(inArray(readingPlanAssignments.planId, planIds));
      await db
        .delete(readingPlans)
        .where(sql`${readingPlans.title} like ${`Synthetic plan ${tag}%`}`);
      await db
        .delete(bibleKnowledgeEntities)
        .where(eq(bibleKnowledgeEntities.id, entityKey.id));
      await db
        .delete(bibleVerseNotes)
        .where(eq(bibleVerseNotes.externalUserId, `ext_${tag}`));
      await db.delete(sermons).where(eq(sermons.id, sermonId));
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, adminId));
      await db.delete(adminUsers).where(eq(adminUsers.id, adminId));
      await close();
    }
  };
}

/** Every row the content changes write, but for their audits. */
export async function contentRows({ db, tag, sermonId, entityKey }: ContentFixture) {
  const newcomers = await db.query.newcomerProfiles.findMany({
    where: eq(newcomerProfiles.displayName, `Synthetic Friend ${tag}`)
  });
  const followUps = newcomers[0]
    ? await db.query.newcomerFollowUps.findMany({
        where: (table) => eq(table.newcomerId, newcomers[0]!.id)
      })
    : [];
  const plans = await db
    .select()
    .from(readingPlans)
    .where(sql`${readingPlans.title} like ${`Synthetic plan ${tag}%`}`);
  const planIds = plans.map(({ id }) => id);
  const guides = await db
    .select()
    .from(sermonDiscussionGuides)
    .where(eq(sermonDiscussionGuides.sermonId, sermonId));
  const guideIds = guides.map(({ id }) => id);
  return {
    newcomers,
    followUps,
    plans,
    days: planIds.length
      ? await db
          .select()
          .from(readingPlanDays)
          .where(inArray(readingPlanDays.planId, planIds))
      : [],
    assignments: planIds.length
      ? await db
          .select()
          .from(readingPlanAssignments)
          .where(inArray(readingPlanAssignments.planId, planIds))
      : [],
    guides,
    responses: guideIds.length
      ? await db
          .select()
          .from(sermonDiscussionResponses)
          .where(inArray(sermonDiscussionResponses.guideId, guideIds))
      : [],
    entities: await db
      .select()
      .from(bibleKnowledgeEntities)
      .where(eq(bibleKnowledgeEntities.id, entityKey.id)),
    notes: await db
      .select()
      .from(bibleVerseNotes)
      .where(eq(bibleVerseNotes.externalUserId, `ext_${tag}`))
  };
}

/** Waits until one of the fixture's own sessions waits for a lock. */
export async function waitForBlockedSession({
  db,
  applicationName
}: ContentFixture) {
  await vi.waitFor(
    async () => {
      const waiting = await db.execute(sql`
        select 1 from pg_stat_activity
        where application_name = ${applicationName}
          and wait_event_type = 'Lock'`);
      expect(waiting.rows).toHaveLength(1);
    },
    { timeout: 4000, interval: 20 }
  );
}

/**
 * Runs second while first, which audits its change, holds its transaction
 * open at the audit write. Second must wait for a lock first holds; first
 * then commits and both finish.
 */
export async function whileFirstIsOpen<A, B>(
  fixture: ContentFixture,
  first: () => Promise<A>,
  second: () => Promise<B>
) {
  const record = PostgresAuditRepository.prototype.record;
  let reachedAudit!: () => void;
  let release!: () => void;
  const atAudit = new Promise<void>((resolve) => (reachedAudit = resolve));
  const released = new Promise<void>((resolve) => (release = resolve));
  const spy = vi
    .spyOn(PostgresAuditRepository.prototype, "record")
    .mockImplementationOnce(async function (
      this: PostgresAuditRepository,
      row
    ) {
      reachedAudit();
      await released;
      return record.call(this, row);
    });
  const firstRun = first();
  // A first that fails before its audit must not leave the test waiting.
  await Promise.race([atAudit, firstRun]);
  const secondRun = second();
  const settled = Promise.allSettled([firstRun, secondRun]);
  try {
    await waitForBlockedSession(fixture);
  } finally {
    release();
    await settled;
    spy.mockRestore();
  }
  return settled;
}
