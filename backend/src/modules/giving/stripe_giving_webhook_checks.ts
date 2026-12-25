import type { GivingTransaction } from "@mbc/api-contracts";

import { appError } from "../../shared/http/app-error.js";

export function validateStripeChargeTransaction(
  transaction: GivingTransaction,
  event: {
    id: string;
    type: string;
    amountCents?: number;
    currency: string;
    refundedAmountCents?: number;
  }
) {
  const mismatch =
    (event.amountCents !== undefined &&
      event.amountCents !== transaction.amountCents) ||
    event.currency.toUpperCase() !== transaction.currency.toUpperCase() ||
    (event.refundedAmountCents !== undefined &&
      (event.refundedAmountCents < 0 ||
        event.refundedAmountCents > transaction.amountCents));
  if (!mismatch) {
    return;
  }
  throw appError({
    code: "provider_event_transaction_mismatch",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Stripe charge does not match the canonical giving transaction.",
    recoverable: true,
    retryable: false,
    evidence: {
      provider: "stripe",
      providerEventId: event.id,
      eventType: event.type,
      transactionId: transaction.id
    },
    nextAction: "inspect_provider_event"
  });
}

export function requireStripeWebhookTransaction(
  transaction: GivingTransaction | null,
  event: { id: string; type: string },
  evidence: Record<string, unknown>
) {
  if (transaction) {
    return transaction;
  }
  throwUnmatchedStripeWebhook(event, evidence);
}

export function throwUnmatchedStripeWebhook(
  event: { id: string; type: string },
  evidence: Record<string, unknown>
): never {
  throw appError({
    code: "provider_event_unhandled",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Stripe webhook did not match a giving transaction.",
    recoverable: true,
    retryable: false,
    evidence: {
      provider: "stripe",
      providerEventId: event.id,
      eventType: event.type,
      ...evidence
    },
    nextAction: "inspect_provider_event"
  });
}

/** The state an event is about could not be read; Stripe sends it again. */
export function stripeStateNotRead(
  event: { id: string; type: string },
  message: string
) {
  return appError({
    code: "provider_finance_unavailable",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 502,
    message,
    recoverable: true,
    retryable: true,
    evidence: {
      provider: "stripe",
      providerEventId: event.id,
      eventType: event.type
    },
    nextAction: "retry"
  });
}

export function stripeEventMetadata(raw: Record<string, unknown>) {
  return { stripeLastEvent: raw };
}
