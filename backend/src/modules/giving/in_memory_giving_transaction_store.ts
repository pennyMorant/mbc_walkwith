import type { GivingTransaction } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { GivingTransactionCreateInput } from "./giving.repository.js";
import { refundStatus } from "./giving_calculations.js";
import {
  givingReconciliation,
  type GivingChargeInput,
  type GivingDisputeStateInput,
  type GivingPayoutInput,
  type GivingRefundStateInput,
  type GivingReviewInput,
  type GivingReviewResult
} from "./giving_finance_state.js";

/** Columns of a gift that its API record does not have. */
type ProviderFacts = {
  providerChargeId?: string;
  refundsReadAt?: Date;
  disputesReadAt?: Date;
};

type PayoutCharge = { payoutId: string; payoutFailed: boolean };

export class InMemoryGivingTransactionStore {
  constructor(
    private readonly transactions: Map<string, GivingTransaction>,
    private readonly providerFacts = new Map<string, ProviderFacts>(),
    private readonly payoutCharges = new Map<string, PayoutCharge>()
  ) {}

  /** A copy whose records later changes to this store do not touch. */
  copy(transactions: Map<string, GivingTransaction>) {
    return new InMemoryGivingTransactionStore(
      transactions,
      new Map(this.providerFacts),
      new Map(this.payoutCharges)
    );
  }

  create(input: GivingTransactionCreateInput): GivingTransaction {
    const transaction: GivingTransaction = {
      id: randomUUID(),
      userId: input.userId,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      donorAddress: input.donorAddress ?? "",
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
      reviewKey: null,
      reviewedAt: null,
      reviewedByName: null,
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

  applyCharge(
    provider: string,
    providerTransactionId: string,
    { providerChargeId, availableOn, feeCents, netAmountCents }: GivingChargeInput
  ): GivingTransaction | null {
    const gift = this.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
    return (
      gift &&
      this.storeFacts(
        gift,
        {
          ...(feeCents !== undefined ? { feeCents } : {}),
          ...(netAmountCents !== undefined ? { netAmountCents } : {}),
          ...(availableOn !== undefined
            ? { availableOn: availableOn?.toISOString() ?? null }
            : {})
        },
        { providerChargeId }
      )
    );
  }

  applyRefunds(
    provider: string,
    providerTransactionId: string,
    { refundedAmountCents, readAt }: GivingRefundStateInput
  ): GivingTransaction | null {
    const gift = this.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
    if (!gift || (gift.status !== "succeeded" && gift.status !== "refunded")) {
      return gift;
    }
    const stored = this.providerFacts.get(gift.id)?.refundsReadAt;
    if (stored && stored > readAt) {
      return gift;
    }
    return this.storeFacts(
      gift,
      {
        status: refundStatus(gift.amountCents, refundedAmountCents),
        refundedAmountCents
      },
      { refundsReadAt: readAt }
    );
  }

  applyDispute(
    provider: string,
    providerTransactionId: string,
    { disputeId, disputeStatus, disputedAmountCents, readAt }: GivingDisputeStateInput
  ): GivingTransaction | null {
    const gift = this.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
    const stored = gift && this.providerFacts.get(gift.id)?.disputesReadAt;
    if (!gift || (stored && stored > readAt)) {
      return gift;
    }
    return this.storeFacts(
      gift,
      { disputeId, disputeStatus, disputedAmountCents },
      { disputesReadAt: readAt }
    );
  }

  review(
    id: string,
    { reviewKey, reviewedAt, reviewedByName }: GivingReviewInput
  ): GivingReviewResult {
    const gift = this.transactions.get(id);
    if (!gift) {
      return { status: "not_found" };
    }
    if (gift.reviewKey !== reviewKey) {
      return { status: "changed" };
    }
    if (gift.reviewedAt) {
      return { status: "already_reviewed", transaction: gift };
    }
    return {
      status: "reviewed",
      transaction: this.storeFacts(
        gift,
        { reviewedAt: reviewedAt.toISOString(), reviewedByName },
        {}
      )
    };
  }

  recordPayout(
    provider: string,
    providerChargeIds: string[],
    { payoutId }: GivingPayoutInput
  ): GivingTransaction[] {
    const keys = new Set(
      providerChargeIds.map((id) => providerChargeKey(provider, id))
    );
    for (const key of keys) {
      if (!this.payoutCharges.has(key)) {
        this.payoutCharges.set(key, { payoutId, payoutFailed: false });
      }
    }
    return this.settleCharges(keys);
  }

  failPayout(
    provider: string,
    { payoutId }: GivingPayoutInput
  ): GivingTransaction[] {
    const keys = new Set<string>();
    for (const [key, charge] of this.payoutCharges) {
      if (
        key.startsWith(providerChargeKey(provider, "")) &&
        charge.payoutId === payoutId
      ) {
        this.payoutCharges.set(key, { payoutId, payoutFailed: true });
        keys.add(key);
      }
    }
    return this.settleCharges(keys);
  }

  private settleCharges(chargeKeys: Set<string>) {
    return [...this.transactions.values()]
      .filter((gift) => {
        const chargeId = this.providerFacts.get(gift.id)?.providerChargeId;
        return (
          chargeId !== undefined &&
          chargeKeys.has(providerChargeKey(gift.provider, chargeId))
        );
      })
      .map((gift) => this.storeFacts(gift, {}, {}));
  }

  /** Writes new facts of a gift with the status they lead to. */
  private storeFacts(
    gift: GivingTransaction,
    changes: Partial<GivingTransaction>,
    facts: ProviderFacts
  ): GivingTransaction {
    const known = { ...this.providerFacts.get(gift.id), ...facts };
    this.providerFacts.set(gift.id, known);
    const payout =
      (known.providerChargeId !== undefined &&
        this.payoutCharges.get(
          providerChargeKey(gift.provider, known.providerChargeId)
        )) ||
      null;
    const changed = { ...gift, ...changes };
    const updated: GivingTransaction = {
      ...changed,
      ...(payout ? { payoutId: payout.payoutId } : {}),
      ...givingReconciliation(changed, payout)
    };
    this.transactions.set(updated.id, updated);
    return updated;
  }
}

function providerChargeKey(provider: string, providerChargeId: string) {
  return `${provider}:${providerChargeId}`;
}
