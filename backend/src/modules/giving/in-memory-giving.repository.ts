import type {
  GivingStatement,
  GivingStatementListQuery,
  GivingSummary,
  GivingFund,
  GivingFundListQuery,
  GivingReconciliationQuery,
  GivingReconciliationResponse,
  GivingTransaction,
  GivingTransactionExportQuery,
  GivingTransactionListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery,
  PaymentProviderEventListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import { defaultChurchTimeZone } from "../settings/church_time_zone.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type { AuditLogWriter } from "../audit/audit.repository.js";
import { withDeferredAudit } from "../audit/deferred_audit_writer.js";
import type {
  GivingChargeInput,
  GivingDisputeStateInput,
  GivingPayoutInput,
  GivingRefundStateInput,
  GivingReviewInput
} from "./giving_finance_state.js";
import type { GivingRepository } from "./giving.repository.js";
import type {
  GivingTransactionCreateInput,
  GivingFundCreateInput,
  GivingFundCreateResult,
  GivingFundUpdateInput,
  GivingFundUpdateResult,
  GivingStatementCreateInput,
  GivingStatementTransactionQuery,
  GivingTransactionStatusUpdateInput,
  PaymentProviderEventInput,
  PaymentProviderEventUpdateInput
} from "./giving.repository.js";
import {
  canApplyGivingStatusUpdate,
  summarizeReconciliationTransactions,
  summarizeTransactions,
  sumReceivedCents,
  yearInTimeZone
} from "./giving_calculations.js";
import {
  filterGivingReconciliationTransactions,
  filterGivingTransactions,
  givingFundWithStats,
  isPaidGift,
  pageGivingTransactions,
  transactionMatchesStatement,
  type GiftYear
} from "./in_memory_giving_filters.js";
import { seedFunds, seedTransactions } from "./in_memory_giving_seed_data.js";
import { InMemoryGivingProviderEvents } from "./in_memory_giving_provider_events.js";
import { InMemoryGivingStatementStore } from "./in_memory_giving_statement_store.js";
import { InMemoryGivingTransactionStore } from "./in_memory_giving_transaction_store.js";
import {
  SerializedTransactionQueue,
  cloneMapRecords
} from "./in_memory_giving_tx_queue.js";

export class InMemoryGivingRepository implements GivingRepository {
  private funds = new Map<string, GivingFund>(
    seedFunds.map((fund) => [fund.id, fund])
  );
  private transactions = new Map<string, GivingTransaction>(
    seedTransactions.map((transaction) => [transaction.id, transaction])
  );
  private transactionStore = new InMemoryGivingTransactionStore(this.transactions);
  private statements = new InMemoryGivingStatementStore();
  private providerEvents = new InMemoryGivingProviderEvents();
  private transactionQueue = new SerializedTransactionQueue();

  constructor(
    private readonly audit: AuditLogWriter,
    /** The email a member proved to own; null when they proved none. */
    private readonly provedEmailOf: (userId: string) => string | null = () =>
      null,
    private readonly timeZone: () => Promise<string> = async () =>
      defaultChurchTimeZone
  ) {}

  async listFunds(query: GivingFundListQuery): Promise<GivingFund[]> {
    return [...this.funds.values()]
      .map((fund) => this.withFundStats(fund))
      .filter((fund) => {
        if (query.status && fund.status !== query.status) {
          return false;
        }
        return matchesSearch(
          [fund.code, fund.name, fund.description],
          query.query
        );
      })
      .sort(
        (a, b) =>
          b.sort - a.sort ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
      )
      .slice(0, query.limit);
  }

  async listActiveFunds(): Promise<GivingFund[]> {
    return this.listFunds({ status: "active", limit: 200 });
  }

  async getFundById(id: string): Promise<GivingFund | null> {
    const fund = this.funds.get(id);
    return fund ? this.withFundStats(fund) : null;
  }

  async createFund(input: GivingFundCreateInput): Promise<GivingFundCreateResult> {
    if ([...this.funds.values()].some((fund) => fund.code === input.code)) {
      return { status: "code_conflict" };
    }
    const now = new Date().toISOString();
    const fund: GivingFund = {
      id: randomUUID(),
      code: input.code,
      name: input.name,
      description: input.description,
      status: input.status,
      targetAmountCents: input.targetAmountCents,
      sort: input.sort,
      totalAmountCents: 0,
      transactionCount: 0,
      createdAt: now,
      updatedAt: now
    };
    this.funds.set(fund.id, fund);
    return { status: "created", fund };
  }

  async updateFund(
    id: string,
    input: GivingFundUpdateInput
  ): Promise<GivingFundUpdateResult> {
    const existing = this.funds.get(id);
    if (!existing) {
      return { status: "not_found" };
    }
    const updated: GivingFund = {
      ...existing,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.targetAmountCents !== undefined
        ? { targetAmountCents: input.targetAmountCents }
        : {}),
      ...(input.sort !== undefined
        ? { sort: input.sort }
        : {}),
      updatedAt: new Date().toISOString()
    };
    this.funds.set(id, updated);
    return {
      status: "updated",
      before: this.withFundStats(existing),
      fund: this.withFundStats(updated)
    };
  }

  async listTransactions(query: GivingTransactionListQuery) {
    return pageGivingTransactions(await this.filterTransactions(query), query);
  }

  async listAllTransactions(query: GivingTransactionExportQuery) {
    const gifts = await this.filterTransactions(query);
    return pageGivingTransactions(gifts, { limit: Infinity }).items;
  }

  async listTransactionsForUser(
    userId: string,
    query: MemberGivingTransactionListQuery
  ) {
    const gifts = (await this.filterTransactions(query)).filter((gift) =>
      this.givenByMember(gift, userId)
    );
    return pageGivingTransactions(gifts, query);
  }

  async getTransactionById(id: string): Promise<GivingTransaction | null> {
    return this.transactions.get(id) ?? null;
  }

  async summarize(query: GivingTransactionListQuery): Promise<GivingSummary> {
    return summarizeTransactions(await this.succeededGifts(query), query.year);
  }

  async summarizeForUser(
    userId: string,
    query: MemberGivingTransactionListQuery
  ): Promise<GivingSummary> {
    const gifts = (await this.succeededGifts(query)).filter((gift) =>
      this.givenByMember(gift, userId)
    );
    return summarizeTransactions(gifts, query.year);
  }

  async listStatements(query: GivingStatementListQuery) {
    return this.statements.list(query);
  }

  async listStatementsForUser(
    userId: string,
    query: MemberGivingStatementListQuery
  ) {
    return this.statements.list(query, userId);
  }

  async getStatementByYear(year: number): Promise<GivingStatement | null> {
    return this.statements.newest((statement) => statement.taxYear === year);
  }

  async getStatementById(id: string): Promise<GivingStatement | null> {
    return this.statements.getById(id);
  }

  async getStatementForUserByYear(
    userId: string,
    year: number
  ): Promise<GivingStatement | null> {
    return this.statements.newest(
      (statement) => statement.userId === userId && statement.taxYear === year
    );
  }

  async listConfirmedTransactionsForStatement(
    query: GivingStatementTransactionQuery
  ): Promise<GivingTransaction[]> {
    const yearOf = await this.giftYear();
    return [...this.transactions.values()]
      .filter((transaction) =>
        transactionMatchesStatement(
          transaction,
          query,
          (gift, userId) => this.givenByMember(gift, userId),
          yearOf
        )
      )
      .sort((a, b) => a.givenAt.localeCompare(b.givenAt));
  }

  async sumStatementGifts(query: GivingStatementTransactionQuery) {
    return sumReceivedCents(
      await this.listConfirmedTransactionsForStatement(query)
    );
  }

  // runInTransaction runs one transaction at a time, which holds the lock.
  async lockStatementClientRequest(clientRequestId: string) {
    return this.statements.findByClientRequest(clientRequestId);
  }

  async createStatement(
    input: GivingStatementCreateInput
  ): Promise<GivingStatement> {
    return this.statements.create(input);
  }

  async createTransaction(
    input: GivingTransactionCreateInput
  ): Promise<GivingTransaction> {
    return this.transactionStore.create(input);
  }

  async getTransactionByProviderCheckoutSessionId(
    provider: string,
    checkoutSessionId: string
  ): Promise<GivingTransaction | null> {
    return (
      [...this.transactions.values()].find(
        (transaction) =>
          transaction.provider === provider &&
          transaction.providerCheckoutSessionId === checkoutSessionId
      ) ?? null
    );
  }

  async getTransactionByProviderTransactionId(
    provider: string,
    providerTransactionId: string
  ): Promise<GivingTransaction | null> {
    return this.transactionStore.getByProviderTransactionId(
      provider,
      providerTransactionId
    );
  }

  async updateTransactionStatusById(
    provider: string,
    id: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null> {
    const transaction = this.transactions.get(id);
    if (!transaction || transaction.provider !== provider) {
      return null;
    }
    if (!canApplyGivingStatusUpdate(transaction.status, input.status)) {
      return transaction;
    }
    const updated: GivingTransaction = {
      ...transaction,
      status: input.status,
      providerCheckoutSessionId:
        input.providerCheckoutSessionId ??
        transaction.providerCheckoutSessionId,
      providerTransactionId:
        input.providerTransactionId ?? transaction.providerTransactionId,
      billingName: input.billingName ?? transaction.billingName,
      billingEmail: input.billingEmail ?? transaction.billingEmail,
      givenAt: input.givenAt?.toISOString() ?? transaction.givenAt
    };
    this.transactions.set(id, updated);
    return updated;
  }

  async updateTransactionStatusByProviderCheckoutSessionId(
    provider: string,
    checkoutSessionId: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null> {
    const transaction = await this.getTransactionByProviderCheckoutSessionId(
      provider,
      checkoutSessionId
    );
    if (!transaction) {
      return null;
    }
    return this.updateTransactionStatusById(provider, transaction.id, input);
  }

  async updateTransactionStatusByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null> {
    const transaction =
      [...this.transactions.values()].find(
        (item) =>
          item.provider === provider &&
          item.providerTransactionId === providerTransactionId
      ) ?? null;
    if (!transaction) {
      return null;
    }
    if (!canApplyGivingStatusUpdate(transaction.status, input.status)) {
      return transaction;
    }
    const updated: GivingTransaction = {
      ...transaction,
      status: input.status,
      billingName: input.billingName ?? transaction.billingName,
      billingEmail: input.billingEmail ?? transaction.billingEmail,
      givenAt: input.givenAt?.toISOString() ?? transaction.givenAt
    };
    this.transactions.set(updated.id, updated);
    return updated;
  }

  async summarizeReconciliation(
    query: GivingReconciliationQuery & { year: number }
  ): Promise<GivingReconciliationResponse> {
    const transactions = filterGivingReconciliationTransactions(
      this.transactions.values(),
      query,
      query.year,
      await this.giftYear()
    );
    return summarizeReconciliationTransactions(transactions, query);
  }

  async applyChargeByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingChargeInput
  ) {
    return this.transactionStore.applyCharge(provider, providerTransactionId, input);
  }

  async applyRefundStateByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingRefundStateInput
  ) {
    return this.transactionStore.applyRefunds(provider, providerTransactionId, input);
  }

  async applyDisputeStateByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingDisputeStateInput
  ) {
    return this.transactionStore.applyDispute(provider, providerTransactionId, input);
  }

  async reviewTransaction(id: string, input: GivingReviewInput) {
    return this.transactionStore.review(id, input);
  }

  async recordPayout(
    provider: string,
    providerChargeIds: string[],
    input: GivingPayoutInput
  ) {
    return this.transactionStore.recordPayout(provider, providerChargeIds, input);
  }

  async failPayout(provider: string, input: GivingPayoutInput) {
    return this.transactionStore.failPayout(provider, input);
  }

  async recordProviderEvent(input: PaymentProviderEventInput) {
    return this.providerEvents.record(input);
  }

  async markProviderEvent(
    provider: string,
    providerEventId: string,
    input: PaymentProviderEventUpdateInput
  ): Promise<void> {
    return this.providerEvents.mark(provider, providerEventId, input);
  }

  async listProviderEvents(query: PaymentProviderEventListQuery) {
    return this.providerEvents.list(query);
  }

  // Like the Postgres transaction: the audit rows fn records are written
  // once it succeeded, and a failed change or audit write undoes the change.
  runInTransaction<T>(
    fn: (repository: GivingRepository, audit: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    return this.transactionQueue.run(() =>
      withDeferredAudit(this.audit, (audit) => fn(this, audit), this.snapshot())
    );
  }

  /** Copies every record and returns what puts them back. */
  private snapshot(): () => void {
    const funds = cloneMapRecords(this.funds);
    const transactions = cloneMapRecords(this.transactions);
    const transactionStore = this.transactionStore.copy(transactions);
    const statements = this.statements.snapshot();
    const providerEvents = this.providerEvents.snapshot();
    return () => {
      this.funds = funds;
      this.transactions = transactions;
      this.transactionStore = transactionStore;
      statements();
      this.providerEvents.restore(providerEvents);
    };
  }

  /** The same rule as `givenByMember` in postgres_giving_queries.ts. */
  private givenByMember(gift: GivingTransaction, userId: string) {
    return (
      gift.userId === userId ||
      (gift.userId === null &&
        isPaidGift(gift) &&
        gift.donorEmail !== null &&
        gift.donorEmail === this.provedEmailOf(userId))
    );
  }

  private async giftYear(): Promise<GiftYear> {
    const timeZone = await this.timeZone();
    return (gift) => yearInTimeZone(gift.givenAt, timeZone);
  }

  private async filterTransactions(
    query: GivingTransactionExportQuery | MemberGivingTransactionListQuery
  ) {
    return filterGivingTransactions(
      this.transactions.values(),
      query,
      await this.giftYear()
    );
  }

  private async succeededGifts(
    query: GivingTransactionExportQuery | MemberGivingTransactionListQuery
  ) {
    const gifts = await this.filterTransactions(query);
    return gifts.filter((gift) => gift.status === "succeeded");
  }

  private withFundStats(fund: GivingFund): GivingFund {
    return givingFundWithStats(fund, this.transactions.values());
  }
}
