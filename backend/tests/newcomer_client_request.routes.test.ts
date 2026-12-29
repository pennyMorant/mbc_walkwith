import { randomUUID } from "node:crypto";
import {
  auditLogListResponseSchema,
  newcomerProfileListResponseSchema,
  newcomerSubmissionSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

function form(clientRequestId: string, displayName: string) {
  return {
    clientRequestId,
    externalUserId: "ext_synthetic_installation",
    displayName,
    email: "synthetic.newcomer@example.com",
    preferredLanguage: "en",
    source: "app",
    interest: "Synthetic interest in Sunday worship."
  };
}

function submit(app: TestApp, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/v1/newcomers",
    payload
  });
}

function answered(response: Awaited<ReturnType<TestApp["inject"]>>) {
  expect(response.statusCode).toBe(200);
  return expectResponseData(
    response,
    newcomerSubmissionSchema,
    "newcomer submission"
  );
}

async function profiles(app: TestApp, adminToken: string, name: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/newcomers?limit=50&query=${encodeURIComponent(name)}`,
    headers: { authorization: `Bearer ${adminToken}` }
  });
  return expectResponseData(
    response,
    newcomerProfileListResponseSchema,
    "admin newcomers"
  ).items;
}

async function submitAudits(app: TestApp, adminToken: string, id: string) {
  const response = await app.inject({
    method: "GET",
    url: `/v1/admin/audit-logs?resourceType=newcomer&resourceId=${id}&limit=20`,
    headers: { authorization: `Bearer ${adminToken}` }
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    "newcomer audits"
  ).items.filter((row) => row.action === "newcomer.submit");
}

/**
 * A guest's newcomer form names its submission with clientRequestId, unique
 * among all guests. Sent again (a retry after a lost answer), it makes and
 * audits nothing more and gets the first answer; the same id with other
 * details, or from another installation, is refused.
 */
describe("newcomer submission ids", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers a retry with the first answer, made and audited once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const name = `Retried Friend ${randomUUID()}`;
    const payload = form(randomUUID(), name);

    const first = answered(await submit(app, payload));
    const progressed = await app.inject({
      method: "PATCH",
      url: `/v1/admin/newcomers/${first.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: "contacted" }
    });
    expect(progressed.statusCode).toBe(200);
    const retried = answered(await submit(app, payload));

    expect(retried).toEqual(first);
    expect(retried.status).toBe("new");
    expect(await profiles(app, adminToken, name)).toHaveLength(1);
    expect(await submitAudits(app, adminToken, first.id)).toHaveLength(1);
    await harness.close();
  });

  it("refuses the id with other details or from another installation", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const name = `Conflicting Friend ${randomUUID()}`;
    const clientRequestId = randomUUID();
    const first = answered(await submit(app, form(clientRequestId, name)));

    const refusals = [
      await submit(app, form(clientRequestId, `${name} edited`)),
      await submit(app, {
        ...form(clientRequestId, name),
        externalUserId: "ext_another_installation"
      })
    ];

    for (const refusal of refusals) {
      expect(refusal.statusCode).toBe(409);
      const error = refusal.json().error;
      expect(error).toMatchObject({
        code: "idempotency_conflict",
        category: "state_conflict",
        nextAction: "refresh"
      });
      expect(JSON.stringify(error)).not.toContain(first.id);
    }
    expect(await profiles(app, adminToken, name)).toHaveLength(1);
    await harness.close();
  });

  it("rolls the profile back with a failed audit, and the retry makes it once", async () => {
    const harness = await buildTestApp();
    const { app } = harness;
    const { accessToken: adminToken } = await login(app);
    const name = `Audited Friend ${randomUUID()}`;
    const payload = form(randomUUID(), name);
    vi.spyOn(InMemoryAuditRepository.prototype, "record").mockRejectedValueOnce(
      new Error("audit store unavailable")
    );

    const failed = await submit(app, payload);
    expect(failed.statusCode).toBe(500);
    expect(await profiles(app, adminToken, name)).toEqual([]);

    const retried = answered(await submit(app, payload));
    expect(await profiles(app, adminToken, name)).toHaveLength(1);
    expect(await submitAudits(app, adminToken, retried.id)).toHaveLength(1);
    await harness.close();
  });
});
