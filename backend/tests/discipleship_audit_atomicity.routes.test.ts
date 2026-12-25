import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  discipleshipAssignmentSchema,
  discipleshipJourneySchema,
  discipleshipTaskSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type Ids = {
  memberId: string;
  journeyId: string;
  taskId: string;
  assignmentId: string;
};

const note = "Synthetic progress note that stays out of audit rows.";
const task = () => ({
  clientRequestId: randomUUID(),
  title: "Synthetic task",
  referenceType: "manual_review"
});

const changes: {
  action: string;
  method: "POST" | "PATCH";
  path: (ids: Ids) => string;
  payload: (ids: Ids) => Record<string, unknown>;
}[] = [
  {
    action: "discipleship.journey.create",
    method: "POST",
    path: () => "journeys",
    payload: () => ({
      clientRequestId: randomUUID(),
      title: "Another synthetic journey",
      status: "draft"
    })
  },
  {
    action: "discipleship.journey.update",
    method: "PATCH",
    path: ({ journeyId }) => `journeys/${journeyId}`,
    payload: () => ({ status: "paused" })
  },
  {
    action: "discipleship.stage.create",
    method: "POST",
    path: ({ journeyId }) => `journeys/${journeyId}/stages`,
    payload: () => ({
      clientRequestId: randomUUID(),
      title: "Synthetic stage",
      position: 1
    })
  },
  {
    action: "discipleship.task.create",
    method: "POST",
    path: ({ journeyId }) => `journeys/${journeyId}/tasks`,
    payload: task
  },
  {
    action: "discipleship.assignment.create",
    method: "POST",
    path: () => "assignments",
    payload: ({ journeyId, memberId }) => ({
      clientRequestId: randomUUID(),
      journeyId,
      userId: memberId,
      sourceType: "member",
      assigneeName: "Synthetic Leader"
    })
  },
  {
    action: "discipleship.task_progress.update",
    method: "PATCH",
    path: ({ assignmentId, taskId }) =>
      `assignments/${assignmentId}/tasks/${taskId}`,
    payload: () => ({ status: "completed", note })
  }
];

/** A discipleship change and its audit row commit together or not at all. */
describe("discipleship audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(changes)(
    "rolls $action back with its failed audit and audits the retry once",
    async ({ action, method, path, payload }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken } = await login(app);
      const send = (
        verb: "GET" | "POST" | "PATCH",
        url: string,
        body?: Record<string, unknown>
      ) =>
        app.inject({
          method: verb,
          url: `/v1/admin/${url}`,
          headers: { authorization: `Bearer ${accessToken}` },
          ...(body ? { payload: body } : {})
        });
      const { memberId } = await loginMember(app, {
        email: "synthetic-disciple@example.com",
        displayName: "Synthetic Disciple"
      });
      const ids: Ids = { memberId, journeyId: "", taskId: "", assignmentId: "" };
      ids.journeyId = expectResponseData(
        await send("POST", "discipleship/journeys", {
          clientRequestId: randomUUID(),
          title: "Synthetic journey",
          status: "active"
        }),
        discipleshipJourneySchema,
        "journey"
      ).id;
      ids.taskId = expectResponseData(
        await send("POST", `discipleship/journeys/${ids.journeyId}/tasks`, task()),
        discipleshipTaskSchema,
        "task"
      ).id;
      ids.assignmentId = expectResponseData(
        await send("POST", "discipleship/assignments", {
          clientRequestId: randomUUID(),
          journeyId: ids.journeyId,
          userId: memberId,
          sourceType: "member"
        }),
        discipleshipAssignmentSchema,
        "assignment"
      ).id;

      const state = async () =>
        Promise.all(
          [
            "journeys",
            `journeys/${ids.journeyId}/stages`,
            `journeys/${ids.journeyId}/tasks`,
            "assignments"
          ].map(
            async (list) =>
              (await send("GET", `discipleship/${list}`)).json().data.items
          )
        );
      const audits = async () =>
        expectResponseData(
          await send("GET", `audit-logs?action=${action}&limit=100`),
          auditLogListResponseSchema,
          "discipleship audit"
        ).items;
      // The retry sends the id of the request that failed.
      const body = payload(ids);
      const run = () => send(method, `discipleship/${path(ids)}`, body);
      const before = await state();
      const auditedBefore = (await audits()).length;

      const write = vi
        .spyOn(InMemoryAuditRepository.prototype, "recordAll")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await run();
      write.mockRestore();
      expect(failed.statusCode).toBe(500);
      expect(await state()).toEqual(before);
      expect(await audits()).toHaveLength(auditedBefore);

      expect((await run()).statusCode).toBe(200);
      expect(await state()).not.toEqual(before);
      const rows = await audits();
      expect(rows).toHaveLength(auditedBefore + 1);
      expect(JSON.stringify(rows)).not.toContain(note);
      await harness.close();
    }
  );
});
