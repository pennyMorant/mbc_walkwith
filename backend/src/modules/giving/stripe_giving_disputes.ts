import type { GivingDisputeStatus } from "@mbc/api-contracts";

import { isDisputeUnsettled } from "./giving_finance_state.js";

export type StripeDispute = { id: string; status: string; amountCents: number };

/** How a payment's disputes stand; the one that needs most care names them. */
export type StripePaymentDispute = {
  disputeId: string;
  disputeStatus: GivingDisputeStatus;
  disputedAmountCents: number;
  /** When Stripe was asked. */
  readAt: Date;
};

const mostPressingFirst: GivingDisputeStatus[] = [
  "open",
  "warning",
  "lost",
  "won",
  "closed"
];

/** Null without disputes. Of several alike, the first is taken. */
export function summarizeStripeDisputes(
  disputes: StripeDispute[],
  readAt: Date
): StripePaymentDispute | null {
  const known = disputes
    .map((dispute) => ({
      ...dispute,
      status: normalizeDisputeStatus(dispute.status)
    }))
    .sort(
      (left, right) =>
        mostPressingFirst.indexOf(left.status) -
        mostPressingFirst.indexOf(right.status)
    );
  const [first] = known;
  return first
    ? {
        disputeId: first.id,
        disputeStatus: first.status,
        disputedAmountCents: known
          .filter((dispute) => isDisputeUnsettled(dispute.status))
          .reduce((total, dispute) => total + dispute.amountCents, 0),
        readAt
      }
    : null;
}

function normalizeDisputeStatus(status: string): GivingDisputeStatus {
  switch (status) {
    case "warning_needs_response":
    case "warning_under_review":
      return "warning";
    case "warning_closed":
    // Settled before it became a dispute: nothing is taken back by it.
    case "prevented":
      return "closed";
    case "won":
    case "lost":
      return status;
    default:
      return "open";
  }
}
