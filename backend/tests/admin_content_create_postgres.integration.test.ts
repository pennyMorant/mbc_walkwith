import { randomUUID } from "node:crypto";
import {
  lifePostCreateRequestSchema,
  readingPlanCreateRequestSchema,
  sermonDiscussionGuideCreateRequestSchema
} from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { LifePostWriteService } from "../src/modules/life/life_post_write.service.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { PostgresReadingPlanRepository } from "../src/modules/reading-plans/postgres-reading-plan.repository.js";
import { ReadingPlanService } from "../src/modules/reading-plans/reading-plan.service.js";
import { PostgresSermonDiscussionGuideRepository } from "../src/modules/sermon-discussion-guides/postgres-sermon-discussion-guide.repository.js";
import { SermonDiscussionGuideService } from "../src/modules/sermon-discussion-guides/sermon-discussion-guide.service.js";
import type { SermonService } from "../src/modules/sermons/sermon.service.js";
import { createManagedDb, type AppDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import { mediaAssets } from "../src/shared/db/schema/media.js";
import { readingPlans } from "../src/shared/db/schema/reading_plans.js";
import { sermonDiscussionGuides } from "../src/shared/db/schema/sermon_discussion_guides.js";
import { sermons } from "../src/shared/db/schema/sermons.js";
import {
  newClientRequestColumns,
  openConnections
} from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Submission = { clientRequestId: string; title: string; text?: string };
type Context = {
  db: AppDb;
  // The image a post shows and the sermon a guide is about, both named by
  // this id.
  referenceId: string;
  // Throws once the image may not be shown and the sermon is gone.
  requireReference: () => Promise<void>;
};
type ContentCreate = {
  content: string;
  table: typeof publicPosts | typeof readingPlans | typeof sermonDiscussionGuides;
  action: string;
  evidenceKey: string;
  // Whether creating it checks another record.
  hasReference: boolean;
  submit: (context: Context, submission: Submission) => Promise<{ id: string }>;
};

const creates: ContentCreate[] = [
  {
    content: "a Life post",
    table: publicPosts,
    action: "life_post.create",
    evidenceKey: "lifePostId",
    hasReference: true,
    submit: (
      { db, referenceId, requireReference },
      { clientRequestId, title, text = "Synthetic text." }
    ) =>
      new LifePostWriteService(new PostgresLifePostRepository(db), {
        assertPublicImageReference: requireReference
      }).create(
        lifePostCreateRequestSchema.parse({
          clientRequestId,
          title,
          body: text,
          type: "event",
          startsAt: "2031-03-01T18:00:00.000Z",
          imageMediaId: referenceId
        }),
        null
      )
  },
  {
    content: "a reading plan",
    table: readingPlans,
    action: "reading_plan.create",
    evidenceKey: "planId",
    hasReference: false,
    submit: ({ db }, { clientRequestId, title, text = "Synthetic text." }) =>
      new ReadingPlanService(new PostgresReadingPlanRepository(db), {
        memberExists: async () => true
      }).createPlan(
        readingPlanCreateRequestSchema.parse({
          clientRequestId,
          title,
          description: text
        }),
        null
      )
  },
  {
    content: "a sermon discussion guide",
    table: sermonDiscussionGuides,
    action: "sermon_discussion_guide.create",
    evidenceKey: "guideId",
    hasReference: true,
    submit: (
      { db, referenceId, requireReference },
      { clientRequestId, title, text = "Synthetic text." }
    ) =>
      new SermonDiscussionGuideService(
        new PostgresSermonDiscussionGuideRepository(db),
        { getById: requireReferenceSermon(requireReference) } as unknown as SermonService,
        { exists: async () => true }
      ).createGuide(
        sermonDiscussionGuideCreateRequestSchema.parse({
          clientRequestId,
          title,
          summary: text,
          sermonId: referenceId
        }),
        null
      )
  }
];

function requireReferenceSermon(requireReference: () => Promise<void>) {
  return async () => {
    await requireReference();
    return { status: "published" };
  };
}

/**
 * A repeated or concurrent submission leaves one row and one audit row, and
 * gets the first one's record.
 */
describeIfDatabase.each(creates)(
  "submissions creating $content in Postgres",
  ({ table, action, evidenceKey, hasReference, submit }) => {
    async function withContext(
      run: (
        context: Context,
        test: {
          title: string;
          allow: (allowed: boolean) => void;
          created: () => Promise<{ ids: string[]; audited: string[] }>;
        }
      ) => Promise<void>
    ) {
      const { db, close } = createManagedDb(testDatabaseUrl!);
      const referenceId = randomUUID();
      const title = `Synthetic submission ${referenceId}`;
      let allowed = true;
      const rows = async () =>
        (
          await db.select({ id: table.id }).from(table).where(eq(table.title, title))
        ).map((row) => row.id);
      try {
        await db.insert(sermons).values({
          id: referenceId,
          title: "Synthetic sermon",
          speaker: "Synthetic Pastor",
          sermonDate: new Date("2026-07-05T18:00:00.000Z")
        });
        await db.insert(mediaAssets).values({
          ...newClientRequestColumns(),
          id: referenceId,
          kind: "image",
          storageKey: `synthetic/${referenceId}.png`,
          publicUrl: "",
          originalFileName: "synthetic.png",
          mimeType: "image/png",
          sizeBytes: 1
        });
        await run(
          {
            db,
            referenceId,
            requireReference: async () => {
              if (!allowed) throw new Error("the reference is gone");
            }
          },
          {
            title,
            allow: (value) => {
              allowed = value;
            },
            created: async () => {
              const ids = await rows();
              const audits = await db
                .select({ resourceId: auditLogs.resourceId })
                .from(auditLogs)
                .where(
                  and(
                    eq(auditLogs.action, action),
                    inArray(auditLogs.resourceId, [...ids, ""])
                  )
                );
              return {
                ids: ids.sort(),
                audited: audits.map((row) => row.resourceId!).sort()
              };
            }
          }
        );
      } finally {
        const ids = await rows();
        await db
          .delete(auditLogs)
          .where(inArray(auditLogs.resourceId, [...ids, ""]));
        await db.delete(table).where(eq(table.title, title));
        await db.delete(mediaAssets).where(eq(mediaAssets.id, referenceId));
        await db.delete(sermons).where(eq(sermons.id, referenceId));
        await close();
      }
    }

    it("creates one record for a repeated or concurrent submission and audits it once", () =>
      withContext(async (context, { title, created }) => {
        const repeatedId = randomUUID();
        const first = await submit(context, {
          clientRequestId: repeatedId,
          title
        });
        await expect(
          submit(context, { clientRequestId: repeatedId, title })
        ).resolves.toEqual(first);

        // Copies of one submission in flight at once wait on the submission
        // lock, and each later one finds the first's record.
        const concurrentId = randomUUID();
        await openConnections(context.db, 6);
        const [left, ...others] = await Promise.all(
          Array.from({ length: 6 }, () =>
            submit(context, { clientRequestId: concurrentId, title })
          )
        );
        expect(others).toEqual(others.map(() => left));

        await expect(
          submit(context, {
            clientRequestId: repeatedId,
            title,
            text: "Another text."
          })
        ).rejects.toMatchObject({
          code: "idempotency_conflict",
          statusCode: 409,
          evidence: { [evidenceKey]: first.id }
        });
        const ids = [first.id, left!.id].sort();
        expect(await created()).toEqual({ ids, audited: ids });
      }));

    it.runIf(hasReference)(
      "answers a retry even when what the record refers to is gone since",
      () =>
        withContext(async (context, { title, allow, created }) => {
          const submission = { clientRequestId: randomUUID(), title };
          const first = await submit(context, submission);
          allow(false);
          await expect(submit(context, submission)).resolves.toEqual(first);
          await expect(
            submit(context, { clientRequestId: randomUUID(), title })
          ).rejects.toThrow("the reference is gone");
          expect(await created()).toEqual({
            ids: [first.id],
            audited: [first.id]
          });
        })
    );
  }
);
