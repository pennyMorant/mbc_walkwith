import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { buildTestApp, login } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const modes = [
  {
    mode: "in memory",
    create: () => {
      const audit = new InMemoryAuditRepository();
      return { audit, repository: new InMemoryGivingRepository(audit) };
    }
  },
  ...(testDatabaseUrl
    ? [
        {
          mode: "in Postgres",
          create: () => {
            const db = createDbFromConnectionString(testDatabaseUrl);
            return {
              audit: new PostgresAuditRepository(db),
              repository: new PostgresGivingRepository(db)
            };
          }
        }
      ]
    : [])
];
const treasurer = { id: randomUUID(), name: "Synthetic Treasurer" };
const other = { id: randomUUID(), name: "Synthetic Other" };

describe.each(modes)("gift review $mode", ({ create }) => {
  /** A paid gift and what Stripe may report of it. */
  async function paidGift() {
    const { audit, repository } = create();
    const service = new GivingService(repository, seedFeatureSwitches());
    const suffix = randomUUID();
    const { id } = await repository.createTransaction({
      userId: null,
      donorName: "Synthetic Donor",
      donorEmail: null,
      provider: "stripe",
      providerTransactionId: `pi_${suffix}`,
      amountCents: 5000,
      currency: "USD",
      category: "offering",
      status: "succeeded",
      givenAt: new Date("2026-02-01T00:00:00.000Z")
    });
    let minute = 0;
    const readAt = () => new Date(Date.UTC(2026, 2, 1, 0, minute++));
    return {
      id,
      service,
      gift: async () => (await repository.getTransactionById(id))!,
      reviews: async () =>
        (
          await audit.list({
            action: "giving.transaction.review",
            resourceId: id,
            limit: 10
          })
        ).logs,
      refunded: (refundedAmountCents: number) =>
        repository.applyRefundStateByProviderTransactionId(
          "stripe",
          `pi_${suffix}`,
          { refundedAmountCents, readAt: readAt(), metadata: {} }
        ),
      disputed: (disputeStatus: "open" | "lost" | "won") =>
        repository.applyDisputeStateByProviderTransactionId(
          "stripe",
          `pi_${suffix}`,
          {
            disputeId: `dp_${suffix}`,
            disputeStatus,
            disputedAmountCents: 5000,
            readAt: readAt(),
            metadata: {}
          }
        ),
      paidOut: async () => {
        await repository.applyChargeByProviderTransactionId(
          "stripe",
          `pi_${suffix}`,
          { providerChargeId: `ch_${suffix}` }
        );
        await repository.recordPayout("stripe", [`ch_${suffix}`], {
          payoutId: `po_${suffix}`,
          metadata: {}
        });
      },
      payoutFailed: () =>
        repository.failPayout("stripe", {
          payoutId: `po_${suffix}`,
          metadata: {}
        })
    };
  }

  it("keeps a review through events that change nothing in question", async () => {
    const { id, service, gift, refunded, paidOut, reviews } = await paidGift();
    await refunded(2000);
    const { reviewKey } = await gift();

    expect(
      await service.reviewTransaction(treasurer, id, reviewKey!)
    ).toMatchObject({
      reconciliationStatus: "reviewed",
      reviewedByName: treasurer.name,
      refundedAmountCents: 2000
    });
    await refunded(2000);
    await paidOut();
    for (const [reconciliationStatus, listed] of [
      ["reviewed", true],
      ["needs_review", false]
    ] as const) {
      const page = await service.listTransactions({
        reconciliationStatus,
        limit: 200
      });
      expect(page.items.some((item) => item.id === id)).toBe(listed);
    }
    expect(await gift()).toMatchObject({
      reconciliationStatus: "reviewed",
      reviewedByName: treasurer.name
    });

    // Sent again, also by someone else, the first review stands.
    await service.reviewTransaction(other, id, reviewKey!);
    expect((await gift()).reviewedByName).toBe(treasurer.name);
    const rows = await reviews();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorUserId: treasurer.id,
      afterJson: { refundedAmountCents: 2000 }
    });
  });

  it("asks for review again when a refund, dispute or payout changes", async () => {
    const { id, service, gift, refunded, disputed, paidOut, payoutFailed } =
      await paidGift();
    const review = async () => {
      const { reviewKey } = await gift();
      await service.reviewTransaction(treasurer, id, reviewKey!);
      expect((await gift()).reconciliationStatus).toBe("reviewed");
    };
    const needsReview = {
      reconciliationStatus: "needs_review",
      reviewedAt: null,
      reviewedByName: null
    };

    await paidOut();
    for (const change of [
      () => refunded(1000),
      () => refunded(2000),
      () => disputed("open"),
      () => disputed("lost"),
      () => payoutFailed()
    ]) {
      await change();
      expect(await gift()).toMatchObject(needsReview);
      await review();
    }
  });

  it("lists only paid gifts by reconciliation status", async () => {
    const { repository } = create();
    const [pending, paid] = await Promise.all(
      (["pending", "succeeded"] as const).map((status) =>
        repository.createTransaction({
          userId: null,
          donorName: "Synthetic Donor",
          donorEmail: null,
          provider: "stripe",
          amountCents: 5000,
          currency: "USD",
          category: "offering",
          status,
          givenAt: new Date()
        })
      )
    );
    const { items } = await repository.listTransactions({
      reconciliationStatus: "unreconciled",
      limit: 200
    });
    const ids = items.map((item) => item.id);
    expect(ids).toContain(paid!.id);
    expect(ids).not.toContain(pending!.id);
  });

  it("follows the payout once nothing is in question", async () => {
    const { id, service, gift, disputed, paidOut } = await paidGift();
    await paidOut();
    await disputed("open");
    await service.reviewTransaction(treasurer, id, (await gift()).reviewKey!);
    await disputed("won");
    expect(await gift()).toMatchObject({
      reconciliationStatus: "reconciled",
      reviewKey: null,
      reviewedAt: null
    });
  });

  it("refuses a review of what the admin has not seen", async () => {
    const { id, service, gift, refunded, reviews } = await paidGift();
    await refunded(1000);
    const seen = (await gift()).reviewKey!;
    await refunded(3000);

    await expect(
      service.reviewTransaction(treasurer, id, seen)
    ).rejects.toMatchObject({
      code: "giving_review_outdated",
      nextAction: "refresh"
    });
    expect((await gift()).reconciliationStatus).toBe("needs_review");
    expect(await reviews()).toHaveLength(0);

    await expect(
      service.reviewTransaction(treasurer, randomUUID(), seen)
    ).rejects.toMatchObject({ code: "giving_transaction_not_found" });
  });
});

describe("gift review route", () => {
  it("is for admins who manage giving, and takes the key only", async () => {
    const { app, close } = await buildTestApp();
    const { accessToken } = await login(app);
    const url = "/v1/admin/giving/transactions/giving-2026-refund-1";
    const headers = { authorization: `Bearer ${accessToken}` };
    const { reviewKey } = (
      await app.inject({ method: "GET", url, headers })
    ).json().data;
    const review = (payload: object, sent: Record<string, string> = headers) =>
      app.inject({ method: "POST", url: `${url}/review`, headers: sent, payload });

    expect((await review({ reviewKey }, {})).statusCode).toBe(401);
    expect((await review({})).statusCode).toBe(400);
    expect((await review({ reviewKey, status: "reviewed" })).statusCode).toBe(400);
    const response = await review({ reviewKey });
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json().data.reconciliationStatus).toBe("reviewed");
    await close();
  });
});
