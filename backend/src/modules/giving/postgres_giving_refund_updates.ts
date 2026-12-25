import type { GivingTransaction } from "@mbc/api-contracts";
import { and, eq, sql } from "drizzle-orm";

import type { AppTransaction, AppDbOrTransaction } from "../../shared/db/client.js";
import { givingTransactions } from "../../shared/db/schema/giving.js";
import type { GivingRefundStateInput } from "./giving.repository.js";
import { refundStatus } from "./giving_calculations.js";
import { transactionFromRow } from "./postgres_giving_mappers.js";

export class PostgresGivingRefundUpdates {
  constructor(private readonly db: AppDbOrTransaction) {}

  apply(
    provider: string,
    providerTransactionId: string,
    input: GivingRefundStateInput
  ): Promise<GivingTransaction | null> {
    return this.db.transaction((transaction) =>
      applyRefundState(transaction, provider, providerTransactionId, input)
    );
  }
}

async function applyRefundState(
  transaction: AppTransaction,
  provider: string,
  providerTransactionId: string,
  { refundedAmountCents, readAt, metadata }: GivingRefundStateInput
) {
  const [gift] = await transaction
    .select()
    .from(givingTransactions)
    .where(
      and(
        eq(givingTransactions.provider, provider),
        eq(givingTransactions.providerTransactionId, providerTransactionId)
      )
    )
    .for("update");
  if (!gift) {
    return null;
  }
  if (
    (gift.status !== "succeeded" && gift.status !== "refunded") ||
    (gift.refundsReadAt && gift.refundsReadAt > readAt)
  ) {
    return transactionFromRow(gift);
  }
  const [updated] = await transaction
    .update(givingTransactions)
    .set({
      status: refundStatus(gift.amountCents, refundedAmountCents),
      refundedAmountCents,
      refundsReadAt: readAt,
      reconciliationStatus:
        gift.refundedAmountCents === refundedAmountCents
          ? gift.reconciliationStatus
          : "needs_review",
      metadata: sql`${givingTransactions.metadata} || ${JSON.stringify(metadata)}::jsonb`
    })
    .where(eq(givingTransactions.id, gift.id))
    .returning();
  return transactionFromRow(updated!);
}
