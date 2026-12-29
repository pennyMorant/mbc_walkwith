import type {
  GivingFundListQuery,
  GivingFundUpdateRequest,
  GivingFundUpsertRequest,
  GivingStatement,
  GivingStatementGenerateRequest,
  GivingStatementListQuery,
  GivingReconciliationQuery,
  GivingTransactionExportQuery,
  GivingTransactionListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery,
  PaymentProviderEventListQuery
} from "@mbc/api-contracts";

import { csvCell } from "../../shared/csv.js";
import { appError } from "../../shared/http/app-error.js";
import { readChurchTimeZone } from "../settings/church_time_zone.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import { yearInTimeZone } from "./giving_calculations.js";
import type { GivingRepository } from "./giving.repository.js";
import type { StripeGivingProvider } from "./stripe-giving.provider.js";
import { AnnualStatementService } from "./annual_statement.service.js";
import {
  givingFundCreateAudit,
  givingFundUpdateAudit,
  givingTransactionReviewAudit
} from "./giving_audit.js";
import {
  givingFundNotFound,
  givingReviewOutdated,
  givingTransactionNotFound
} from "./giving_errors.js";
import { applyStripeWebhookEvent } from "./stripe_giving_webhook_handler.js";

/**
 * Funds, gifts, statements and Stripe's events. The giving switch does not
 * reach them: it closes only new checkouts (`GivingCheckoutService`).
 */
export class GivingService {
  private readonly annualStatementService: AnnualStatementService;

  constructor(
    private readonly repository: GivingRepository,
    private readonly stripeProvider?: StripeGivingProvider,
    /** Names the church on statements and gives its time zone. */
    private readonly settings: Pick<SettingsRepository, "getByKey"> = {
      getByKey: async () => null
    }
  ) {
    this.annualStatementService = new AnnualStatementService(
      repository,
      async () => ({
        name: await this.settingText("church.name"),
        address: await this.settingText("church.address"),
        taxId: await this.settingText("church.taxId"),
        timeZone: await readChurchTimeZone(settings)
      })
    );
  }

  private async settingText(key: string) {
    const value = (await this.settings.getByKey(key))?.value;
    return typeof value === "string" ? value.trim() : "";
  }

  listFunds(query: GivingFundListQuery) {
    return this.repository.listFunds(query);
  }

  /** Creates the fund and its audit row in one transaction. */
  createFund(actorUserId: string | null, input: GivingFundUpsertRequest) {
    return this.repository.runInTransaction(async (repository, audit) => {
      const result = await repository.createFund(input);
      if (result.status === "code_conflict") {
        throw givingFundCodeConflict(input.code);
      }
      await audit.record(givingFundCreateAudit(actorUserId, result.fund));
      return result.fund;
    });
  }

  /** Updates the fund and writes its audit row in one transaction. */
  updateFund(
    actorUserId: string | null,
    id: string,
    input: GivingFundUpdateRequest
  ) {
    return this.repository.runInTransaction(async (repository, audit) => {
      const result = await repository.updateFund(id, input);
      if (result.status === "not_found") {
        throw givingFundNotFound(id);
      }
      await audit.record(givingFundUpdateAudit(actorUserId, result));
      return result.fund;
    });
  }

  /**
   * Marks what needs review of a gift as reviewed, with its audit row in one
   * transaction. Repeated, it changes and records nothing more.
   */
  reviewTransaction(
    admin: { id: string; name: string },
    id: string,
    reviewKey: string
  ) {
    return this.repository.runInTransaction(async (repository, audit) => {
      const result = await repository.reviewTransaction(id, {
        reviewKey,
        reviewedAt: new Date(),
        reviewedByName: admin.name
      });
      if (result.status === "not_found") {
        throw givingTransactionNotFound(id);
      }
      if (result.status === "changed") {
        throw givingReviewOutdated(id);
      }
      if (result.status === "reviewed") {
        await audit.record(
          givingTransactionReviewAudit(admin.id, result.transaction)
        );
      }
      return result.transaction;
    });
  }

  async listTransactions(query: GivingTransactionListQuery) {
    const [page, summary] = await Promise.all([
      this.repository.listTransactions(query),
      this.repository.summarize(query)
    ]);
    return { ...page, summary };
  }

  summarizeTransactions(query: GivingTransactionListQuery) {
    return this.repository.summarize(query);
  }

  async listMemberTransactions(
    userId: string,
    query: MemberGivingTransactionListQuery
  ) {
    const [page, summary] = await Promise.all([
      this.repository.listTransactionsForUser(userId, query),
      this.repository.summarizeForUser(userId, query)
    ]);
    return { ...page, summary };
  }

  getTransactionById(id: string) {
    return this.repository.getTransactionById(id);
  }

  listStatements(query: GivingStatementListQuery) {
    return this.repository.listStatements(query);
  }

