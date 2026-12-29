import { randomUUID } from "node:crypto";
import {
  adminPrayerRequestListResponseSchema,
  auditLogListResponseSchema,
  prayerRequestSchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login, loginMember } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

const body = "Synthetic prayer text for a retried submission.";

function submit(
  app: TestApp,
  payload: Record<string, unknown>,
  memberToken?: string
) {
  return app.inject({
    method: "POST",
    url: "/v1/prayer-requests",
    headers: memberToken ? { authorization: `Bearer ${memberToken}` } : {},
    payload: { body, visibility: "private", ...payload }
  });
}

function created(response: Awaited<ReturnType<TestApp["inject"]>>) {
  expect(response.statusCode).toBe(200);
  return expectResponseData(response, prayerRequestSchema, "prayer request");
}

async function storedRequests(app: TestApp, adminToken: string, title: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/prayer-requests?query=${encodeURIComponent(title)}`,
    headers: { authorization: `Bearer ${adminToken}` }
  });
  return expectResponseData(
    response,
    adminPrayerRequestListResponseSchema,
    "admin prayer requests"
  ).items;
}

async function createAudits(app: TestApp, adminToken: string, id: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?resourceType=prayer_request&resourceId=${id}&limit=20`,
    headers: { authorization: `Bearer ${adminToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    "prayer request audits"
  ).items.filter((row) => row.action === "prayer_request.create");
}

/**
 * A prayer request names its submission with clientRequestId. Sent again
 * (a retry after a lost answer), it makes and audits nothing more and gets
 * the first answer; the same id with other details is refused.
 */
describe("prayer request submission ids", () => {
  it("answers a guest's retry with the first request, made and audited once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const title = `Retried guest prayer ${randomUUID()}`;
    const payload = {
      clientRequestId: randomUUID(),
      title,
      submitterName: "Synthetic Guest"
    };

    const first = created(await submit(app, payload));
    const retried = created(await submit(app, payload));

    expect(retried).toEqual(first);
    expect(await storedRequests(app, adminToken, title)).toHaveLength(1);
    expect(await createAudits(app, adminToken, first.id)).toHaveLength(1);
    await harness.close();
  });

  it("answers a retry as first sent, not as moderated since", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const title = `Moderated guest prayer ${randomUUID()}`;
    const payload = {
      clientRequestId: randomUUID(),
      title,
      submitterName: "Synthetic Guest"
    };
    const first = created(await submit(app, payload));
    const hidden = await app.inject({
      method: "POST",
      url: `/v1/admin/prayer-requests/${first.id}/hide`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { moderationNote: "Synthetic moderation note." }
    });
    expect(hidden.statusCode).toBe(200);

    const retried = created(await submit(app, payload));

    expect(retried).toEqual(first);
    expect(retried.status).toBe("pending");
    expect(JSON.stringify(retried)).not.toContain("Synthetic moderation note");
    await harness.close();
  });

  it("refuses the same id with other details and changes nothing", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const title = `Conflicting guest prayer ${randomUUID()}`;
    const clientRequestId = randomUUID();
    const first = created(
      await submit(app, { clientRequestId, title, submitterName: "Guest A" })
    );

    const conflict = await submit(app, {
      clientRequestId,
      title: `${title} edited`,
      submitterName: "Guest B"
    });

    expect(conflict.statusCode).toBe(409);
    const error = conflict.json().error;
    expect(error).toMatchObject({
      code: "idempotency_conflict",
      category: "state_conflict",
      nextAction: "refresh"
    });
    expect(JSON.stringify(error)).not.toContain(first.id);
    const stored = await storedRequests(app, adminToken, title);
    expect(stored.map((request) => request.title)).toEqual([title]);
    expect(await createAudits(app, adminToken, first.id)).toHaveLength(1);
    await harness.close();
  });

  it("scopes a member's id to that member, apart from guests and other members", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const memberA = await loginMember(app, {
      email: "prayer-retry-a@example.com",
      displayName: "Prayer Retry A"
    });
    const memberB = await loginMember(app, {
      email: "prayer-retry-b@example.com",
      displayName: "Prayer Retry B"
    });
    const title = `Scoped prayer ${randomUUID()}`;
    const payload = { clientRequestId: randomUUID(), title };

    const memberFirst = created(await submit(app, payload, memberA.accessToken));
    const memberRetry = created(await submit(app, payload, memberA.accessToken));
    const otherMember = created(await submit(app, payload, memberB.accessToken));
    const guest = created(await submit(app, payload));

    expect(memberRetry.id).toBe(memberFirst.id);
    expect(new Set([memberFirst.id, otherMember.id, guest.id]).size).toBe(3);
    const stored = await storedRequests(app, adminToken, title);
    expect(stored.map((request) => request.authorUserId).sort()).toEqual(
      [memberA.memberId, memberB.memberId, null].sort()
    );
    await harness.close();
  });
});
