import { randomUUID } from "node:crypto";
import { servingAssignmentSchema, servingRoleSchema, servingTeamSchema } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

/**
 * The App shows a member only their own schedule, so a response or check-in
 * the backend refuses because the assignment is gone or no longer theirs
 * means the schedule the member sees is out of date: every such refusal
 * says `nextAction: refresh`, and the App follows it without guessing from
 * the status or category.
 */
describe("member serving refusals", () => {
  it("tell the member to refresh when the assignment was reassigned or removed", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    try {
      const { accessToken } = await login(app);
      const admin = { authorization: `Bearer ${accessToken}` };
      const member = await loginMember(app, {
        email: "serving-refusal-member@example.com",
        displayName: "Serving Refusal Member"
      });
      const other = await loginMember(app, {
        email: "serving-refusal-other@example.com",
        displayName: "Serving Refusal Other"
      });
      const team = expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/admin/serving/teams",
          headers: admin,
          payload: { clientRequestId: randomUUID(), name: "Refusal Team", status: "active" }
        }),
        servingTeamSchema,
        "team"
      );
      const role = expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/admin/serving/roles",
          headers: admin,
          payload: { clientRequestId: randomUUID(), teamId: team.id, name: "Usher", status: "active" }
        }),
        servingRoleSchema,
        "role"
      );
      const assignment = expectResponseData(
        await app.inject({
          method: "POST",
          url: "/v1/admin/serving/assignments",
          headers: admin,
          payload: {
            clientRequestId: randomUUID(),
            teamId: team.id,
            roleId: role.id,
            userId: member.memberId,
            title: "Sunday usher",
            startsAt: "2030-07-14T16:00:00.000Z",
            endsAt: "2030-07-14T18:00:00.000Z",
            status: "scheduled"
          }
        }),
        servingAssignmentSchema,
        "assignment"
      );
      // Given to someone else after the member's schedule loaded.
      const reassigned = await app.inject({
        method: "PATCH",
        url: `/v1/admin/serving/assignments/${assignment.id}`,
        headers: admin,
        payload: { userId: other.memberId }
      });
      expect(reassigned.statusCode).toBe(200);

      const memberHeaders = { authorization: `Bearer ${member.accessToken}` };
      const respond = (assignmentId: string, action: string, payload: object) =>
        app.inject({
          method: "POST",
          url: `/v1/serving-assignments/${assignmentId}/${action}`,
          headers: memberHeaders,
          payload
        });
      const refusals = [
        ["confirm", await respond(assignment.id, "confirm", {})],
        ["leave request", await respond(assignment.id, "leave-request", {})],
        [
          "check-in",
          await respond(assignment.id, "check-in", { status: "checked_in", note: "" })
        ]
      ] as const;
      for (const [name, response] of refusals) {
        expect({ name, status: response.statusCode }).toEqual({ name, status: 403 });
        expect(response.json().error, name).toMatchObject({
          code: "serving_permission_denied",
          nextAction: "refresh"
        });
      }

      const removed = await respond("missing-assignment", "confirm", {});
      expect(removed.statusCode).toBe(404);
      expect(removed.json().error).toMatchObject({
        code: "serving_assignment_not_found",
        nextAction: "refresh"
      });
    } finally {
      await harness.close();
    }
  });
});
