import type { GivingRepository } from "./giving.repository.js";
import type { StripeGivingDisputeEvent } from "./stripe-giving.provider.js";
import {
  requireStripeWebhookTransaction,
  stripeEventMetadata,
  stripeStateNotRead
} from "./stripe_giving_webhook_checks.js";

/**
 * Brings a gift in line with how Stripe's dispute of it stands now. The
 * event cannot say: it may arrive after the one that closed the dispute.
 */
export async function applyStripeDisputeEvent(
  repository: GivingRepository,
  event: StripeGivingDisputeEvent
) {
  if (!event.paymentIntentId) {
    return { handled: false };
  }
  if (!event.dispute) {
    throw stripeStateNotRead(event, "The Stripe dispute was not read.");
  }
  requireStripeWebhookTransaction(
    await repository.applyDisputeStateByProviderTransactionId(
      "stripe",
      event.paymentIntentId,
      { ...event.dispute, metadata: stripeEventMetadata(event.raw) }
    ),
    event,
    { paymentIntentId: event.paymentIntentId }
  );
  return { handled: true };
}
