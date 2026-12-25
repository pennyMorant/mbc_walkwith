import { randomUUID } from "node:crypto";
import {
  givingFundListQuerySchema,
  givingFundUpsertRequestSchema,
  givingStatementListQuerySchema
} from "@mbc/api-contracts";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  annualStatements,
  givingFunds,
  givingTransactions
} from "../src/shared/db/schema/giving.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  service: GivingService;
  repository: PostgresGivingRepository;
  actorId: string;
  // A synthetic fund code and member id unique to the test.
  fundCode: string;
  memberId: string;
  fundId: string | null;
};

// A year no other test gives in.
const statementYear = 2093;
const statementRequestId = randomUUID();

function createFund({ service, actorId, fundCode }: Fixture) {
  return service.createFund(
    actorId,
    givingFundUpsertRequestSchema.parse({
      code: fundCode,
      name: "Synthetic Audit Fund"
    })
  );
}

async function fundStatuses({ repository, fundCode }: Fixture) {
  return (
    await repository.listFunds(givingFundListQuerySchema.parse({ query: fundCode }))
  ).map((fund) => fund.status);
}

/**
 * An admin giving change and its audit row commit in one transaction: when
 * the audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const givingChanges: {
  change: string;
  action: string;
  prepare: (fixture: Fixture) => Promise<string | null>;
  run: (fixture: Fixture) => Promise<unknown>;
  state: (fixture: Fixture) => Promise<unknown>;
  before: unknown;
  after: unknown;
}[] = [
  {
    change: "a fund",
    action: "giving.fund.create",
    prepare: async () => null,
    run: createFund,
    state: fundStatuses,
    before: [],
    after: ["draft"]
  },
  {
    change: "a fund update",
    action: "giving.fund.update",
    prepare: async (fixture) => (await createFund(fixture)).id,
    run: ({ service, actorId, fundId }) =>
      service.updateFund(actorId, fundId!, { status: "active" }),
    state: fundStatuses,
    before: ["draft"],
    after: ["active"]
  },
  {
    change: "an annual statement",
    action: "giving.statement.generate",
    prepare: async ({ repository, memberId }) => {
      await repository.createTransaction({
        userId: memberId,
        donorName: "Synthetic Donor",
        donorEmail: null,
        provider: "stripe",
        amountCents: 4200,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(`${statementYear}-03-01T12:00:00.000Z`)
      });
      return null;
    },
    // One submission: the retry after the failed audit sends it again.
    run: ({ service, actorId, memberId }) =>
      service.generateStatement(actorId, statementYear, {
        clientRequestId: statementRequestId,
        userId: memberId
      }),
    state: async ({ repository, memberId }) =>
      (
        await repository.listStatements(
          givingStatementListQuerySchema.parse({
            year: statementYear,
            query: memberId
          })
        )
      ).items.map((statement) => statement.totalAmountCents),
    before: [],
    after: [4200]
  }
];

describeIfDatabase("giving audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(givingChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, prepare, run, state, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const repository = new PostgresGivingRepository(db);
      const fixture: Fixture = {
        service: new GivingService(repository, seedFeatureSwitches()),
        repository,
        actorId: randomUUID(),
        fundCode: `audit_${randomUUID().replaceAll("-", "_")}`,
        memberId: `synthetic-member-${randomUUID()}`,
        fundId: null
      };
      const auditActions = async () =>
        (
          await db
            .select({ action: auditLogs.action })
            .from(auditLogs)
            .where(
              and(
                eq(auditLogs.actorUserId, fixture.actorId),
                eq(auditLogs.action, action)
              )
            )
        ).map((row) => row.action);

      try {
        fixture.fundId = await prepare(fixture);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state(fixture)).resolves.toEqual(before);
        await expect(auditActions()).resolves.toEqual([]);

        await run(fixture);
        await expect(state(fixture)).resolves.toEqual(after);
        await expect(auditActions()).resolves.toEqual([action]);
      } finally {
        await db
          .delete(auditLogs)
          .where(eq(auditLogs.actorUserId, fixture.actorId));
        await db
          .delete(annualStatements)
          .where(eq(annualStatements.userId, fixture.memberId));
        await db
          .delete(givingTransactions)
          .where(eq(givingTransactions.userId, fixture.memberId));
        await db.delete(givingFunds).where(eq(givingFunds.code, fixture.fundCode));
      }
    }
  );

  it("answers a duplicate fund code with a conflict and audits only the first", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const fixture: Fixture = {
      service: new GivingService(repository, seedFeatureSwitches()),
      repository,
      actorId: randomUUID(),
      fundCode: `audit_${randomUUID().replaceAll("-", "_")}`,
      memberId: `synthetic-member-${randomUUID()}`,
      fundId: null
    };
    try {
      await createFund(fixture);
      await expect(createFund(fixture)).rejects.toMatchObject({
        code: "giving_fund_code_conflict"
      });
      const actions = await db
        .select({ action: auditLogs.action })
        .from(auditLogs)
        .where(eq(auditLogs.actorUserId, fixture.actorId));
      expect(actions.map((row) => row.action)).toEqual(["giving.fund.create"]);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, fixture.actorId));
      await db.delete(givingFunds).where(eq(givingFunds.code, fixture.fundCode));
    }
  });
});
