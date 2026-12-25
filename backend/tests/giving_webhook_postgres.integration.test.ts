import { execFile } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createStripeGivingProvider } from "../src/modules/giving/stripe-giving.provider.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webhookSecret = "whsec_test_postgres_webhook";

describeIfDatabase("Stripe webhook Postgres transactions", () => {
  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  it("applies one concurrent replay under the provider event row lock", async () => {
    const repository = new PostgresGivingRepository(
      createDbFromConnectionString(testDatabaseUrl!)
    );
    const service = new GivingService(
      holdFirstTransactionAfterLock(repository, 300),
      seedFeatureSwitches(),
      stripeProvider()
    );
    const { transactionId, payload, signature } = await checkoutCompletedEvent(
      repository,
      5000
    );

    const results = await Promise.all([
      service.handleStripeWebhook(payload, signature),
      service.handleStripeWebhook(payload, signature),
      service.handleStripeWebhook(payload, signature)
    ]);

    expect(results.filter((result) => !isDuplicateWebhook(result))).toHaveLength(1);
    const updated = await repository.getTransactionById(transactionId);
    expect(updated?.status).toBe("succeeded");
    expect(await providerEventStatus(repository, payload)).toBe("processed");
  });

  it("rolls back transaction writes and keeps a failed event for retry", async () => {
    const repository = new PostgresGivingRepository(
      createDbFromConnectionString(testDatabaseUrl!)
    );
    const failOnce = { remaining: 1 };
    const service = new GivingService(
      failProcessedMarkInTransaction(repository, failOnce),
      seedFeatureSwitches(),
      stripeProvider()
    );
    const { transactionId, payload, signature } = await checkoutCompletedEvent(
      repository,
      2500
    );

    await expect(
      service.handleStripeWebhook(payload, signature)
    ).rejects.toThrow("simulated crash before marking event processed");

    expect((await repository.getTransactionById(transactionId))?.status).toBe(
      "pending"
    );
    expect(await providerEventStatus(repository, payload)).toBe("failed");

    const retried = await service.handleStripeWebhook(payload, signature);
    expect(isDuplicateWebhook(retried)).toBe(false);
    expect((await repository.getTransactionById(transactionId))?.status).toBe(
      "succeeded"
    );
    expect(await providerEventStatus(repository, payload)).toBe("processed");
  });

  it("reconciles a gift whose charge and payout are stored at the same time", async () => {
    const repository = new PostgresGivingRepository(
      createDbFromConnectionString(testDatabaseUrl!)
    );
    for (const first of ["charge", "payout"] as const) {
      const { transactionId, suffix } = await pendingGift(repository, 5000);
      const paymentIntentId = `pi_test_${suffix}`;
      await repository.updateTransactionStatusById("stripe", transactionId, {
        status: "succeeded",
        providerTransactionId: paymentIntentId
      });
      const store = {
        charge: (target: GivingRepository): Promise<unknown> =>
          target.applyChargeByProviderTransactionId("stripe", paymentIntentId, {
            providerChargeId: `ch_test_${suffix}`
          }),
        payout: (target: GivingRepository): Promise<unknown> =>
          target.recordPayout("stripe", [`ch_test_${suffix}`], {
            payoutId: `po_test_${suffix}`,
            metadata: {}
          })
      };
      const second = first === "charge" ? "payout" : "charge";
      let concurrent!: Promise<unknown>;
      await repository.runInTransaction(async (transaction) => {
        await store[first](transaction);
        // The other change starts while this one has not committed.
        concurrent = store[second](repository);
        await new Promise((resolveHold) => setTimeout(resolveHold, 200));
      });
      await concurrent;
      expect(await repository.getTransactionById(transactionId)).toMatchObject({
        payoutId: `po_test_${suffix}`,
        reconciliationStatus: "reconciled"
      });
    }
  });

  it("keeps the donor of record when Stripe reports another payer or none", async () => {
    const repository = new PostgresGivingRepository(
      createDbFromConnectionString(testDatabaseUrl!)
    );
    const service = new GivingService(
      repository,
      seedFeatureSwitches(),
      stripeProvider()
    );
    const { transactionId, sessionId, suffix } = await pendingGift(
      repository,
      3000
    );
    const checkoutEvent = (
      type: string,
      paymentStatus: string,
      customerDetails?: Record<string, unknown>
    ) =>
      signedEvent({
        id: `evt_test_${type}_${suffix}`,
        type,
        data: {
          object: {
            id: sessionId,
            payment_intent: `pi_test_${suffix}`,
            payment_status: paymentStatus,
            amount_total: 3000,
            currency: "usd",
            ...(customerDetails ? { customer_details: customerDetails } : {}),
            metadata: { transactionId }
          }
        }
      });

    const completed = checkoutEvent("checkout.session.completed", "unpaid", {
      name: "Spouse Card Holder",
      email: "spouse-card@example.com"
    });
    await service.handleStripeWebhook(completed.payload, completed.signature);
    expect(await repository.getTransactionById(transactionId)).toMatchObject({
      status: "pending",
      donorName: "Integration Donor",
      donorEmail: "donor@example.com",
      billingName: "Spouse Card Holder",
      billingEmail: "spouse-card@example.com"
    });

    // No payer details at all: nothing is blanked.
    const succeeded = checkoutEvent(
      "checkout.session.async_payment_succeeded",
      "paid"
    );
    await service.handleStripeWebhook(succeeded.payload, succeeded.signature);
    expect(await repository.getTransactionById(transactionId)).toMatchObject({
      status: "succeeded",
      donorName: "Integration Donor",
      donorEmail: "donor@example.com",
      billingName: "Spouse Card Holder",
      billingEmail: "spouse-card@example.com"
    });
  });
});