  listMemberStatements(userId: string, query: MemberGivingStatementListQuery) {
    return this.repository.listStatementsForUser(userId, query);
  }

  viewStatement(statement: GivingStatement) {
    return this.annualStatementService.view(statement);
  }

  getStatementByYear(year: number) {
    return this.repository.getStatementByYear(year);
  }

  getStatementById(id: string) {
    return this.repository.getStatementById(id);
  }

  getMemberStatementByYear(userId: string, year: number) {
    return this.repository.getStatementForUserByYear(userId, year);
  }

  async exportStatementById(statementId: string) {
    return this.annualStatementService.exportById(statementId);
  }

  async exportMemberStatementCsv(userId: string, year: number) {
    return this.annualStatementService.exportForMember(userId, year);
  }

  generateStatement(
    actorUserId: string | null,
    year: number,
    input: GivingStatementGenerateRequest
  ) {
    return this.annualStatementService.generate(actorUserId, year, input);
  }

  listProviderEvents(query: PaymentProviderEventListQuery) {
    return this.repository.listProviderEvents(query);
  }

  async summarizeReconciliation(query: GivingReconciliationQuery) {
    const year =
      query.year ??
      yearInTimeZone(new Date(), await readChurchTimeZone(this.settings));
    return this.repository.summarizeReconciliation({ ...query, year });
  }

  async handleStripeWebhook(payload: Buffer, signature: string | undefined) {
    if (!this.stripeProvider) {
      throw appError({
        code: "provider_event_unhandled",
        category: "configuration_missing",
        sourceLayer: "capability",
        statusCode: 503,
        message: "Stripe giving is not configured.",
        recoverable: true,
        retryable: true,
        nextAction: "configure_payment_provider"
      });
    }
    const event = this.stripeProvider.parseWebhookEvent(payload, signature);
    const recorded = await this.repository.recordProviderEvent({
      provider: "stripe",
      providerEventId: event.id,
      eventType: event.type,
      payload: event.raw
    });
    if (
      recorded.duplicate &&
      (recorded.status === "processed" || recorded.status === "ignored")
    ) {
      return { handled: true, duplicate: true };
    }
    try {
      const resolvedEvent = await this.stripeProvider.resolveWebhookEvent(event);
      return await this.repository.runInTransaction(async (txRepository) => {
        const locked = await txRepository.recordProviderEvent({
          provider: "stripe",
          providerEventId: event.id,
          eventType: event.type,
          payload: event.raw
        });
        if (
          locked.duplicate &&
          (locked.status === "processed" || locked.status === "ignored")
        ) {
          return { handled: true, duplicate: true };
        }
        const result = await applyStripeWebhookEvent(
          txRepository,
          resolvedEvent
        );
        await txRepository.markProviderEvent("stripe", event.id, {
          status: result.handled ? "processed" : "ignored"
        });
        return result;
      });
    } catch (error) {
      await this.repository
        .markProviderEvent("stripe", event.id, {
          status: "failed",
          errorMessage: error instanceof Error ? error.message : String(error)
        })
        .catch(() => undefined);
      throw error;
    }
  }

  /** A CSV of every gift that matches. */
  async exportTransactionsCsv(query: GivingTransactionExportQuery) {
    const transactions = await this.repository.listAllTransactions(query);
    return [
      [
        "id",
        "donorName",
        "donorEmail",
        "donorAddress",
        "amountCents",
        "feeCents",
        "netAmountCents",
        "refundedAmountCents",
        "currency",
        "category",
        "fundId",
        "status",
        "reconciliationStatus",
        "payoutId",
        "availableOn",
        "disputeId",
        "disputeStatus",
        "disputedAmountCents",
        "givenAt",
        "provider",
        "providerTransactionId"
      ].join(","),
      ...transactions.map((transaction) =>
        [
          transaction.id,
          transaction.donorName,
          transaction.donorEmail ?? "",
          transaction.donorAddress,
          transaction.amountCents,
          transaction.feeCents,
          transaction.netAmountCents,
          transaction.refundedAmountCents,
          transaction.currency,
          transaction.category,
          transaction.fundId ?? "",
          transaction.status,
          transaction.reconciliationStatus,
          transaction.payoutId ?? "",
          transaction.availableOn ?? "",
          transaction.disputeId ?? "",
          transaction.disputeStatus,
          transaction.disputedAmountCents,
          transaction.givenAt,
          transaction.provider,
          transaction.providerTransactionId ?? ""
        ]
          .map(csvCell)
          .join(",")
      )
    ].join("\n");
  }
}

function givingFundCodeConflict(code: string) {
  return appError({
    code: "giving_fund_code_conflict",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Giving fund code already exists.",
    recoverable: true,
    retryable: false,
    evidence: { code },
    nextAction: "choose_another_code"
  });
}
