import type { GivingTransaction } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  GivingRefundStateInput,
  GivingTransactionCreateInput,
  GivingTransactionFinanceUpdateInput
} from "./giving.repository.js";
import { financeUpdate, refundStatus } from "./giving_calculations.js";

export class InMemoryGivingTransactionStore {
  constructor(
    private readonly transactions: Map<string, GivingTransaction>,
    private readonly providerChargeTransactionIds = new Map<string, string>(),
    private readonly refundsReadAt = new Map<string, Date>()
  ) {}

  /** A copy whose records later changes to this store do not touch. */
  copy(transactions: Map<string, GivingTransaction>) {
    return new InMemoryGivingTransactionStore(
      transactions,
      new Map(this.providerChargeTransactionIds),
      new Map(this.refundsReadAt)
    );
  }

  create(input: GivingTransactionCreateInput): GivingTransaction {
    const transaction: GivingTransaction = {
      id: randomUUID(),
      userId: input.userId,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      billingName: null,
      billingEmail: null,
      provider: input.provider,
      providerTransactionId: input.providerTransactionId ?? null,
      providerCheckoutSessionId: input.providerCheckoutSessionId ?? null,
      amountCents: input.amountCents,
      feeCents: 0,
      netAmountCents: input.status === "succeeded" ? input.amountCents : 0,
      refundedAmountCents: 0,
      currency: input.currency,
      category: input.category,
      fundId: input.fundId ?? null,
      status: input.status,
      reconciliationStatus: "unreconciled",
      payoutId: null,
      availableOn: null,
      disputeId: null,
      disputeStatus: "none",
      disputedAmountCents: 0,
      givenAt: input.givenAt.toISOString(),
      createdAt: new Date().toISOString()
    };
    this.transactions.set(transaction.id, transaction);
    return transaction;
  }

  getByProviderTransactionId(
    provider: string,
    providerTransactionId: string
  ): GivingTransaction | null {
    return (
      [...this.transactions.values()].find(
        (transaction) =>
          transaction.provider === provider &&
          transaction.providerTransactionId === providerTransactionId
      ) ?? null
    );
  }

  byProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingTransactionFinanceUpdateInput
  ): GivingTransaction | null {
    const transaction = this.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
    if (!transaction) {
      return null;
    }
    const updated = this.update(transaction, input);
    if (input.providerChargeId) {
      this.providerChargeTransactionIds.set(
        providerChargeKey(provider, input.providerChargeId),
        updated.id
      );
    }
    return updated;
  }

  applyRefundState(
    provider: string,
    providerTransactionId: string,
    { refundedAmountCents, readAt }: GivingRefundStateInput
  ): GivingTransaction | null {
    const transaction = this.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
    if (
      !transaction ||
      (transaction.status !== "succeeded" && transaction.status !== "refunded")
    ) {
      return transaction;
    }
    const stored = this.refundsReadAt.get(transaction.id);
    if (stored && stored > readAt) {
      return transaction;
    }
    const updated: GivingTransaction = {
      ...transaction,
      status: refundStatus(transaction.amountCents, refundedAmountCents),
      refundedAmountCents,
      reconciliationStatus:
        transaction.refundedAmountCents === refundedAmountCents
          ? transaction.reconciliationStatus
          : "needs_review"
    };
    this.transactions.set(updated.id, updated);
    this.refundsReadAt.set(updated.id, readAt);
    return updated;
  }

  byProviderChargeIds(
    provider: string,
    providerChargeIds: string[],
    input: GivingTransactionFinanceUpdateInput
  ): GivingTransaction[] {
    const transactionIds = new Set(
      providerChargeIds
        .map((chargeId) =>
          this.providerChargeTransactionIds.get(
            providerChargeKey(provider, chargeId)
          )
        )
        .filter((id): id is string => Boolean(id))
    );
    return [...this.transactions.values()]
      .filter((transaction) => transactionIds.has(transaction.id))
      .map((transaction) => this.update(transaction, input));
  }

  byPayoutId(
    provider: string,
    payoutId: string,
    input: GivingTransactionFinanceUpdateInput
  ): GivingTransaction[] {
    return [...this.transactions.values()]
      .filter(
        (transaction) =>
          transaction.provider === provider && transaction.payoutId === payoutId
      )
      .map((transaction) => this.update(transaction, input));
  }

  private update(
    transaction: GivingTransaction,
    input: GivingTransactionFinanceUpdateInput
  ) {
    const updated = { ...transaction, ...financeUpdate(input) };
    this.transactions.set(updated.id, updated);
    return updated;
  }
}

function providerChargeKey(provider: string, providerChargeId: string) {
  return `${provider}:${providerChargeId}`;
}
