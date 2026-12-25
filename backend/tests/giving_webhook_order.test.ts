import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import {
  createStripeGivingProvider,
  isStripeDisputeEvent,
  isStripeRefundEvent
} from "../src/modules/giving/stripe-giving.provider.js";
import { summarizeStripeDisputes } from "../src/modules/giving/stripe_giving_disputes.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const repositories: { mode: string; create: () => GivingRepository }[] = [
  {
    mode: "in memory",
    create: () => new InMemoryGivingRepository(new InMemoryAuditRepository())
  }
];
if (testDatabaseUrl) {
  repositories.push({
    mode: "in Postgres",
    create: () =>
      new PostgresGivingRepository(createDbFromConnectionString(testDatabaseUrl))
  });
}

/**
 * Stripe delivers events more than once, at the same time and in any order.
 */
describe.each(repositories)("giving webhook order $mode", ({ create }) => {
  it("follows what Stripe has refunded, whatever order its events arrive in", async () => {
    const { gift, stripeRefunds, refund, refundChanged } = await confirmedGift(
      create()
    );

    stripeRefunds.cents = 2000;
    await refund(2000);
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000,
      reconciliationStatus: "needs_review",
      netAmountCents: 4825
    });

    // An older event, delivered late: Stripe still says 20.00.
    await refund(1000);
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000,
      feeCents: 175,
      netAmountCents: 4825
    });

    stripeRefunds.cents = 5000;
    await refund(5000);
    expect(await gift()).toMatchObject({
      status: "refunded",
      refundedAmountCents: 5000
    });

    // The bank returned the second refund.
    stripeRefunds.cents = 2000;
    await refundChanged("refund.failed");
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000,
      reconciliationStatus: "needs_review",
      netAmountCents: 4825
    });

    // The event of the refund that failed comes once more.
    await refund(5000);
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000
    });
  });

  it("keeps the later reading when two events are applied out of order", async () => {
    const { repository, paymentIntentId, gift } = await confirmedGift(create());
    const apply = (refundedAmountCents: number, readAt: string) =>
      repository.applyRefundStateByProviderTransactionId(
        "stripe",
        paymentIntentId,
        { refundedAmountCents, readAt: new Date(readAt), metadata: {} }
      );

    await apply(0, "2026-06-01T12:00:02.000Z");
    await apply(5000, "2026-06-01T12:00:01.000Z");
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 0
    });
  });

  it("does not reopen a reconciled gift when a refund event changes nothing", async () => {
    const { service, gift, chargeId, refundChanged } = await confirmedGift(
      create()
    );
    await service.handleStripeWebhook(
      webhookEvent("payout.reconciliation_completed", {
        id: `po_${chargeId}`,
        charge_ids: [chargeId]
      }).payload,
      undefined
    );
    await refundChanged("refund.updated");
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 0,
      reconciliationStatus: "reconciled"
    });
  });

  it("takes the fee from charge.updated when charge.succeeded has none yet", async () => {
    const { service, gift, chargeId, paymentIntentId } = await confirmedGift(
      create(),
      { chargeReported: false }
    );
    const charge = (type: string, balanceTransaction: unknown) =>
      service.handleStripeWebhook(
        webhookEvent(type, {
          id: chargeId,
          payment_intent: paymentIntentId,
          amount: 5000,
          amount_captured: 5000,
          currency: "usd",
          balance_transaction: balanceTransaction
        }).payload,
        undefined
      );
    const before = await gift();

    await expect(charge("charge.succeeded", null)).resolves.toEqual({
      handled: true
    });
    expect(await gift()).toMatchObject({
      feeCents: before!.feeCents,
      netAmountCents: before!.netAmountCents,
      reconciliationStatus: "unreconciled"
    });

    // An update that still has no finance data is tried again.
    await expect(charge("charge.updated", null)).rejects.toMatchObject({
      code: "provider_finance_unavailable",
      retryable: true
    });
    await charge("charge.updated", {
      id: `txn_${chargeId}`,
      amount: 5000,
      currency: "usd",
      fee: 175,
      net: 4825
    });
    expect(await gift()).toMatchObject({ feeCents: 175, netAmountCents: 4825 });

    await service.handleStripeWebhook(
      webhookEvent("payout.reconciliation_completed", {
        id: `po_${chargeId}`,
        charge_ids: [chargeId]
      }).payload,
      undefined
    );
    // charge.succeeded once more, delivered late.
    await charge("charge.succeeded", null);
    expect(await gift()).toMatchObject({
      feeCents: 175,
      netAmountCents: 4825,
      payoutId: `po_${chargeId}`,
      reconciliationStatus: "reconciled"
    });
  });

  it("finds the gift of a payout by the charge a charge.succeeded without a fee named", async () => {
    const { service, gift, chargeId, paymentIntentId } = await confirmedGift(
      create(),
      { chargeReported: false }
    );
    await service.handleStripeWebhook(
      webhookEvent("charge.succeeded", {
        id: chargeId,
        payment_intent: paymentIntentId,
        amount: 5000,
        currency: "usd",
        balance_transaction: null
      }).payload,
      undefined
    );
    await service.handleStripeWebhook(
      webhookEvent("payout.reconciliation_completed", {
        id: `po_${chargeId}`,
        charge_ids: [chargeId]
      }).payload,
      undefined
    );
    expect(await gift()).toMatchObject({ payoutId: `po_${chargeId}` });
  });

  it("leaves an event another delivery processed when this one fails", async () => {
    const { service, provider, repository, gift, refundEvent, stripeRefunds } =
      await confirmedGift(create());
    stripeRefunds.cents = 2000;
    const event = refundEvent(2000);

    // The second delivery of the event runs to its end while the first
    // waits for Stripe, which then fails.
    vi.spyOn(provider, "resolveWebhookEvent").mockImplementationOnce(
      async () => {
        await service.handleStripeWebhook(event.payload, undefined);
        throw new Error("Stripe unavailable");
      }
    );
    await expect(
      service.handleStripeWebhook(event.payload, undefined)
    ).rejects.toThrow("Stripe unavailable");

    const stored = (
      await repository.listProviderEvents({ provider: "stripe", limit: 100 })
    ).items.find((item) => item.providerEventId === event.id);
    expect(stored).toMatchObject({ status: "processed", errorMessage: null });
    expect(await gift()).toMatchObject({ refundedAmountCents: 2000 });
    // Stripe's retry finds it processed.
    await expect(
      service.handleStripeWebhook(event.payload, undefined)
    ).resolves.toEqual({ handled: true, duplicate: true });
  });

  it.each([
    { refunded: 0, dispute: null, status: "reconciled" },
    { refunded: 2000, dispute: null, status: "needs_review" },
    { refunded: 0, dispute: "needs_response", status: "needs_review" },
    { refunded: 0, dispute: "lost", status: "needs_review" },
    { refunded: 0, dispute: "won", status: "reconciled" }
  ])(
    "ends $status in whatever order events come in (refunded $refunded, dispute $dispute)",
    async ({ refunded, dispute, status }) => {
      const repository = create();
      for (const order of permutations(["charge", "refund", "dispute", "payout"])) {
        const events = await confirmedGift(repository, {
          chargeReported: false
        });
        // Another gift the payout pays out, whose charge is known: the
        // payout counts as handled even while this gift has no charge yet.
        const other = await confirmedGift(repository);
        events.stripeRefunds.cents = refunded;
        events.stripeDispute.status = dispute;
        const deliver: Record<string, () => Promise<unknown>> = {
          charge: () => events.chargeUpdated(),
          refund: () => events.refund(1000),
          // An event from when the dispute was opened.
          dispute: async () =>
            dispute && events.disputeChanged("charge.dispute.created"),
          payout: () => events.payout([events.chargeId, other.chargeId])
        };
        for (const event of order) {
          await deliver[event]!();
        }
        expect(await events.gift(), order.join(", ")).toMatchObject({
          feeCents: 175,
          netAmountCents: 4825,
          refundedAmountCents: refunded,
          disputeStatus:
            dispute === null
              ? "none"
              : dispute === "needs_response"
                ? "open"
                : dispute,
          disputedAmountCents: dispute === null || dispute === "won" ? 0 : 5000,
          payoutId: `po_${events.chargeId}`,
          reconciliationStatus: status
        });
      }
    }
  );

  it("reconciles a paid-out gift again once nothing of it is in question", async () => {
    const events = await confirmedGift(create());
    const { gift, stripeRefunds, stripeDispute } = events;
    await events.payout();

    stripeRefunds.cents = 5000;
    await events.refund(5000);
    expect(await gift()).toMatchObject({ reconciliationStatus: "needs_review" });
    // The bank returned the refund.
    stripeRefunds.cents = 0;
    await events.refundChanged("refund.failed");
    expect(await gift()).toMatchObject({
      status: "succeeded",
      reconciliationStatus: "reconciled"
    });

    stripeDispute.status = "needs_response";
    await events.disputeChanged("charge.dispute.created");
    expect(await gift()).toMatchObject({
      disputeStatus: "open",
      disputedAmountCents: 5000,
      reconciliationStatus: "needs_review"
    });
    stripeDispute.status = "won";
    await events.disputeChanged("charge.dispute.closed");
    const settled = {
      disputeStatus: "won",
      disputedAmountCents: 0,
      reconciliationStatus: "reconciled"
    };
    expect(await gift()).toMatchObject(settled);
    // An older event, delivered late: Stripe still says it was won.
    await events.disputeChanged("charge.dispute.updated");
    expect(await gift()).toMatchObject(settled);
  });

  it("keeps the later reading when two dispute events are applied out of order", async () => {
    const { repository, paymentIntentId, gift } = await confirmedGift(create());
    const apply = (
      disputeStatus: "open" | "won",
      disputedAmountCents: number,
      readAt: string
    ) =>
      repository.applyDisputeStateByProviderTransactionId(
        "stripe",
        paymentIntentId,
        {
          disputeId: "dp_order",
          disputeStatus,
          disputedAmountCents,
          readAt: new Date(readAt),
          metadata: {}
        }
      );
    await apply("won", 0, "2026-06-01T12:00:02.000Z");
    await apply("open", 5000, "2026-06-01T12:00:01.000Z");
    expect(await gift()).toMatchObject({
      disputeStatus: "won",
      disputedAmountCents: 0
    });
  });

  it("keeps a gift of a failed payout in review, whatever is settled later", async () => {
    const events = await confirmedGift(create());
    const late = await confirmedGift(events.repository, {
      chargeReported: false
    });
    await events.payout([events.chargeId, late.chargeId]);
    await events.payoutFailed();
    events.stripeDispute.status = "won";
    await events.disputeChanged("charge.dispute.closed");
    // The payout, reported once more.
    await events.payout();
    expect(await events.gift()).toMatchObject({
      reconciliationStatus: "needs_review"
    });
    // A gift that gets its charge only now was in that payout too.
    await late.chargeUpdated();
    expect(await late.gift()).toMatchObject({
      payoutId: `po_${events.chargeId}`,
      reconciliationStatus: "needs_review"
    });
  });

  it("still finds a gift by charge after another webhook rolled back", async () => {
    const { service, gift, chargeId } = await confirmedGift(create());

    await expect(
      service.handleStripeWebhook(
        webhookEvent("charge.refunded", {
          id: `ch_unknown_${randomUUID()}`,
          payment_intent: `pi_unknown_${randomUUID()}`,
          amount: 5000,
          amount_refunded: 1000,
          currency: "usd"
        }).payload,
        undefined
      )
    ).rejects.toThrow();

    await service.handleStripeWebhook(
      webhookEvent("payout.reconciliation_completed", {
        id: `po_${chargeId}`,
        charge_ids: [chargeId]
      }).payload,
      undefined
    );
    expect(await gift()).toMatchObject({
      payoutId: `po_${chargeId}`,
      reconciliationStatus: "reconciled"
    });
  });
});

