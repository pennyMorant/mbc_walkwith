import {
  givingStatementListResponseSchema,
  givingStatementViewSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";
import { seedMemberIds, seedStatementId } from "../src/modules/members/in_memory_member_seed_ids.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];

/**
 * A statement an admin generates carries the form submission's
 * clientRequestId: sending it again after a lost answer returns the
 * statement it generated instead of generating a second one.
 */
describe("admin annual statement generate", () => {
  it("answers a retried submission with the statement it generated, once and audited once", async () => {
    const { app, close, accessToken } = await adminFixture();
    // The seeded member has confirmed gifts in 2026 and no 2026 statement.
    const submission = {
      clientRequestId: randomUUID(),
      userId: seedMemberIds.lee,
      donorEmail: "grace@example.com"
    };

    const first = await generate(app, accessToken, 2026, submission);
    expect(first.statusCode).toBe(200);
    const generated = expectResponseData(
      first,
      givingStatementViewSchema,
      "admin statement generate"
    );
    const retried = await generate(app, accessToken, 2026, {
      ...submission,
      donorEmail: "  grace@example.com  ",
      clientRequestId: submission.clientRequestId.toUpperCase()
    });
    expect(retried.statusCode).toBe(200);
    expect(
      expectResponseData(retried, givingStatementViewSchema, "admin retry")
    ).toEqual(generated);

    expect(await memberStatements(app, accessToken)).toEqual([
      expect.objectContaining({ id: generated.id })
    ]);
    expect(await generateAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("refuses the same submission id for another year or donor and changes nothing", async () => {
    const { app, close, accessToken } = await adminFixture();
    const clientRequestId = randomUUID();
    const generated = expectResponseData(
      await generate(app, accessToken, 2026, {
        clientRequestId,
        userId: seedMemberIds.lee
      }),
      givingStatementViewSchema,
      "admin statement generate"
    );

    for (const [year, changed] of [
      [2025, { userId: seedMemberIds.lee }],
      [2026, {}],
      [2026, { userId: seedMemberIds.lee, donorEmail: "grace@example.com" }],
      [2026, { userId: seedMemberIds.lee, donorName: "Grace Lee" }]
    ] as const) {
      const refused = await generate(app, accessToken, year, {
        clientRequestId,
        ...changed
      });
      expect(refused.statusCode, JSON.stringify([year, changed])).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict({ statementId: generated.id })
      );
    }

    expect(await memberStatements(app, accessToken)).toEqual([
      expect.objectContaining({ id: generated.id })
    ]);
    expect(await generateAudits(app, accessToken)).toHaveLength(1);
    await close();
  });

  it("generates again for a new submission and requires the submission id", async () => {
    const { app, close, accessToken } = await adminFixture();
    const donor = { userId: seedMemberIds.lee };

    for (const clientRequestId of [randomUUID(), randomUUID()]) {
      const response = await generate(app, accessToken, 2026, {
        clientRequestId,
        ...donor
      });
      expect(response.statusCode).toBe(200);
    }
    for (const clientRequestId of [undefined, "not-a-uuid"]) {
      const response = await generate(app, accessToken, 2026, {
        clientRequestId,
        ...donor
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({ code: "validation_failed" });
    }

    expect(await memberStatements(app, accessToken)).toHaveLength(2);
    expect(await generateAudits(app, accessToken)).toHaveLength(2);
    await close();
  });
});

async function adminFixture() {
  const harness = await buildTestApp();
  const { accessToken } = await login(harness.app);
  return { app: harness.app, close: harness.close, accessToken };
}

function generate(
  app: TestApp,
  accessToken: string,
  year: number,
  payload: Record<string, unknown>
) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/giving/statements/${year}/generate`,
    headers: { authorization: `Bearer ${accessToken}` },
    payload
  });
}

/**
 * The seeded member's statements: those for 2026, where no statement is
 * seeded, and for 2025, where one is.
 */
async function memberStatements(app: TestApp, accessToken: string) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/giving/statements?query=${seedMemberIds.lee}&limit=100`,
      headers: { authorization: `Bearer ${accessToken}` }
    }),
    givingStatementListResponseSchema,
    "admin statements"
  ).items.filter(
    (statement) =>
      statement.userId === seedMemberIds.lee && statement.id !== seedStatementId
  );
}

function generateAudits(app: TestApp, accessToken: string) {
  return auditRowsFor(
    app,
    accessToken,
    "giving.statement.generate",
    "giving_statement"
  );
}
