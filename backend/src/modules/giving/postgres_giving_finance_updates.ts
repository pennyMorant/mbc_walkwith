import type { GivingTransaction } from "@mbc/api-contracts";
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";

import type {
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import {
  givingPayoutCharges,
  givingTransactions
} from "../../shared/db/schema/giving.js";
import {
  givingReconciliation,
  type GivingChargeInput,
  type GivingDisputeStateInput,
  type GivingPayoutInput,
  type GivingRefundStateInput,
  type GivingReviewInput,
  type GivingReviewResult
} from "./giving_finance_state.js";
import { refundStatus } from "./giving_calculations.js";
import { transactionFromRow } from "./postgres_giving_mappers.js";

type GiftRow = typeof givingTransactions.$inferSelect;
type GiftFacts = Partial<GiftRow>;

/**
 * Stores what the provider reports of a gift. Each change locks the gift,
 * then reads its payout, so of two changes at once the later sees both.
 */
export class PostgresGivingFinanceUpdates {
  constructor(private readonly db: AppDbOrTransaction) {}

  applyCharge(
    provider: string,
    providerTransactionId: string,
    { metadata, ...charge }: GivingChargeInput
  ): Promise<GivingTransaction | null> {
    return this.db.transaction(async (transaction) => {
      await lockPayoutCharges(transaction, provider);
      const gift = await lockGift(transaction, provider, providerTransactionId);
      return gift && storeFacts(transaction, gift, charge, metadata ?? {});
    });
  }

  applyRefunds(
    provider: string,
    providerTransactionId: string,
    { refundedAmountCents, readAt, metadata }: GivingRefundStateInput
  ): Promise<GivingTransaction | null> {
    return this.db.transaction(async (transaction) => {
      const gift = await lockGift(transaction, provider, providerTransactionId);
      if (!gift) {
        return null;
      }
      if (
        (gift.status !== "succeeded" && gift.status !== "refunded") ||
        (gift.refundsReadAt && gift.refundsReadAt > readAt)
      ) {
        return transactionFromRow(gift);
      }
      return storeFacts(
        transaction,
        gift,
        {
          status: refundStatus(gift.amountCents, refundedAmountCents),
          refundedAmountCents,
          refundsReadAt: readAt
        },
        metadata
      );
    });
  }

  applyDispute(
    provider: string,
    providerTransactionId: string,
    { readAt, metadata, ...dispute }: GivingDisputeStateInput
  ): Promise<GivingTransaction | null> {
    return this.db.transaction(async (transaction) => {
      const gift = await lockGift(transaction, provider, providerTransactionId);
      if (!gift) {
        return null;
      }
      if (gift.disputesReadAt && gift.disputesReadAt > readAt) {
        return transactionFromRow(gift);
      }
      return storeFacts(
        transaction,
        gift,
        { ...dispute, disputesReadAt: readAt },
        metadata
      );
    });
  }

  reviewTransaction(
    id: string,
    { reviewKey, ...review }: GivingReviewInput
  ): Promise<GivingReviewResult> {
    return this.db.transaction(async (transaction) => {
      const [gift] = await lockGifts(transaction, eq(givingTransactions.id, id));
      if (!gift) {
        return { status: "not_found" };
      }
      if (gift.reviewKey !== reviewKey) {
        return { status: "changed" };
      }
      if (gift.reviewedAt) {
        return {
          status: "already_reviewed",
          transaction: transactionFromRow(gift)
        };
      }
      return {
        status: "reviewed",
        transaction: await storeFacts(transaction, gift, review, {})
      };
    });
  }

  recordPayout(
    provider: string,
    providerChargeIds: string[],
    { payoutId, metadata }: GivingPayoutInput
  ): Promise<GivingTransaction[]> {
    return this.db.transaction(async (transaction) => {
      if (providerChargeIds.length === 0) {
        return [];
      }
      await lockPayoutCharges(transaction, provider);
      // A charge is in one payout, reported once; what is known stays.
      await transaction
        .insert(givingPayoutCharges)
        .values(
          providerChargeIds.map((providerChargeId) => ({
            provider,
            providerChargeId,
            payoutId
          }))
        )
        .onConflictDoNothing();
      return settleCharges(transaction, provider, providerChargeIds, metadata);
    });
  }

  failPayout(
    provider: string,
    { payoutId, metadata }: GivingPayoutInput
  ): Promise<GivingTransaction[]> {
    return this.db.transaction(async (transaction) => {
      await lockPayoutCharges(transaction, provider);
      const charges = await transaction
        .update(givingPayoutCharges)
        .set({ payoutFailed: true })
        .where(
          and(
            eq(givingPayoutCharges.provider, provider),
            eq(givingPayoutCharges.payoutId, payoutId)
          )
        )
        .returning({ id: givingPayoutCharges.providerChargeId });
      return settleCharges(
        transaction,
        provider,
        charges.map((charge) => charge.id),
        metadata
      );
    });
  }
}

/**
 * Payouts and new charge ids wait for each other until the transaction
 * ends: otherwise a payout could miss the gift whose charge id is being
 * stored, while that change misses the payout.
 */
async function lockPayoutCharges(transaction: AppTransaction, provider: string) {
  await transaction.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`giving_payout_charges:${provider}`}))`
  );
}

async function lockGift(
  transaction: AppTransaction,
  provider: string,
  providerTransactionId: string
): Promise<GiftRow | null> {
  const [gift] = await lockGifts(
    transaction,
    and(
      eq(givingTransactions.provider, provider),
      eq(givingTransactions.providerTransactionId, providerTransactionId)
    )!
  );
  return gift ?? null;
}

function lockGifts(transaction: AppTransaction, where: SQL) {
  return transaction
    .select()
    .from(givingTransactions)
    .where(where)
    .orderBy(asc(givingTransactions.id))
    .for("update");
}

async function settleCharges(
  transaction: AppTransaction,
  provider: string,
  providerChargeIds: string[],
  metadata: Record<string, unknown>
): Promise<GivingTransaction[]> {
  if (providerChargeIds.length === 0) {
    return [];
  }
  const gifts = await lockGifts(
    transaction,
    and(
      eq(givingTransactions.provider, provider),
      inArray(givingTransactions.providerChargeId, providerChargeIds)
    )!
  );
  const settled: GivingTransaction[] = [];
  for (const gift of gifts) {
    settled.push(await storeFacts(transaction, gift, {}, metadata));
  }
  return settled;
}

/** Writes new facts of a locked gift with the status they lead to. */
async function storeFacts(
  transaction: AppTransaction,
  gift: GiftRow,
  facts: GiftFacts,
  metadata: Record<string, unknown>
): Promise<GivingTransaction> {
  const known = { ...gift, ...facts };
  const [payout] = known.providerChargeId
    ? await transaction
        .select()
        .from(givingPayoutCharges)
        .where(
          and(
            eq(givingPayoutCharges.provider, gift.provider),
            eq(givingPayoutCharges.providerChargeId, known.providerChargeId)
          )
        )
    : [];
  const [updated] = await transaction
    .update(givingTransactions)
    .set({
      ...facts,
      ...(payout ? { payoutId: payout.payoutId } : {}),
      ...givingReconciliation(known, payout ?? null),
      metadata: sql`${givingTransactions.metadata} || ${JSON.stringify(metadata)}::jsonb`
    })
    .where(eq(givingTransactions.id, gift.id))
    .returning();
  return transactionFromRow(updated!);
}
