import { randomUUID } from "node:crypto";
import {
  lifePostCreateRequestSchema,
  type LifePost,
  type LifePostType
} from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { LifePostWriteService } from "../src/modules/life/life_post_write.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { publicPosts } from "../src/shared/db/schema/life.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  service: LifePostWriteService;
  title: string;
  // The post the change is made to, when it exists beforehand.
  post: LifePost | null;
};

const actorUserId = randomUUID();
const notification = {
  title: "Life update",
  body: "Synthetic publish copy.",
  sourceLocale: "zh-Hans" as const
};

const context = (post: LifePost) => ({
  canPublish: true,
  expectedRevision: post.revision,
  actorUserId
});

function createDraft(type: LifePostType = "announcement") {
  return async (fixture: Fixture) => {
    fixture.post = await fixture.service.create(
      lifePostCreateRequestSchema.parse({
        clientRequestId: randomUUID(),
        type,
        title: fixture.title,
        body: "Synthetic body."
      }),
      actorUserId
    );
  };
}

async function published(fixture: Fixture) {
  await createDraft()(fixture);
  fixture.post = await fixture.service.publish(
    fixture.post!.id,
    { visibility: "public", notifyApp: false },
    context(fixture.post!)
  );
}

/**
 * A Life post change and its audit row commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const lifePostChanges: {
  change: string;
  action: string;
  prepare: (fixture: Fixture) => Promise<unknown>;
  run: (fixture: Fixture) => Promise<unknown>;
  before: string[];
  after: string[];
}[] = [
  {
    change: "a create",
    action: "life_post.create",
    prepare: async () => undefined,
    run: createDraft(),
    before: [],
    after: ["draft private r0"]
  },
  {
    change: "an edit",
    action: "life_post.update",
    prepare: createDraft(),
    run: ({ service, post }) =>
      service.update(post!.id, { body: "Edited." }, context(post!)),
    before: ["draft private r0"],
    after: ["draft private r1"]
  },
  {
    change: "a publish",
    action: "life_post.publish",
    prepare: createDraft(),
    run: ({ service, post }) =>
      service.publish(
        post!.id,
        { visibility: "public", notifyApp: true, notification },
        context(post!)
      ),
    before: ["draft private r0"],
    after: ["published public r1"]
  },
  {
    change: "a weekly bulletin publish",
    action: "life_post.publish",
    prepare: createDraft("weekly_bulletin"),
    run: ({ service, post }) =>
      service.publish(
        post!.id,
        { visibility: "public", notifyApp: true, notification },
        context(post!)
      ),
    before: ["draft private r0"],
    after: ["published public r1"]
  },
  {
    change: "a review submission",
    action: "life_post.submit_review",
    prepare: createDraft(),
    run: ({ service, post }) => service.submitReview(post!.id, context(post!)),
    before: ["draft private r0"],
    after: ["needs_review private r1"]
  },
  {
    change: "a return to draft",
    action: "life_post.return_draft",
    prepare: async (fixture) => {
      await createDraft()(fixture);
      fixture.post = await fixture.service.submitReview(
        fixture.post!.id,
        context(fixture.post!)
      );
    },
    run: ({ service, post }) => service.returnDraft(post!.id, context(post!)),
    before: ["needs_review private r1"],
    after: ["draft private r2"]
  },
  {
    change: "an archive",
    action: "life_post.archive",
    prepare: createDraft(),
    run: ({ service, post }) => service.archive(post!.id, context(post!)),
    before: ["draft private r0"],
    after: ["archived private r1"]
  },
  {
    change: "withdrawing a published post",
    action: "life_post.return_draft",
    prepare: published,
    run: ({ service, post }) => service.returnDraft(post!.id, context(post!)),
    before: ["published public r1"],
    after: ["draft public r2"]
  },
  {
    change: "a delete",
    action: "life_post.delete",
    prepare: createDraft(),
    run: ({ service, post }) => service.delete(post!.id, context(post!)),
    before: ["draft private r0"],
    after: []
  }
];

describeIfDatabase("Life post audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(lifePostChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, prepare, run, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const fixture: Fixture = {
        service: new LifePostWriteService(new PostgresLifePostRepository(db), {
          assertPublicImageReference: async () => undefined
        }),
        title: `Life audit atomicity ${randomUUID()}`,
        post: null
      };
      const postIds = async () => [
        ...new Set([
          ...(
            await db
              .select({ id: publicPosts.id })
              .from(publicPosts)
              .where(eq(publicPosts.title, fixture.title))
          ).map((row) => row.id),
          ...(fixture.post ? [fixture.post.id] : [])
        ])
      ];
      const state = async () =>
        (
          await db
            .select()
            .from(publicPosts)
            .where(eq(publicPosts.title, fixture.title))
        ).map((row) => `${row.status} ${row.visibility} r${row.revision}`);
      const auditRows = async () => {
        const ids = await postIds();
        return ids.length === 0
          ? []
          : db
              .select({
                actorUserId: auditLogs.actorUserId,
                afterJson: auditLogs.afterJson
              })
              .from(auditLogs)
              .where(
                and(
                  eq(auditLogs.action, action),
                  inArray(auditLogs.resourceId, ids)
                )
              );
      };

      try {
        await prepare(fixture);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        await expect(auditRows()).resolves.toEqual([]);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        const rows = await auditRows();
        expect(rows).toHaveLength(1);
        expect(rows[0]?.actorUserId).toBe(actorUserId);
      } finally {
        const ids = await postIds();
        if (ids.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
          await db.delete(publicPosts).where(inArray(publicPosts.id, ids));
        }
      }
    }
  );
});
