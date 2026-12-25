import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sermonDiscussionResponseCreateRecord } from "../src/modules/sermon-discussion-guides/sermon_discussion_response_client_request.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import {
  contentFixture,
  contentRows,
  privateText,
  readingDay,
  testDatabaseUrl,
  type ContentFixture
} from "./content_postgres_test_support.js";

const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type AuditedChange = {
  action: string;
  // The row written with it for what else the change moved.
  alsoAudits?: string;
  // Makes what the change needs and returns its id.
  prepare: (fixture: ContentFixture) => Promise<string>;
  run: (fixture: ContentFixture, id: string) => Promise<unknown>;
};

const publishedPlan = async (fixture: ContentFixture) => {
  const { plans, adminId } = fixture;
  const id = await fixture.plan();
  await plans.upsertDay(id, readingDay, adminId);
  await plans.updatePlan(id, { status: "published" }, adminId);
  return id;
};

const nothing = async () => "";

const auditedChanges: AuditedChange[] = [
  {
    action: "newcomer.update",
    prepare: ({ newcomer }) => newcomer(),
    run: ({ newcomers, adminId }, id) =>
      newcomers.update(id, { status: "assigned" }, adminId)
  },
  {
    // Also moves the newcomer from new to contacted.
    action: "newcomer.follow_up.create",
    alsoAudits: "newcomer.update",
    prepare: ({ newcomer }) => newcomer(),
    run: ({ newcomers, adminId }, id) =>
      newcomers.createFollowUp(
        id,
        { id: adminId, name: "Synthetic Content Admin" },
        { clientRequestId: randomUUID(), note: privateText, status: "completed" }
      )
  },
  {
    action: "reading_plan.create",
    prepare: nothing,
    run: ({ plan }) => plan()
  },
  {
    action: "reading_plan.update",
    prepare: ({ plan }) => plan(),
    run: ({ plans, adminId }, id) =>
      plans.updatePlan(id, { description: "Edited." }, adminId)
  },
  {
    action: "reading_plan.day.upsert",
    prepare: ({ plan }) => plan(),
    run: ({ plans, adminId }, id) => plans.upsertDay(id, readingDay, adminId)
  },
  {
    action: "reading_plan.assignment.create",
    prepare: publishedPlan,
    run: ({ plans, adminId }, planId) =>
      plans.createAssignment(
        {
          planId,
          userType: "external",
          userId: "ext_synthetic",
          sourceType: "admin"
        },
        adminId
      )
  },
  {
    action: "sermon_discussion_guide.create",
    prepare: nothing,
    run: ({ guide }) => guide()
  },
  {
    action: "sermon_discussion_guide.publish",
    prepare: ({ guide }) => guide(),
    run: ({ guides, adminId }, id) =>
      guides.updateGuide(
        id,
        { status: "published", expectedRevision: 0 },
        adminId
      )
  },
  {
    action: "sermon_discussion_response.hide",
    // The API saves private responses only, so the shared one is made here.
    prepare: async ({ guide, guideRepository }) => {
      const response = await guideRepository.createResponse(
        sermonDiscussionResponseCreateRecord(
          await guide(),
          { userType: "external", userId: "ext_synthetic" },
          {
            clientRequestId: randomUUID(),
            status: "shared_with_group",
            content: privateText
          }
        ),
        () => undefined
      );
      return response!.value.id;
    },
    run: ({ guides, adminId }, id) => guides.hideResponse(id, adminId)
  },
  {
    action: "bible_knowledge.create",
    prepare: nothing,
    run: ({ entity }) => entity()
  },
  {
    action: "bible_knowledge.update",
    prepare: async ({ entity }) => (await entity()).id,
    run: ({ knowledge, entityKey, adminId }) =>
      knowledge.update(entityKey, { summary: "Edited." }, adminId)
  },
  {
    action: "bible_knowledge.delete",
    prepare: async ({ entity }) => (await entity()).id,
    run: ({ knowledge, entityKey, adminId }) =>
      knowledge.delete(entityKey, adminId)
  },
  {
    action: "bible_verse_note.hide",
    prepare: ({ note }) => note(),
    run: ({ notes, adminId }, id) =>
      notes.hide(id, { hiddenReason: privateText }, adminId)
  },
  {
    action: "bible_verse_note.restore",
    prepare: async ({ note, notes, adminId }) => {
      const id = await note();
      await notes.hide(id, {}, adminId);
      return id;
    },
    run: ({ notes, adminId }, id) => notes.restore(id, adminId)
  }
];

/**
 * An admin change to newcomers, reading plans, discussion guides, Bible
 * knowledge or verse notes and its audit row commit in one transaction:
 * when the audit insert fails, the change rolls back, and the retry makes
 * it once and audits it once.
 */
describeIfDatabase("content audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $action back with its failed audit and audits the retry once",
    async ({ action, alsoAudits, prepare, run }) => {
      const fixture = await contentFixture();
      try {
        const id = await prepare(fixture);
        const rowsBefore = await contentRows(fixture);
        const auditsBefore = await fixture.audits();

        vi.spyOn(
          PostgresAuditRepository.prototype,
          "recordAll"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture, id)).rejects.toThrow(
          "audit store unavailable"
        );
        expect(await contentRows(fixture)).toEqual(rowsBefore);
        expect(await fixture.audits()).toEqual(auditsBefore);

        await run(fixture, id);
        expect(await contentRows(fixture)).not.toEqual(rowsBefore);
        const audits = await fixture.audits();
        expect(audits.map((row) => row.action).sort()).toEqual(
          [
            ...auditsBefore.map((row) => row.action),
            action,
            ...(alsoAudits ? [alsoAudits] : [])
          ].sort()
        );
        expect(JSON.stringify(audits)).not.toContain(privateText);
      } finally {
        await fixture.cleanUp();
      }
    }
  );
});
