import type {
  GivingReconciliationQuery,
  GivingReconciliationResponse,
  GivingSummary,
  GivingTransaction,
  GivingTransactionStatus
} from "@mbc/api-contracts";

/**
 * What the church kept of a gift: nothing until it is paid, then the amount
 * less refunds and money lost in a dispute. Fees are the church's cost and
 * stay in; an open dispute is not lost yet. `receivedAmount` in
 * postgres_giving_queries.ts is the same rule.
 */
export function receivedAmountCents(
  gift: Pick<
    GivingTransaction,
    | "status"
    | "amountCents"
    | "refundedAmountCents"
    | "disputeStatus"
    | "disputedAmountCents"
  >
) {
  if (gift.status !== "succeeded") {
    return 0;
  }
  const lost = gift.disputeStatus === "lost" ? gift.disputedAmountCents : 0;
  return Math.max(0, gift.amountCents - gift.refundedAmountCents - lost);
}

/** What gifts add up to on totals and annual statements. */
export function sumReceivedCents(
  gifts: Array<Parameters<typeof receivedAmountCents>[0]>
) {
  return gifts.reduce((total, gift) => total + receivedAmountCents(gift), 0);
}

/** The calendar year of a moment where the church is. */
export function yearInTimeZone(at: string | Date, timeZone: string) {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" }).format(
      new Date(at)
    )
  );
}

/**
 * The total, count, donors and categories are of what the church received;
 * a gift returned in full is in none of them. Without `queryYear` the
 * transactions are of every year, and so is the summary.
 */
export function summarizeTransactions(
  transactions: GivingTransaction[],
  queryYear: number | undefined
): GivingSummary {
  const currency = transactions[0]?.currency ?? "USD";
  const byCategory = new Map<string, { amountCents: number; count: number }>();
  const donors = new Set<string>();
  let totalAmountCents = 0;
  let transactionCount = 0;
  for (const transaction of transactions) {
    const received = receivedAmountCents(transaction);
    if (received === 0) {
      continue;
    }
    totalAmountCents += received;
    transactionCount += 1;
    const existing = byCategory.get(transaction.category) ?? {
      amountCents: 0,
      count: 0
    };
    byCategory.set(transaction.category, {
      amountCents: existing.amountCents + received,
      count: existing.count + 1
    });
    donors.add(donorKey(transaction));
  }

  return {
    year: queryYear ?? null,
    totalAmountCents,
    totalFeeCents: transactions.reduce(
      (total, transaction) => total + transaction.feeCents,
      0
    ),
    totalNetAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.netAmountCents,
      0
    ),
    refundedAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.refundedAmountCents,
      0
    ),
    disputedAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.disputedAmountCents,
      0
    ),
    transactionCount,
    donorCount: donors.size,
    currency,
    byCategory: [...byCategory.entries()].map(([category, value]) => ({
      category,
      amountCents: value.amountCents,
      count: value.count
    }))
  };
}

export function summarizeReconciliationTransactions(
  transactions: GivingTransaction[],
  query: GivingReconciliationQuery & { year: number }
): GivingReconciliationResponse {
  const payoutIds = new Set(
    transactions
      .map((transaction) => transaction.payoutId)
      .filter((payoutId): payoutId is string => Boolean(payoutId))
  );

  return {
    year: query.year,
    provider: query.provider ?? null,
    currency: transactions[0]?.currency ?? "USD",
    grossAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.amountCents,
      0
    ),
    feeCents: transactions.reduce(
      (total, transaction) => total + transaction.feeCents,
      0
    ),
    netAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.netAmountCents,
      0
    ),
    refundedAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.refundedAmountCents,
      0
    ),
    disputedAmountCents: transactions.reduce(
      (total, transaction) => total + transaction.disputedAmountCents,
      0
    ),
    transactionCount: transactions.length,
    unreconciledCount: transactions.filter(
      (transaction) => transaction.reconciliationStatus === "unreconciled"
    ).length,
    needsReviewCount: transactions.filter(
      (transaction) => transaction.reconciliationStatus === "needs_review"
    ).length,
    disputeCount: transactions.filter(
      (transaction) => transaction.disputeStatus !== "none"
    ).length,
    payoutCount: payoutIds.size
  };
}

/** A gift is refunded once all of it is. */
export function refundStatus(amountCents: number, refundedAmountCents: number) {
  return refundedAmountCents >= amountCents
    ? ("refunded" as const)
    : ("succeeded" as const);
}

export function providerEventKey(provider: string, providerEventId: string) {
  return `${provider}:${providerEventId}`;
}

export function canApplyGivingStatusUpdate(
  current: GivingTransactionStatus,
  next: GivingTransactionStatus
) {
  if (current === next) {
    return true;
  }
  if (current === "pending") {
    return next === "succeeded" || next === "failed";
  }
  if (current === "succeeded") {
    return next === "refunded";
  }
  if (current === "failed") {
    return next === "succeeded";
  }
  return false;
}

function donorKey(transaction: GivingTransaction) {
  return transaction.userId ?? transaction.donorEmail ?? transaction.donorName;
}
