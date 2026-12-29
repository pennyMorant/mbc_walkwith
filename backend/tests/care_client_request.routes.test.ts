import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  careRequestSummaryListResponseSchema,
  careRequestSummarySchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { idempotencyConflict } from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

const payload = (clientRequestId: string, title = "Synthetic care request") => ({
  clientRequestId,
  title,
  body: "Synthetic care body for a retried submission.",
  privacyLevel: "pastoral_only"
});

function submit(
  app: TestApp,
  memberToken: string,
  body: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: "/v1/me/care-requests",
    headers: { authorization: `Bearer ${memberToken}` },
    payload: body
  });
}

function created(response: Awaited<ReturnType<TestApp["inject"]>>) {
  expect(response.statusCode).toBe(200);
  return expectResponseData(response, careRequestSummarySchema, "care request");
}

async function mine(app: TestApp, memberToken: string) {
  const response = await app.inject({
    method: "GET",
    url: "/v1/me/care-requests",
    headers: { authorization: `Bearer ${memberToken}` }
  });
  return expectResponseData(
    response,
    careRequestSummaryListResponseSchema,
    "member care requests"
  ).items;
}

async function submitAudits(app: TestApp, adminToken: string, id: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?resourceType=care_request&resourceId=${id}&limit=20`,
    headers: { authorization: `Bearer ${adminToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    "care request audits"
  ).items.filter((row) => row.action === "care.request.submit");
}

/**
 * A member's care request names its submission with clientRequestId. Sent
 * again (a retry after a lost answer), it makes and audits nothing more and
 * returns the request the first one made; the same id with other details is
 * refused. Ids are the member's own.
 */
describe("care request submission ids", () => {
  it("returns the first request to a retry, made and audited once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const member = await loginMember(app, {
      email: "care-retry@example.com",
      displayName: "Care Retry Member"
    });
    const body = payload(randomUUID());

    const first = created(await submit(app, member.accessToken, body));
    const retried = created(await submit(app, member.accessToken, body));

    expect(retried).toEqual(first);
    expect(await mine(app, member.accessToken)).toHaveLength(1);
    expect(await submitAudits(app, adminToken, first.id)).toHaveLength(1);
    await harness.close();
  });

  it("refuses the same id with other details and changes nothing", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const member = await loginMember(app, {
      email: "care-conflict@example.com",
      displayName: "Care Conflict Member"
    });
    const clientRequestId = randomUUID();
    const first = created(
      await submit(app, member.accessToken, payload(clientRequestId))
    );

    const conflict = await submit(
      app,
      member.accessToken,
      payload(clientRequestId, "Edited care request")
    );

    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error).toMatchObject(
      idempotencyConflict({ careRequestId: first.id })
    );
    const requests = await mine(app, member.accessToken);
    expect(requests.map((request) => request.title)).toEqual([first.title]);
    expect(await submitAudits(app, adminToken, first.id)).toHaveLength(1);
    await harness.close();
  });

  it("keeps one member's id apart from another member's", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const memberA = await loginMember(app, {
      email: "care-scope-a@example.com",
      displayName: "Care Scope A"
    });
    const memberB = await loginMember(app, {
      email: "care-scope-b@example.com",
      displayName: "Care Scope B"
    });
    const body = payload(randomUUID());

    const fromA = created(await submit(app, memberA.accessToken, body));
    const fromB = created(await submit(app, memberB.accessToken, body));

    expect(fromB.id).not.toBe(fromA.id);
    expect(fromB.userId).toBe(memberB.memberId);
    expect(await mine(app, memberA.accessToken)).toHaveLength(1);
    expect(await mine(app, memberB.accessToken)).toHaveLength(1);
    await harness.close();
  });
});
