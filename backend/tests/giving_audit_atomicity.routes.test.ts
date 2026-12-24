import {
  auditLogListResponseSchema,
  givingFundListResponseSchema,
  givingFundSchema,
  givingStatementListResponseSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";
import { seedMemberIds } from "../src/modules/members/in_memory_member_seed_ids.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type ChangeContext = {
  app: TestApp;
  adminToken: string;
  // The fund the change is made to, when it needs one.
  fundId: string | null;
};

type AuditedChange = {
  change: string;
  action: string;
  resourceType: string;
  prepare: (context: ChangeContext) => Promise<string | null>;
  send: (context: ChangeContext) => Promise<InjectResponse>;
  state: (context: ChangeContext) => Promise<unknown>;
  before: unknown;
  after: unknown;
};

const fundCode = "audit_atomicity_fund";
const statementRequestId = randomUUID();

/**
 * An admin giving change and its audit row commit in one transaction. When
 * the audit write fails, the change rolls back too, so the retry makes the
 * change once and audits it once, instead of failing on the change the
 * first attempt left behind or making it twice.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "fund-create",
    action: "giving.fund.create",
    resourceType: "giving_fund",
    prepare: async () => null,
    send: createFund,
    state: fundStatuses,
    before: [],
    after: ["draft"]
  },
  {
    change: "fund-update",
    action: "giving.fund.update",
    resourceType: "giving_fund",
    prepare: async (context) =>
      expectResponseData(await createFund(context), givingFundSchema, "fund")
        .id,
    send: ({ app, adminToken, fundId }) =>
      app.inject({
        method: "PATCH",
        url: `/v1/admin/giving/funds/${fundId}`,
        headers: authorization(adminToken),
        payload: { status: "active" }
      }),
    state: fundStatuses,
    before: ["draft"],
    after: ["active"]
  },
  {
    change: "statement-generate",
    action: "giving.statement.generate",
    resourceType: "giving_statement",
    prepare: async () => null,
    // The seeded member has confirmed gifts in 2026 and no 2026 statement.
    send: ({ app, adminToken }) =>
      app.inject({
        method: "POST",
        url: "/v1/admin/giving/statements/2026/generate",
        headers: authorization(adminToken),
        // One submission: the retry after the failed audit sends it again.
        payload: { clientRequestId: statementRequestId, userId: seedMemberIds.lee }
      }),
    state: async ({ app, adminToken }) =>
      expectResponseData(
        await app.inject({
          method: "GET",
          url: `/v1/admin/giving/statements?year=2026&query=${seedMemberIds.lee}`,
          headers: authorization(adminToken)
        }),
        givingStatementListResponseSchema,
        "audited giving statements"
      ).items.map((statement) => statement.totalAmountCents),
    before: [],
    after: [5000]
  }
];

describe("giving audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken: adminToken } = await login(app);
      const context: ChangeContext = { app, adminToken, fundId: null };
      context.fundId = await audited.prepare(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await audited.state(context)).toEqual(audited.before);
      expect(await auditActions(context, audited)).toEqual([]);

      const retried = await audited.send(context);
      expect(retried.statusCode).toBe(200);
      expect(await audited.state(context)).toEqual(audited.after);
      expect(await auditActions(context, audited)).toEqual([audited.action]);

      await harness.close();
    }
  );
});

function createFund({ app, adminToken }: ChangeContext) {
  return app.inject({
    method: "POST",
    url: "/v1/admin/giving/funds",
    headers: authorization(adminToken),
    payload: { code: fundCode, name: "Audit Atomicity Fund" }
  });
}

async function fundStatuses({ app, adminToken }: ChangeContext) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/giving/funds?query=${fundCode}&limit=20`,
      headers: authorization(adminToken)
    }),
    givingFundListResponseSchema,
    "audited giving funds"
  ).items.map((fund) => fund.status);
}

async function auditActions(
  { app, adminToken }: ChangeContext,
  audited: AuditedChange
) {
  const response = await app.inject({
    method: "GET",
    url:
      `/v1/admin/audit-logs?action=${audited.action}` +
      `&resourceType=${audited.resourceType}&limit=50`,
    headers: authorization(adminToken)
  });
  return expectResponseData(
    response,
    auditLogListResponseSchema,
    `${audited.resourceType} audit`
  ).items.map((row) => row.action);
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
