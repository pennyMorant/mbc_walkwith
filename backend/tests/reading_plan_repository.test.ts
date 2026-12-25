import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryReadingPlanRepository } from "../src/modules/reading-plans/in-memory-reading-plan.repository.js";
import {
  readingPlanAudit,
  readingPlanDayAudit
} from "../src/modules/reading-plans/reading_plan_audit.js";
import { newClientRequest } from "./client_request_test_helpers.js";

describe("reading plan repository concurrency guards", () => {
  it("rejects a stale status write and keeps a closed attempt immutable", async () => {
    const { repository, assignment } = await assignedPlan();

    const abandoned = await repository.updateAssignmentStatus(
      assignment.id,
      "not_started",
      "abandoned"
    );
    const staleResume = await repository.updateAssignmentStatus(
      assignment.id,
      "not_started",
      "active"
    );

    expect(abandoned?.status).toBe("abandoned");
    expect(staleResume).toBeNull();
    expect((await repository.getAssignmentById(assignment.id))?.status).toBe(
      "abandoned"
    );
  });

  it("refuses progress after an attempt closes", async () => {
    const { repository, day, assignment } = await assignedPlan();
    await repository.updateAssignmentStatus(
      assignment.id,
      "not_started",
      "abandoned"
    );

    const result = await repository.upsertDayProgress(
      assignment.id,
      day.id,
      { status: "completed", note: "Late write" }
    );

    expect(result).toEqual({ kind: "closed" });
    expect(
      (await repository.getAssignmentById(assignment.id))?.progress
    ).toEqual([]);
  });

  it("completes an assignment at the length it was assigned with", async () => {
    const { repository, plan, day, assignment } = await assignedPlan();
    // The service refuses this; the assignment's own length must still rule.
    await repository.updatePlan(
      plan.id,
      { durationDays: 2 },
      () => undefined,
      (updated) => readingPlanAudit(null, "reading_plan.update", updated)
    );

    await repository.upsertDayProgress(assignment.id, day.id, {
      status: "completed",
      note: ""
    });

    expect(await repository.getAssignmentById(assignment.id)).toMatchObject({
      status: "completed",
      planDurationDays: 1
    });
  });
});

async function assignedPlan() {
  const repository = new InMemoryReadingPlanRepository(
    new InMemoryAuditRepository()
  );
  const { value: plan } = await repository.createPlan(
    {
      title: "Plan",
      description: "Description",
      status: "draft",
      visibility: "public",
      locale: "en",
      durationDays: 1
    },
    newClientRequest(),
    (created) => readingPlanAudit(null, "reading_plan.create", created)
  );
  const day = await repository.upsertDay(
    plan.id,
    { dayNumber: 1, title: "Day 1", description: "", references: [] },
    () => undefined,
    (saved) => readingPlanDayAudit(null, saved)
  );
  await repository.updatePlan(
    plan.id,
    { status: "published" },
    () => undefined,
    (updated) => readingPlanAudit(null, "reading_plan.update", updated)
  );
  const assignment = await repository.createAssignment(
    {
      planId: plan.id,
      userType: "external",
      userId: "ext_concurrency_test",
      sourceType: "self",
      sourceId: null
    },
    () => undefined,
    null
  );
  return { repository, plan, day: day!, assignment: assignment! };
}