/**
 * A confirmed 50.00 gift. Stripe reported its charge and 1.75 fee, unless
 * `chargeReported` is false.
 */
async function confirmedGift(
  repository: GivingRepository,
  { chargeReported = true } = {}
) {
  const suffix = randomUUID();
  const paymentIntentId = `pi_order_${suffix}`;
  const chargeId = `ch_order_${suffix}`;
  const { id } = await repository.createTransaction({
    userId: null,
    donorName: "Webhook Order Donor",
    donorEmail: "webhook-order@example.com",
    provider: "stripe",
    providerTransactionId: paymentIntentId,
    amountCents: 5000,
    currency: "USD",
    category: "offering",
    status: "succeeded",
    givenAt: new Date("2026-05-01T12:00:00.000Z")
  });
  if (chargeReported) {
    await repository.applyChargeByProviderTransactionId(
      "stripe",
      paymentIntentId,
      { providerChargeId: chargeId, feeCents: 175, netAmountCents: 4825 }
    );
  }
  const provider = createStripeGivingProvider({
    ...testConfig,
    useMockData: true
  })!;
  // What Stripe answers when it is asked for the charge's refunds.
  const stripeRefunds = { cents: 0 };
  const stripeDispute: { status: string | null } = { status: null };
  const resolve = provider.resolveWebhookEvent.bind(provider);
  provider.resolveWebhookEvent = async (event) =>
    isStripeDisputeEvent(event)
      ? {
          ...event,
          dispute: summarizeStripeDisputes(
            stripeDispute.status === null
              ? []
              : [
                  {
                    id: `dp_order_${suffix}`,
                    status: stripeDispute.status,
                    amountCents: 5000
                  }
                ],
            new Date()
          )
        }
      : isStripeRefundEvent(event)
      ? {
          ...event,
          refunds: {
            refundedAmountCents: stripeRefunds.cents,
            readAt: new Date()
          }
        }
      : resolve(event);
  const service = new GivingService(
    repository,
    seedFeatureSwitches(),
    provider
  );
  const deliver = (type: string, object: Record<string, unknown>) =>
    service.handleStripeWebhook(webhookEvent(type, object).payload, undefined);
  const refundEvent = (refundedAmountCents: number) =>
    webhookEvent("charge.refunded", {
      id: chargeId,
      payment_intent: paymentIntentId,
      amount: 5000,
      amount_refunded: refundedAmountCents,
      refunded: refundedAmountCents === 5000,
      currency: "usd"
    });
  return {
    repository,
    provider,
    service,
    chargeId,
    paymentIntentId,
    stripeRefunds,
    stripeDispute,
    refundEvent,
    chargeUpdated: () =>
      deliver("charge.updated", {
        id: chargeId,
        payment_intent: paymentIntentId,
        amount: 5000,
        currency: "usd",
        balance_transaction: {
          id: `txn_order_${suffix}`,
          amount: 5000,
          currency: "usd",
          fee: 175,
          net: 4825
        }
      }),
    // Every dispute event says the dispute is open.
    disputeChanged: (type: `charge.dispute.${"created" | "updated" | "closed"}`) =>
      deliver(type, {
        id: `dp_order_${suffix}`,
        payment_intent: paymentIntentId,
        amount: 5000,
        status: "needs_response"
      }),
    payout: (chargeIds = [chargeId]) =>
      deliver("payout.reconciliation_completed", {
        id: `po_${chargeId}`,
        charge_ids: chargeIds
      }),
    payoutFailed: () => deliver("payout.failed", { id: `po_${chargeId}` }),
    refundChanged: (type: "refund.failed" | "refund.updated") =>
      service.handleStripeWebhook(
        webhookEvent(type, {
          id: `re_order_${suffix}`,
          charge: chargeId,
          payment_intent: paymentIntentId,
          amount: 3000,
          currency: "usd",
          status: type === "refund.failed" ? "failed" : "succeeded"
        }).payload,
        undefined
      ),
    refund: (refundedAmountCents: number) =>
      service.handleStripeWebhook(
        refundEvent(refundedAmountCents).payload,
        undefined
      ),
    gift: () => repository.getTransactionById(id)
  };
}

function webhookEvent(type: string, object: Record<string, unknown>) {
  const id = `evt_order_${randomUUID()}`;
  return {
    id,
    payload: Buffer.from(JSON.stringify({ id, type, data: { object } }))
  };
}

function permutations(items: string[]): string[][] {
  return items.length < 2
    ? [items]
    : items.flatMap((item) =>
        permutations(items.filter((other) => other !== item)).map((rest) => [
          item,
          ...rest
        ])
      );
}

it("takes a dispute Stripe prevented as settled", () => {
  expect(
    summarizeStripeDisputes(
      [{ id: "dp_prevented", status: "prevented", amountCents: 5000 }],
      new Date()
    )
  ).toMatchObject({ disputeStatus: "closed", disputedAmountCents: 0 });
});
