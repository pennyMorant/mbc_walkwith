import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";

import type { AppConfig } from "../src/config/env.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const modes: [string, Partial<AppConfig>][] = [["in memory", {}]];
if (databaseUrl) {
  modes.push(["in Postgres", { useMockData: false, databaseUrl }]);
}

it.each(modes)(
  "refuses an assignee who is no administrator %s",
  async (_, config) => {
    const harness = await buildTestApp(config);
    const { app } = harness;
    try {
      const admin = await login(app);
      const headers = { authorization: `Bearer ${admin.accessToken}` };
      const send = (
        method: "POST" | "PATCH",
        url: string,
        payload: Record<string, unknown>
      ) => app.inject({ method, url: `/v1${url}`, headers, payload });
      const created = async (url: string, payload: Record<string, unknown>) => {
        const response = await send("POST", url, {
          clientRequestId: randomUUID(),
          ...payload
        });
        expect(response.statusCode, response.body).toBe(200);
        return response.json().data.id as string;
      };
      const newcomerId = await created("/newcomers", {
        displayName: "Synthetic Guest",
        email: "guest@example.com"
      });
      const journeyId = await created("/admin/discipleship/journeys", {
        title: "Synthetic journey",
        status: "active"
      });
      const { memberId } = await loginMember(app, {
        email: `assignee-${randomUUID()}@example.com`,
        displayName: "Synthetic Member"
      });
      const give = {
        newcomer: (assigneeAdminUserId: string) =>
          send("PATCH", `/admin/newcomers/${newcomerId}`, {
            assigneeAdminUserId
          }),
        discipleship: (assigneeAdminUserId: string) =>
          send("POST", "/admin/discipleship/assignments", {
            clientRequestId: randomUUID(),
            journeyId,
            userId: memberId,
            sourceType: "member",
            assigneeAdminUserId
          })
      };
      for (const [area, assign] of Object.entries(give)) {
        const unknown = randomUUID();
        const refused = await assign(unknown);
        expect(refused.statusCode, refused.body).toBe(400);
        expect(refused.json().error).toMatchObject({
          code: `${area}_assignee_invalid`,
          category: "validation_error",
          evidence: { assigneeAdminUserId: unknown }
        });
        const accepted = await assign(admin.user.id);
        expect(accepted.statusCode, accepted.body).toBe(200);
        expect(accepted.json().data.assigneeAdminUserId).toBe(admin.user.id);
      }
    } finally {
      await harness.close();
    }
  }
);
