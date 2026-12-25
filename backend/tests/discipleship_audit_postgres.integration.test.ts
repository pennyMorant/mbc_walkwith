import { randomUUID } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { DiscipleshipService } from "../src/modules/discipleship/discipleship.service.js";
import { PostgresDiscipleshipRepository } from "../src/modules/discipleship/postgres-discipleship.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  discipleshipAssignments,
  discipleshipJourneys
} from "../src/shared/db/schema/discipleship.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
type TestDb = ReturnType<typeof createManagedDb>["db"];

const note = "Synthetic progress note kept out of audit rows.";
const taskInput = (title: string) => ({
  clientRequestId: randomUUID(),
  title,
  description: "",
  referenceType: "manual_review" as const,
  referenceId: "",
  required: true,
  position: 0
});

type Fixture = {
  db: TestDb;
  service: DiscipleshipService;
  actorId: string;
  userId: string;
  // Starts the title of every journey the test makes.
  title: string;
  journeyId: string;
  taskIds: string[];
  assignmentId: string;
};

const assign = ({ service, journeyId, userId, actorId }: Fixture) =>
  service.createAssignment(
    {
      clientRequestId: randomUUID(),
      journeyId,
      userId,
      sourceType: "member",
      sourceId: null,
      assigneeName: "Synthetic Leader"
    },
    actorId
  );

const complete = (fixture: Fixture, task: number) =>
  fixture.service.updateTaskProgress(
    fixture.assignmentId,
    fixture.taskIds[task]!,
    { status: "completed", note },
    fixture.actorId
  );

async function withFixture(run: (fixture: Fixture) => Promise<void>) {
  const { db, close } = createManagedDb(testDatabaseUrl!);
  const service = new DiscipleshipService(
    new PostgresDiscipleshipRepository(db),
    { exists: async () => true },
    { exists: async () => true },
    { userExists: async () => true }
  );
  const actorId = randomUUID();
  const title = `Synthetic journey ${randomUUID()}`;
  const journey = await service.createJourney(
    { clientRequestId: randomUUID(), title, description: "", status: "active" },
    actorId
  );
  const fixture: Fixture = {
    db,
    service,
    actorId,
    userId: randomUUID(),
    title,
    journeyId: journey.id,
    taskIds: [],
    assignmentId: ""
  };
  try {
    for (const title of ["First", "Second"]) {
      const task = await service.createTask(
        journey.id,
        taskInput(title),
        actorId
      );
      fixture.taskIds.push(task.id);
    }
    fixture.assignmentId = (await assign(fixture)).id;
    await run(fixture);
  } finally {
    await db
      .delete(discipleshipAssignments)
      .where(eq(discipleshipAssignments.userId, fixture.userId));
    await db
      .delete(discipleshipJourneys)
      .where(like(discipleshipJourneys.title, `${title}%`));
    await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actorId));
    await close();
  }
}

/** Everything the changes below touch, to compare before and after. */
async function state({ service, userId, journeyId, title }: Fixture) {
  return {
    assignments: (await service.listAssignments({ userId, limit: 10 })).items.map(
      ({ status, completedTaskCount }) => ({ status, completedTaskCount })
    ),
    stages: (await service.listStagesForJourney(journeyId)).length,
    tasks: (await service.listTasksForJourney(journeyId)).length,
    journeys: (
      await service.listJourneys({ query: title, limit: 100 })
    ).items
      .map((journey) => journey.title)
      .sort()
  };
}

describeIfDatabase("discipleship changes in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<{ action: string; run: (fixture: Fixture) => Promise<unknown> }>([
    {
      action: "discipleship.journey.create",
      run: ({ service, title, actorId }) =>
        service.createJourney(
          { clientRequestId: randomUUID(), title, description: "", status: "draft" },
          actorId
        )
    },
    {
      action: "discipleship.journey.update",
      run: ({ service, title, journeyId, actorId }) =>
        service.updateJourney(
          journeyId,
          { title: `${title} renamed` },
          actorId
        )
    },
    {
      action: "discipleship.stage.create",
      run: ({ service, journeyId, actorId }) =>
        service.createStage(
          journeyId,
          { clientRequestId: randomUUID(), title: "Synthetic stage", description: "", position: 0 },
          actorId
        )
    },
    {
      action: "discipleship.task.create",
      run: ({ service, journeyId, actorId }) =>
        service.createTask(journeyId, taskInput("Third"), actorId)
    },
    { action: "discipleship.assignment.create", run: assign },
    {
      action: "discipleship.task_progress.update",
      run: (fixture) => complete(fixture, 0)
    }
  ])(
    "rolls $action back with its failed audit and audits the retry once",
    ({ action, run }) =>
      withFixture(async (fixture) => {
        const audits = async () =>
          (
            await fixture.db
              .select()
              .from(auditLogs)
              .where(eq(auditLogs.actorUserId, fixture.actorId))
          ).filter((row) => row.action === action);
        const before = await state(fixture);
        const auditedBefore = (await audits()).length;
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "recordAll"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));

        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        expect(await state(fixture)).toEqual(before);
        expect(await audits()).toHaveLength(auditedBefore);

        await run(fixture);
        expect(await state(fixture)).not.toEqual(before);
        const rows = await audits();
        expect(rows).toHaveLength(auditedBefore + 1);
        expect(JSON.stringify(rows)).not.toContain(note);
      })
  );

  it("completes the assignment when its last two tasks finish at once", () =>
    withFixture(async (fixture) => {
      const { db, service, userId, assignmentId } = fixture;
      let started!: Promise<unknown>;
      await db.transaction(async (transaction) => {
        await transaction
          .select()
          .from(discipleshipAssignments)
          .where(eq(discipleshipAssignments.id, assignmentId))
          .for("update");
        started = Promise.all([complete(fixture, 0), complete(fixture, 1)]);
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      await started;

      const { items } = await service.listAssignments({ userId, limit: 10 });
      expect(items[0]).toMatchObject({
        status: "completed",
        completedTaskCount: 2
      });
    }));

  it("assigns nobody to a journey paused while the assignment waited", () =>
    withFixture(async (fixture) => {
      const { db, service, journeyId, userId } = fixture;
      let started!: Promise<unknown>;
      await db.transaction(async (transaction) => {
        await transaction
          .update(discipleshipJourneys)
          .set({ status: "paused" })
          .where(eq(discipleshipJourneys.id, journeyId));
        started = assign(fixture).catch((error: unknown) => error);
        await new Promise((resolve) => setTimeout(resolve, 300));
      });

      expect(await started).toMatchObject({
        code: "discipleship_assignment_closed"
      });
      const { items } = await service.listAssignments({ userId, limit: 10 });
      expect(items).toHaveLength(1);
    }));
});
