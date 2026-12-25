import { appError } from "../../shared/http/app-error.js";
import type { GivingRepository } from "./giving.repository.js";
import type { StripeGivingRefundEvent } from "./stripe-giving.provider.js";
import {
  requireStripeWebhookTransaction,
  stripeEventMetadata,
  throwUnmatchedStripeWebhook,
  validateStripeChargeTransaction
} from "./stripe_giving_webhook_checks.js";

/**
 * Brings a gift in line with what Stripe has refunded of it: a new refund
 * raises the amount, and one that failed or was canceled lowers it again, so
 * a gift that was fully refunded counts as given again.
 */
export async function applyStripeRefundEvent(
  repository: GivingRepository,
  event: StripeGivingRefundEvent
) {
  if (!event.paymentIntentId) {
    return { handled: false };
  }
  if (!event.refunds) {
    throw appError({
      code: "provider_finance_unavailable",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      statusCode: 502,
      message: "Stripe refunds of the charge were not read.",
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
  const evidence = { paymentIntentId: event.paymentIntentId };
  const gift = requireStripeWebhookTransaction(
    await repository.getTransactionByProviderTransactionId(
      "stripe",
      event.paymentIntentId
    ),
    event,
    evidence
  );
  const { refundedAmountCents, readAt } = event.refunds;
  validateStripeChargeTransaction(gift, {
    id: event.id,
    type: event.type,
    currency: event.currency,
    refundedAmountCents
  });
  const updated = requireStripeWebhookTransaction(
    await repository.applyRefundStateByProviderTransactionId(
      "stripe",
      event.paymentIntentId,
      { refundedAmountCents, readAt, metadata: stripeEventMetadata(event.raw) }
    ),
    event,
    evidence
  );
  // The payment itself is not known yet: Stripe sends the event again.
  if (updated.status !== "succeeded" && updated.status !== "refunded") {
    throwUnmatchedStripeWebhook(event, {
      transactionId: updated.id,
      currentStatus: updated.status
    });
  }
  return { handled: true };
}
