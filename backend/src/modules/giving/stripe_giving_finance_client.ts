import type { AppConfig } from "../../config/env.js";
import { appError } from "../../shared/http/app-error.js";
import type { StripeChargeRefunds } from "./stripe-giving.provider.js";
import {
  summarizeStripeDisputes,
  type StripeDispute,
  type StripePaymentDispute
} from "./stripe_giving_disputes.js";

type StripeBalanceTransaction = {
  id: string;
  grossAmountCents: number;
  currency: string;
  feeCents: number;
  netAmountCents: number;
  availableOn: Date | null;
};

export class StripeGivingFinanceClient {
  constructor(private readonly config: AppConfig) {}

  async retrieveBalanceTransaction(
    balanceTransactionId: string
  ): Promise<StripeBalanceTransaction> {
    const data = await this.request(
      `/v1/balance_transactions/${encodeURIComponent(balanceTransactionId)}`
    );
    const id = requireString(data, "id");
    if (id !== balanceTransactionId) {
      throw invalidStripeFinanceResponse("id");
    }
    return {
      id,
      grossAmountCents: requireNumber(data, "amount"),
      currency: requireString(data, "currency").toUpperCase(),
      feeCents: requireNumber(data, "fee"),
      netAmountCents: requireNumber(data, "net"),
      availableOn: timestampDate(optionalNumber(data, "available_on"))
    };
  }

  /**
   * The charges a payout pays out. Stripe types the balance transaction of a
   * card charge `charge` and that of a bank debit (ACH) `payment`.
   */
  async listPayoutChargeIds(payoutId: string): Promise<string[]> {
    const chargeIds = new Set<string>();
    await this.readEveryPage(
      "/v1/balance_transactions",
      { payout: payoutId },
      (item) => {
        const source = optionalString(item, "source");
        const type = optionalString(item, "type");
        if (source && (type === "charge" || type === "payment")) {
          chargeIds.add(source);
        }
      }
    );
    return [...chargeIds];
  }

  /** The sum of the charge's refunds that were not canceled and did not fail. */
  async readChargeRefunds(chargeId: string): Promise<StripeChargeRefunds> {
    const readAt = new Date();
    let refundedAmountCents = 0;
    await this.readEveryPage("/v1/refunds", { charge: chargeId }, (refund) => {
      const status = requireString(refund, "status");
      const amountCents = requireNumber(refund, "amount");
      if (status !== "failed" && status !== "canceled") {
        refundedAmountCents += amountCents;
      }
    });
    return { refundedAmountCents, readAt };
  }

  /** Null when Stripe lists no dispute of the payment. */
  async readPaymentDispute(
    paymentIntentId: string
  ): Promise<StripePaymentDispute | null> {
    const readAt = new Date();
    const disputes: StripeDispute[] = [];
    await this.readEveryPage(
      "/v1/disputes",
      { payment_intent: paymentIntentId },
      (dispute) =>
        disputes.push({
          id: requireString(dispute, "id"),
          status: requireString(dispute, "status"),
          amountCents: requireNumber(dispute, "amount")
        })
    );
    return summarizeStripeDisputes(disputes, readAt);
  }

  private async readEveryPage(
    path: string,
    filters: Record<string, string>,
    read: (item: Record<string, unknown>) => void
  ): Promise<void> {
    let startingAfter: string | null = null;
    do {
      const query = new URLSearchParams({ ...filters, limit: "100" });
      if (startingAfter) {
        query.set("starting_after", startingAfter);
      }
      const page = await this.request(`${path}?${query}`);
      const items = Array.isArray(page.data) ? page.data : null;
      if (!items) {
        throw invalidStripeFinanceResponse("data");
      }
      for (const item of items) {
        if (!isRecord(item)) {
          throw invalidStripeFinanceResponse("data[]");
        }
        read(item);
      }
      if (page.has_more !== true) {
        return;
      }
      const last = items.at(-1);
      if (!isRecord(last)) {
        throw invalidStripeFinanceResponse("data[-1]");
      }
      startingAfter = requireString(last, "id");
    } while (startingAfter);
  }

  private async request(path: string): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await fetch(
        `${this.config.stripeApiBaseUrl.replace(/\/$/, "")}${path}`,
        {
          headers: {
            authorization: `Bearer ${this.config.stripeSecretKey}`
          }
        }
      );
    } catch {
      throw stripeUnavailable(path, "Stripe finance request failed.");
    }
    let data: Record<string, unknown>;
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      throw invalidStripeFinanceResponse("response");
    }
    if (!response.ok) {
      throw stripeUnavailable(
        path,
        optionalString(asRecord(data.error), "message") ??
          "Stripe finance data is unavailable."
      );
    }
    return data;
  }
}

function stripeUnavailable(path: string, message: string) {
  return appError({
    code: "payment_provider_unavailable",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 502,
    message,
    recoverable: true,
    retryable: true,
    evidence: { provider: "stripe", path },
    nextAction: "retry"
  });
}

function invalidStripeFinanceResponse(field: string) {
  return appError({
    code: "provider_finance_unavailable",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 502,
    message: "Stripe finance response is incomplete.",
    recoverable: true,
    retryable: true,
    evidence: { provider: "stripe", field },
    nextAction: "retry"
  });
}

function requireString(input: Record<string, unknown>, field: string) {
  const value = optionalString(input, field);
  if (!value) {
    throw invalidStripeFinanceResponse(field);
  }
  return value;
}

function requireNumber(input: Record<string, unknown>, field: string) {
  const value = optionalNumber(input, field);
  if (value === null) {
    throw invalidStripeFinanceResponse(field);
  }
  return value;
}

function optionalString(input: Record<string, unknown>, field: string) {
  const value = input[field];
  return typeof value === "string" ? value : null;
}

function optionalNumber(input: Record<string, unknown>, field: string) {
  const value = input[field];
  return typeof value === "number" ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function timestampDate(value: number | null) {
  return value === null ? null : new Date(value * 1000);
}
