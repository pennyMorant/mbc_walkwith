import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sermonDiscussionResponseCreateRecord } from "../src/modules/sermon-discussion-guides/sermon_discussion_response_client_request.js";
import {
  readingPlanAssignments,
  readingPlans
} from "../src/shared/db/schema/reading_plans.js";
import {
  contentFixture,
  contentRows,
  readingDay,
  testDatabaseUrl,
  waitForBlockedSession,
  whileFirstIsOpen,
  type ContentFixture
} from "./content_postgres_test_support.js";

const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const viewer = { userType: "external" as const, userId: "ext_synthetic" };

/**
 * Two changes at once: the second waits for the first and then decides on
 * what the first left, not on what it read before.
 */
describeIfDatabase("overlapping content changes in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function withFixture(run: (fixture: ContentFixture) => Promise<void>) {
    const fixture = await contentFixture();
    try {
      await run(fixture);
    } finally {
      await fixture.cleanUp();
    }
  }

  const readyPlan = async ({ plan, plans, adminId }: ContentFixture) => {
    const id = await plan();
    await plans.upsertDay(id, readingDay, adminId);
    return id;
  };

  // A published one-day plan someone has open, and the write of its day.
  const openPlan = async (fixture: ContentFixture) => {
    const { plans, adminId } = fixture;
    const planId = await readyPlan(fixture);
    await plans.updatePlan(planId, { status: "published" }, adminId);
    const assignment = await plans.selfAssign(planId, viewer);
    const [day] = await plans.listAdminDays(planId);
    const complete = () =>
      plans.updateDayProgress(assignment.id, day!.id, viewer, {
        status: "completed",
        note: ""
      });
    const current = async () =>
      (await plans.getAssignmentDetail(assignment.id, viewer)).assignment;
    return { planId, assignment, complete, current };
  };

  it("keeps a newcomer status set while a follow-up is saved", () =>
    withFixture(async (fixture) => {
      const { newcomers, adminId } = fixture;
      const id = await fixture.newcomer();
      const [updated, followedUp] = await whileFirstIsOpen(
        fixture,
        () => newcomers.update(id, { status: "invited_to_group" }, adminId),
        () =>
          newcomers.createFollowUp(id, null, {
            clientRequestId: randomUUID(),
            note: "Synthetic call.",
            status: "completed"
          })
      );
      expect(updated.status).toBe("fulfilled");
      expect(followedUp.status).toBe("fulfilled");
      const rows = await contentRows(fixture);
      expect(rows.followUps).toHaveLength(1);
      expect(rows.newcomers[0]!.status).toBe("invited_to_group");
    }));

  it("does not assign a plan that is being paused", () =>
    withFixture(async (fixture) => {
      const { plans, adminId } = fixture;
      const id = await readyPlan(fixture);
      await plans.updatePlan(id, { status: "published" }, adminId);
      const [paused, assigned] = await whileFirstIsOpen(
        fixture,
        () => plans.updatePlan(id, { status: "paused" }, adminId),
        () => plans.selfAssign(id, viewer)
      );
      expect(paused.status).toBe("fulfilled");
      expect(assigned).toMatchObject({
        reason: { code: "reading_plan_not_found" }
      });
      expect((await contentRows(fixture)).assignments).toEqual([]);
    }));

  it("does not change the days of a plan that is being published", () =>
    withFixture(async (fixture) => {
      const { plans, adminId } = fixture;
      const id = await readyPlan(fixture);
      const [published, edited] = await whileFirstIsOpen(
        fixture,
        () => plans.updatePlan(id, { status: "published" }, adminId),
        () =>
          plans.upsertDay(id, { ...readingDay, title: "Late edit" }, adminId)
      );
      expect(published.status).toBe("fulfilled");
      expect(edited).toMatchObject({
        reason: { code: "reading_plan_transition_invalid" }
      });
      expect((await contentRows(fixture)).days[0]!.title).toBe("Day 1");
    }));

  it("saves no progress on a plan that is being paused", () =>
    withFixture(async (fixture) => {
      const { plans, adminId } = fixture;
      const { planId, complete, current } = await openPlan(fixture);
      const [paused, progressed] = await whileFirstIsOpen(
        fixture,
        () => plans.updatePlan(planId, { status: "paused" }, adminId),
        complete
      );
      expect(paused.status).toBe("fulfilled");
      expect(progressed).toMatchObject({
        reason: { code: "reading_plan_progress_closed" }
      });
      expect(await current()).toMatchObject({
        status: "not_started",
        progress: []
      });
    }));

  it("saves no progress on an assignment that is being abandoned", () =>
    withFixture(async (fixture) => {
      const { db } = fixture;
      const { assignment, complete, current } = await openPlan(fixture);
      // Abandoning writes no audit row to hold it open at, so its
      // transaction is written out here.
      const { settled } = await db.transaction(async (transaction) => {
        await transaction
          .update(readingPlanAssignments)
          .set({ status: "abandoned", endedAt: new Date() })
          .where(eq(readingPlanAssignments.id, assignment.id));
        const settled = Promise.allSettled([complete()]);
        await waitForBlockedSession(fixture);
        // Wrapped, so the commit does not wait for the progress it blocks.
        return { settled };
      });
      expect((await settled)[0]).toMatchObject({
        reason: { code: "reading_plan_progress_closed" }
      });
      expect(await current()).toMatchObject({
        status: "abandoned",
        progress: []
      });
    }));

  it("saves progress while the plan is being assigned to someone else", () =>
    withFixture(async (fixture) => {
      const { planId, complete, current } = await openPlan(fixture);
      // The lock an open assignment holds on its plan.
      await fixture.db.transaction(async (transaction) => {
        await transaction
          .select()
          .from(readingPlans)
          .where(eq(readingPlans.id, planId))
          .for("share");
        await Promise.race([
          complete(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("progress waited")), 3000)
          )
        ]);
      });
      expect((await current()).status).toBe("completed");
    }));

  it("keeps both of two edits to a Bible knowledge entry", () =>
    withFixture(async (fixture) => {
      const { knowledge, entityKey, adminId } = fixture;
      await fixture.entity();
      await whileFirstIsOpen(
        fixture,
        () => knowledge.update(entityKey, { name: "First edit" }, adminId),
        () => knowledge.update(entityKey, { summary: "Second edit" }, adminId)
      );
      expect((await contentRows(fixture)).entities[0]).toMatchObject({
        name: "First edit",
        summary: "Second edit"
      });
      const second = (await fixture.audits()).find(
        ({ afterJson }) =>
          (afterJson as { summary: string }).summary === "Second edit"
      );
      expect(second!.beforeJson).toMatchObject({ name: "First edit" });
    }));

  it("creates a Bible knowledge entry once when two admins create it", () =>
    withFixture(async (fixture) => {
      const [first, second] = await whileFirstIsOpen(
        fixture,
        fixture.entity,
        fixture.entity
      );
      expect(first.status).toBe("fulfilled");
      expect(second).toMatchObject({
        reason: { code: "bible_knowledge_already_exists", statusCode: 409 }
      });
      expect((await contentRows(fixture)).entities).toHaveLength(1);
      expect(await fixture.audits()).toHaveLength(1);
    }));

  it("saves no response to a guide that is being withdrawn", () =>
    withFixture(async (fixture) => {
      const { guides, adminId } = fixture;
      const id = await fixture.guide();
      await guides.updateGuide(
        id,
        { status: "published", expectedRevision: 0 },
        adminId
      );
      const [archived, responded] = await whileFirstIsOpen(
        fixture,
        () =>
          guides.updateGuide(
            id,
            { status: "archived", expectedRevision: 1 },
            adminId
          ),
        () =>
          guides.createResponse(id, viewer, {
            clientRequestId: randomUUID(),
            status: "private",
            content: "Synthetic answer."
          })
      );
      expect(archived.status).toBe("fulfilled");
      expect(responded).toMatchObject({
        reason: { code: "sermon_discussion_guide_not_found" }
      });
      expect((await contentRows(fixture)).responses).toEqual([]);
    }));

  it("hides a response once when two admins hide it", () =>
    withFixture(async (fixture) => {
      const { guides, guideRepository, adminId } = fixture;
      const response = await guideRepository.createResponse(
        sermonDiscussionResponseCreateRecord(await fixture.guide(), viewer, {
          clientRequestId: randomUUID(),
          status: "shared_with_group",
          content: "Synthetic answer."
        }),
        () => undefined
      );
      const hide = () => guides.hideResponse(response!.value.id, adminId);
      const [first, second] = await whileFirstIsOpen(fixture, hide, hide);
      expect(first.status).toBe("fulfilled");
      expect(second).toMatchObject({
        reason: { code: "sermon_discussion_response_not_found" }
      });
      const hides = (await fixture.audits()).filter(
        ({ action }) => action === "sermon_discussion_response.hide"
      );
      expect(hides).toHaveLength(1);
    }));

  it("keeps one open assignment when a plan is assigned twice at once", () =>
    withFixture(async (fixture) => {
      const { plans, adminId } = fixture;
      const planId = await readyPlan(fixture);
      await plans.updatePlan(planId, { status: "published" }, adminId);
      const assign = () =>
        plans.createAssignment(
          { planId, ...viewer, sourceType: "admin" },
          adminId
        );
      const [first, second] = await whileFirstIsOpen(fixture, assign, assign);
      expect(first.status).toBe("fulfilled");
      expect(second).toEqual(first);
      const assigned = (await fixture.audits()).filter(
        ({ action }) => action === "reading_plan.assignment.create"
      );
      expect(assigned).toHaveLength(1);
    }));
});
