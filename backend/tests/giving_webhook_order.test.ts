import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createStripeGivingProvider } from "../src/modules/giving/stripe-giving.provider.js";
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
  it("keeps the newest cumulative refund when an older one arrives late", async () => {
    const { gift, refund } = await confirmedGift(create());

    await refund(2000);
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000,
      netAmountCents: 4825
    });

    await refund(1000);
    expect(await gift()).toMatchObject({
      status: "succeeded",
      refundedAmountCents: 2000,
      feeCents: 175,
      netAmountCents: 4825
    });

    await refund(5000);
    await refund(3000);
    expect(await gift()).toMatchObject({
      status: "refunded",
      refundedAmountCents: 5000,
      netAmountCents: 4825
    });
  });

  it("leaves an event another delivery processed when this one fails", async () => {
    const { service, provider, repository, gift, refundEvent } =
      await confirmedGift(create());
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

/** A confirmed 50.00 gift whose charge and 1.75 fee Stripe reported. */
async function confirmedGift(repository: GivingRepository) {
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
  await repository.updateTransactionFinanceByProviderTransactionId(
    "stripe",
    paymentIntentId,
    { providerChargeId: chargeId, feeCents: 175, netAmountCents: 4825 }
  );
  const provider = createStripeGivingProvider({
    ...testConfig,
    useMockData: true
  })!;
  const service = new GivingService(
    repository,
    seedFeatureSwitches(),
    provider
  );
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
    refundEvent,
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
