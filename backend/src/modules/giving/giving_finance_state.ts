import type {
  GivingDisputeStatus,
  GivingReconciliationStatus,
  GivingTransaction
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

/** An admin's review of what the gift's reviewKey named when they saw it. */
export type GivingReviewInput = {
  reviewKey: string;
  reviewedAt: Date;
  reviewedByName: string;
};

export type GivingReviewResult =
  | { status: "reviewed" | "already_reviewed"; transaction: GivingTransaction }
  | { status: "changed" }
  | { status: "not_found" };

/** Whether the disputed money is, or may still be, taken back. */
export function isDisputeUnsettled(status: GivingDisputeStatus) {
  return status === "warning" || status === "open" || status === "lost";
}

type GiftInQuestion = {
  refundedAmountCents: number;
  disputeId: string | null;
  disputeStatus: GivingDisputeStatus;
  disputedAmountCents: number;
};

type GiftPayout = { payoutId: string; payoutFailed: boolean };

type GiftReview<Time> = {
  reviewKey: string | null;
  reviewedAt: Time | null;
  reviewedByName: string | null;
};

/**
 * Names the money of a gift that is in question, paid out or not: a refund,
 * an unsettled dispute, a failed payout. Null when there is none (a won
 * dispute, a failed refund).
 */
function givingReviewKey(gift: GiftInQuestion, payout: GiftPayout | null) {
  const parts = [
    ...(gift.refundedAmountCents > 0
      ? [`refunded:${gift.refundedAmountCents}`]
      : []),
    ...(isDisputeUnsettled(gift.disputeStatus)
      ? [
          `dispute:${gift.disputeId}:${gift.disputeStatus}:${gift.disputedAmountCents}`
        ]
      : []),
    ...(payout?.payoutFailed ? [`payout_failed:${payout.payoutId}`] : [])
  ];
  return parts.length > 0 ? parts.join(";") : null;
}

/**
 * The review and reconciliation status that follow from a gift's facts. A
 * review holds for what was reviewed only: other money in question needs
 * review again. With none in question the payout decides.
 */
export function givingReconciliation<Time>(
  gift: GiftInQuestion & GiftReview<Time>,
  payout: GiftPayout | null
): GiftReview<Time> & { reconciliationStatus: GivingReconciliationStatus } {
  const reviewKey = givingReviewKey(gift, payout);
  const reviewed = reviewKey !== null && reviewKey === gift.reviewKey;
  const reviewedAt = reviewed ? gift.reviewedAt : null;
  return {
    reviewKey,
    reviewedAt,
    reviewedByName: reviewed ? gift.reviewedByName : null,
    reconciliationStatus:
      reviewKey !== null
        ? reviewedAt
          ? "reviewed"
          : "needs_review"
        : payout
          ? "reconciled"
          : "unreconciled"
  };
}
