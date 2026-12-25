import type {
  GivingDisputeStatus,
  GivingReconciliationStatus
} from "@mbc/api-contracts";

/**
 * What the payment provider reports of a paid gift. Each report stores only
 * its own facts, and the reconciliation status follows from all of them, so
 * the order in which they arrive does not matter.
 */

/** The charge that paid a gift; fee and net amount may follow later. */
export type GivingChargeInput = {
  providerChargeId: string;
  feeCents?: number;
  netAmountCents?: number;
  availableOn?: Date | null;
  metadata?: Record<string, unknown>;
};

/** What the provider had refunded of a gift when it was asked. */
export type GivingRefundStateInput = {
  refundedAmountCents: number;
  readAt: Date;
  metadata: Record<string, unknown>;
};

/** How a gift's disputes stood when the provider was asked. */
export type GivingDisputeStateInput = {
  disputeId: string;
  disputeStatus: GivingDisputeStatus;
  disputedAmountCents: number;
  readAt: Date;
  metadata: Record<string, unknown>;
};

export type GivingPayoutInput = {
  payoutId: string;
  metadata: Record<string, unknown>;
};

/** Whether the disputed money is, or may still be, taken back. */
export function isDisputeUnsettled(status: GivingDisputeStatus) {
  return status === "warning" || status === "open" || status === "lost";
}

/**
 * A gift with money in question needs review, paid out or not. Once nothing
 * is in question (a won dispute, a failed refund), it is reconciled when its
 * payout is.
 */
export function givingReconciliationStatus(
  gift: { refundedAmountCents: number; disputeStatus: GivingDisputeStatus },
  payout: { payoutFailed: boolean } | null
): GivingReconciliationStatus {
  if (
    gift.refundedAmountCents > 0 ||
    isDisputeUnsettled(gift.disputeStatus) ||
    payout?.payoutFailed
  ) {
    return "needs_review";
  }
  return payout ? "reconciled" : "unreconciled";
}
