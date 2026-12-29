import type { GivingTransaction } from "@mbc/api-contracts";

import type {
  GivingChargeInput,
  GivingDisputeStateInput,
  GivingPayoutInput,
  GivingRefundStateInput,
  GivingReviewInput,
  GivingReviewResult
} from "./giving_finance_state.js";

/** The changes that decide a gift's reconciliation status. */
export interface GivingFinanceRepository {
  /**
   * Stores the charge that paid a gift. Like every change below, it leaves
   * the reconciliation status its facts lead to (giving_finance_state.ts)
   * and returns the gift as it is afterwards.
   */
  applyChargeByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingChargeInput
  ): Promise<GivingTransaction | null>;
  /**
   * Sets a paid gift's refunded amount, up or down, and with it whether the
   * gift is refunded. A state read before the one stored changes nothing,
   * nor does one for a gift that is not paid.
   */
  applyRefundStateByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingRefundStateInput
  ): Promise<GivingTransaction | null>;
  /** A state read before the one stored changes nothing. */
  applyDisputeStateByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingDisputeStateInput
  ): Promise<GivingTransaction | null>;
  /**
   * Stores which charges a payout pays out, also those no gift has yet, and
   * returns the gifts they paid.
   */
  recordPayout(
    provider: string,
    providerChargeIds: string[],
    input: GivingPayoutInput
  ): Promise<GivingTransaction[]>;
  /** Returns the gifts of the payout; none when it was not recorded. */
  failPayout(
    provider: string,
    input: GivingPayoutInput
  ): Promise<GivingTransaction[]>;
  /**
   * Marks a gift reviewed as long as its reviewKey is still the one given.
   * One already reviewed keeps its first review.
   */
  reviewTransaction(
    id: string,
    input: GivingReviewInput
  ): Promise<GivingReviewResult>;
}
