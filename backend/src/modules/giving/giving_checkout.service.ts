import type {
  GivingCheckoutSessionRequest,
  GivingReceiptResponse,
  GivingTransaction,
  PublicGiving
} from "@mbc/api-contracts";

import { appError } from "../../shared/http/app-error.js";
import type { FeatureSwitches } from "../settings/feature_switches.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import { receivedAmountCents } from "./giving_calculations.js";
import type { GivingRepository } from "./giving.repository.js";
import { givingFundNotFound, givingReceiptNotFound } from "./giving_errors.js";
import type { StripeGivingProvider } from "./stripe-giving.provider.js";

const defaultCategory = "offering";

/**
 * Gifts made on the public site: what it offers, the Stripe checkout and the
 * donation receipt. The giving switch (`features.givingEnabled`) closes new
 * checkouts; one already started is still recorded and gets its receipt.
 */
export class GivingCheckoutService {
  private readonly givePage: string;

  /**
   * `publicWebOrigin` may list several origins, separated by commas; donors
   * come back to the first.
   */
  constructor(
    private readonly repository: GivingRepository,
    private readonly featureSwitches: FeatureSwitches,
    private readonly settings: Pick<SettingsRepository, "getByKey">,
    publicWebOrigin: string,
    private readonly stripeProvider?: StripeGivingProvider
  ) {
    const [origin = ""] = publicWebOrigin.split(",");
    this.givePage = `${origin.trim().replace(/\/+$/, "")}/give`;
  }

  async isOpen() {
    return (
      this.stripeProvider !== undefined &&
      (await this.featureSwitches.isEnabled("giving"))
    );
  }

  async getPublicGiving(): Promise<PublicGiving> {
    if (!(await this.isOpen())) {
      return { open: false, funds: [] };
    }
    // The general offering, the usual gift, is the form's first choice.
    const funds = (await this.repository.listActiveFunds()).sort(
      (a, b) =>
        Number(b.code === defaultCategory) - Number(a.code === defaultCategory)
    );
    return {
      open: true,
      funds: funds.map(({ id, name, description }) => ({
        id,
        name,
        description
      }))
    };
  }

  async createCheckoutSession(
    input: GivingCheckoutSessionRequest
  ) {
    await this.featureSwitches.assertEnabled("giving");
    if (!this.stripeProvider) {
      throw appError({
        code: "checkout_session_failed",
        category: "configuration_missing",
        sourceLayer: "capability",
        statusCode: 503,
        message: "Stripe giving is not configured.",
        recoverable: true,
        retryable: true,
        nextAction: "configure_payment_provider"
      });
    }
    const fund = input.fundId
      ? await this.requireActiveFund(input.fundId)
      : null;
    const category = fund?.code ?? defaultCategory;
    const transaction = await this.repository.createTransaction({
      userId: null,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      donorAddress: input.donorAddress,
      provider: "stripe",
      amountCents: input.amountCents,
      currency: input.currency.toUpperCase(),
      category,
      fundId: fund?.id ?? null,
      status: "pending",
      givenAt: new Date(),
      metadata: {
        source: "public_site",
        ...(fund
          ? {
              givingFundId: fund.id,
              givingFundCode: fund.code,
              givingFundName: fund.name
            }
          : {})
      }
    });
    let session: Awaited<
      ReturnType<StripeGivingProvider["createCheckoutSession"]>
    >;
    try {
      session = await this.stripeProvider.createCheckoutSession({
        amountCents: input.amountCents,
        currency: input.currency,
        category,
        donorEmail: input.donorEmail,
        transactionId: transaction.id,
        // Stripe puts the session's id in place of the braces.
        successUrl: `${this.givePage}?session={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${this.givePage}?canceled=1`
      });
    } catch (error) {
      const failed = await this.repository.updateTransactionStatusById(
        "stripe",
        transaction.id,
        {
          status: "failed",
          metadata: {
            source: "checkout_session_creation_failed",
            failureCode: checkoutFailureCode(error)
          }
        }
      );
      if (!failed) {
        throw appError({
          code: "checkout_session_failed",
          category: "internal_error",
          sourceLayer: "repository",
          statusCode: 500,
          message: "Failed to close the pending giving transaction.",
          recoverable: true,
          retryable: true,
          evidence: {
            transactionId: transaction.id,
            providerFailureCode: checkoutFailureCode(error)
          },
          nextAction: "inspect_pending_transaction"
        });
      }
      throw error;
    }
    const updated = await this.repository.updateTransactionStatusById(
      "stripe",
      transaction.id,
      {
        status: "pending",
        providerCheckoutSessionId: session.id
      }
    );
    if (!updated) {
      throw appError({
        code: "checkout_session_failed",
        category: "internal_error",
        sourceLayer: "repository",
        statusCode: 500,
        message: "Failed to attach Stripe checkout session to transaction.",
        recoverable: true,
        retryable: true,
        evidence: { transactionId: transaction.id }
      });
    }
    return {
      provider: "stripe" as const,
      checkoutSessionId: session.id,
      checkoutUrl: session.url,
      transactionId: updated.id
    };
  }

  async getReceipt(checkoutSessionId: string): Promise<GivingReceiptResponse> {
    const gift =
      await this.repository.getTransactionByProviderCheckoutSessionId(
        "stripe",
        checkoutSessionId
      );
    if (!gift) {
      throw givingReceiptNotFound();
    }
    const status = receiptStatus(gift);
    if (status !== "paid") {
      return { status, receipt: null };
    }
    const [fund, taxId] = await Promise.all([
      gift.fundId ? this.repository.getFundById(gift.fundId) : null,
      this.settings.getByKey("church.taxId")
    ]);
    return {
      status,
      receipt: {
        number: receiptNumber(gift),
        donorName: gift.donorName,
        donorEmail: gift.donorEmail,
        donorAddress: gift.donorAddress,
        amountCents: receivedAmountCents(gift),
        currency: gift.currency,
        fundName: fund?.name ?? null,
        givenAt: gift.givenAt,
        churchTaxId: typeof taxId?.value === "string" ? taxId.value : ""
      }
    };
  }

  private async requireActiveFund(fundId: string) {
    const fund = await this.repository.getFundById(fundId);
    if (!fund) {
      throw givingFundNotFound(fundId);
    }
    if (fund.status !== "active") {
      throw appError({
        code: "giving_fund_inactive",
        category: "state_conflict",
        sourceLayer: "feature",
        statusCode: 409,
        message: "Giving fund is not active.",
        recoverable: true,
        retryable: false,
        evidence: { fundId, status: fund.status },
        nextAction: "select_active_fund"
      });
    }
    return fund;
  }
}

const receiptStatuses = {
  pending: "processing",
  succeeded: "paid",
  failed: "failed",
  refunded: "refunded"
} as const;

/** A paid gift of which nothing is left, lost in a dispute, is no gift. */
function receiptStatus(gift: GivingTransaction) {
  return gift.status === "succeeded" && receivedAmountCents(gift) === 0
    ? "refunded"
    : receiptStatuses[gift.status];
}

/** The start of the gift's id: short enough to read out, and never changes. */
function receiptNumber(gift: GivingTransaction) {
  return gift.id.slice(0, 13).toUpperCase();
}

function checkoutFailureCode(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "unknown";
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : "unknown";
}
