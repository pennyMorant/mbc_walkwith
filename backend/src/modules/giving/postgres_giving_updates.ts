import { sql } from "drizzle-orm";

import { givingTransactions } from "../../shared/db/schema/giving.js";
import type {
  GivingTransactionFinanceUpdateInput,
  GivingTransactionStatusUpdateInput
} from "./giving.repository.js";

/**
 * The refunded amount is cumulative and Stripe delivers events in any order,
 * so an older event never lowers it.
 */
export function financeUpdateSet(
  input: GivingTransactionStatusUpdateInput | GivingTransactionFinanceUpdateInput
) {
  return {
    ...(input.feeCents !== undefined ? { feeCents: input.feeCents } : {}),
    ...(input.netAmountCents !== undefined
      ? { netAmountCents: input.netAmountCents }
      : {}),
    ...(input.refundedAmountCents !== undefined
      ? {
          refundedAmountCents: sql`greatest(${givingTransactions.refundedAmountCents}, ${input.refundedAmountCents})`
        }
      : {}),
    ...(input.reconciliationStatus !== undefined
      ? { reconciliationStatus: input.reconciliationStatus }
      : {}),
    ...(input.payoutId !== undefined ? { payoutId: input.payoutId } : {}),
    ...(input.availableOn !== undefined
      ? { availableOn: input.availableOn }
      : {}),
    ...(input.disputeId !== undefined ? { disputeId: input.disputeId } : {}),
    ...(input.disputeStatus !== undefined
      ? { disputeStatus: input.disputeStatus }
      : {}),
    ...(input.disputedAmountCents !== undefined
      ? { disputedAmountCents: input.disputedAmountCents }
      : {})
  };
}
