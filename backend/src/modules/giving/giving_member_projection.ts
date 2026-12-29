import type {
  GivingSummary,
  GivingTransaction,
  MemberGivingSummary,
  MemberGivingTransaction
} from "@mbc/api-contracts";

import { receivedAmountCents } from "./giving_calculations.js";

/**
 * A member reads their gifts without the finance view: no donor identity,
 * fees, net, payouts, disputes, reconciliation or provider ids.
 */
export function toMemberGivingTransaction(
  transaction: GivingTransaction
): MemberGivingTransaction {
  return {
    id: transaction.id,
    amountCents: transaction.amountCents,
    receivedAmountCents: receivedAmountCents(transaction),
    currency: transaction.currency,
    category: transaction.category,
    status: transaction.status,
    givenAt: transaction.givenAt
  };
}

export function toMemberGivingSummary(
  summary: GivingSummary
): MemberGivingSummary {
  return {
    year: summary.year,
    totalAmountCents: summary.totalAmountCents,
    transactionCount: summary.transactionCount,
    currency: summary.currency
  };
}