function isDuplicateWebhook(result: object) {
  return "duplicate" in result && result.duplicate === true;
}

function stripeProvider() {
  return createStripeGivingProvider({
    ...testConfig,
    stripeSecretKey: "sk_test_postgres_webhook",
    stripeWebhookSecret: webhookSecret
  });
}

async function checkoutCompletedEvent(
  repository: GivingRepository,
  amountCents: number
) {
  const { transactionId, sessionId, suffix } = await pendingGift(
    repository,
    amountCents
  );
  return {
    transactionId,
    ...signedEvent({
      id: `evt_test_${suffix}`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          payment_intent: `pi_test_${suffix}`,
          payment_status: "paid",
          amount_total: amountCents,
          currency: "usd",
          metadata: { transactionId }
        }
      }
    })
  };
}

async function pendingGift(repository: GivingRepository, amountCents: number) {
  const suffix = randomUUID();
  const sessionId = `cs_test_${suffix}`;
  const pending = await repository.createTransaction({
    userId: null,
    donorName: "Integration Donor",
    donorEmail: "donor@example.com",
    provider: "stripe",
    providerCheckoutSessionId: sessionId,
    amountCents,
    currency: "USD",
    category: "tithe",
    status: "pending",
    givenAt: new Date("2026-05-01T12:00:00.000Z")
  });
  return { transactionId: pending.id, sessionId, suffix };
}

function signedEvent(event: Record<string, unknown>) {
  const raw = JSON.stringify(event);
  return { payload: Buffer.from(raw), signature: signStripePayload(raw) };
}

async function providerEventStatus(
  repository: GivingRepository,
  payload: Buffer
) {
  const eventId = (JSON.parse(payload.toString()) as { id: string }).id;
  const { items: events } = await repository.listProviderEvents({
    provider: "stripe",
    limit: 100
  });
  return events.find((event) => event.providerEventId === eventId)?.status;
}

/**
 * Keeps the first webhook transaction open after it records (and locks) the
 * provider event, so concurrent replays reach their in-transaction check while
 * the first one has not committed yet.
 */
function holdFirstTransactionAfterLock(
  repository: GivingRepository,
  holdMs: number
): GivingRepository {
  let transactions = 0;
  return wrapTransactions(repository, (tx) => {
    transactions += 1;
    if (transactions !== 1) {
      return tx;
    }
    return overrideMethod(tx, "recordProviderEvent", async (target, args) => {
      const recorded = await target.recordProviderEvent(...args);
      await new Promise((resolveHold) => setTimeout(resolveHold, holdMs));
      return recorded;
    });
  });
}

/**
 * Wraps the repository so the transaction-scoped repository fails once while
 * marking the event processed, after the gift status update already ran.
 */
function failProcessedMarkInTransaction(
  repository: GivingRepository,
  failOnce: { remaining: number }
): GivingRepository {
  return wrapTransactions(repository, (tx) =>
    overrideMethod(tx, "markProviderEvent", async (target, args) => {
      if (args[2].status === "processed" && failOnce.remaining > 0) {
        failOnce.remaining -= 1;
        throw new Error("simulated crash before marking event processed");
      }
      return target.markProviderEvent(...args);
    })
  );
}

function wrapTransactions(
  repository: GivingRepository,
  wrapTx: (tx: GivingRepository) => GivingRepository
): GivingRepository {
  return overrideMethod(repository, "runInTransaction", (target, [fn]) =>
    target.runInTransaction((tx, audit) => fn(wrapTx(tx), audit))
  );
}

function overrideMethod<K extends keyof GivingRepository>(
  repository: GivingRepository,
  name: K,
  implementation: (
    target: GivingRepository,
    args: Parameters<Extract<GivingRepository[K], (...args: never[]) => unknown>>
  ) => unknown
): GivingRepository {
  return new Proxy(repository, {
    get(target, property) {
      if (property === name) {
        return (...args: never[]) => implementation(target, args as never);
      }
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
}

function signStripePayload(payload: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${digest}`;
}
