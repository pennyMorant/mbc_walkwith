import type {
  GivingStatement,
  GivingStatementListQuery,
  GivingSummary,
  GivingFund,
  GivingFundListQuery,
  GivingFundUpdateRequest,
  GivingFundUpsertRequest,
  GivingReconciliationQuery,
  GivingReconciliationResponse,
  GivingTransaction,
  GivingDisputeStatus,
  GivingReconciliationStatus,
  GivingTransactionStatus,
  GivingTransactionExportQuery,
  GivingTransactionListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery,
  PaymentProviderEvent,
  PaymentProviderEventListQuery
} from "@mbc/api-contracts";

import type { ClientRequest } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogWriter } from "../audit/audit.repository.js";

export interface GivingRepository {
  listFunds(query: GivingFundListQuery): Promise<GivingFund[]>;
  listActiveFunds(): Promise<GivingFund[]>;
  getFundById(id: string): Promise<GivingFund | null>;
  createFund(input: GivingFundCreateInput): Promise<GivingFundCreateResult>;
  updateFund(
    id: string,
    input: GivingFundUpdateInput
  ): Promise<GivingFundUpdateResult>;
  listTransactions(
    query: GivingTransactionListQuery
  ): Promise<ListPage<GivingTransaction>>;
  /** Every gift that matches, for the export. */
  listAllTransactions(
    query: GivingTransactionExportQuery
  ): Promise<GivingTransaction[]>;
  listTransactionsForUser(
    userId: string,
    query: MemberGivingTransactionListQuery
  ): Promise<ListPage<GivingTransaction>>;
  getTransactionById(id: string): Promise<GivingTransaction | null>;
  summarize(query: GivingTransactionListQuery): Promise<GivingSummary>;
  summarizeForUser(
    userId: string,
    query: MemberGivingTransactionListQuery
  ): Promise<GivingSummary>;
  listStatements(
    query: GivingStatementListQuery
  ): Promise<ListPage<GivingStatement>>;
  listStatementsForUser(
    userId: string,
    query: MemberGivingStatementListQuery
  ): Promise<ListPage<GivingStatement>>;
  getStatementByYear(year: number): Promise<GivingStatement | null>;
  getStatementById(id: string): Promise<GivingStatement | null>;
  getStatementForUserByYear(
    userId: string,
    year: number
  ): Promise<GivingStatement | null>;
  listConfirmedTransactionsForStatement(
    query: GivingStatementTransactionQuery
  ): Promise<GivingTransaction[]>;
  /**
   * Locks the client request id until the transaction ends (call it inside
   * runInTransaction, before anything a retry must not repeat), then
   * returns the statement a request with that id generated, as it is now,
   * with that request's hash; null when none did.
   */
  lockStatementClientRequest(
    clientRequestId: string
  ): Promise<ClientRequestStatement | null>;
  createStatement(input: GivingStatementCreateInput): Promise<GivingStatement>;
  createTransaction(input: GivingTransactionCreateInput): Promise<GivingTransaction>;
  updateTransactionStatusById(
    provider: string,
    id: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null>;
  getTransactionByProviderCheckoutSessionId(
    provider: string,
    checkoutSessionId: string
  ): Promise<GivingTransaction | null>;
  getTransactionByProviderTransactionId(
    provider: string,
    providerTransactionId: string
  ): Promise<GivingTransaction | null>;
  summarizeReconciliation(
    query: GivingReconciliationQuery
  ): Promise<GivingReconciliationResponse>;
  updateTransactionStatusByProviderCheckoutSessionId(
    provider: string,
    checkoutSessionId: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null>;
  updateTransactionStatusByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingTransactionStatusUpdateInput
  ): Promise<GivingTransaction | null>;
  /**
   * Sets a paid gift's refunded amount, up or down, and with it whether the
   * gift is refunded; a changed amount needs review. A state read before the
   * one stored changes nothing, nor does one for a gift that is not paid.
   * Returns the gift as it is afterwards.
   */
  applyRefundStateByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingRefundStateInput
  ): Promise<GivingTransaction | null>;
  updateTransactionFinanceByProviderTransactionId(
    provider: string,
    providerTransactionId: string,
    input: GivingTransactionFinanceUpdateInput
  ): Promise<GivingTransaction | null>;
  updateTransactionsFinanceByProviderChargeIds(
    provider: string,
    providerChargeIds: string[],
    input: GivingTransactionFinanceUpdateInput
  ): Promise<GivingTransaction[]>;
  updateTransactionsFinanceByPayoutId(
    provider: string,
    payoutId: string,
    input: GivingTransactionFinanceUpdateInput
  ): Promise<GivingTransaction[]>;
  recordProviderEvent(input: PaymentProviderEventInput): Promise<{
    duplicate: boolean;
    status?: PaymentProviderEvent["status"];
  }>;
  markProviderEvent(
    provider: string,
    providerEventId: string,
    input: PaymentProviderEventUpdateInput
  ): Promise<void>;
  listProviderEvents(
    query: PaymentProviderEventListQuery
  ): Promise<ListPage<PaymentProviderEvent>>;
  /**
   * Runs fn in one transaction. audit writes rows in that transaction, so a
   * change and its audit rows commit together; when fn or an audit write
   * fails, the change and its rows roll back.
   */
  runInTransaction<T>(
    fn: (repository: GivingRepository, audit: AuditLogWriter) => Promise<T>
  ): Promise<T>;
}

export type GivingTransactionCreateInput = {
  userId: string | null;
  donorName: string;
  donorEmail: string | null;
  provider: string;
  providerTransactionId?: string | null;
  providerCheckoutSessionId?: string | null;
  amountCents: number;
  currency: string;
  category: string;
  fundId?: string | null;
  status: GivingTransactionStatus;
  givenAt: Date;
  metadata?: Record<string, unknown>;
};

export type GivingFundCreateInput = GivingFundUpsertRequest;

export type GivingFundUpdateInput = GivingFundUpdateRequest;

export type GivingStatementTransactionQuery = {
  year: number;
  userId: string | null;
  donorName: string;
  donorEmail: string | null;
};

export type GivingStatementCreateInput = GivingStatementTransactionQuery & {
  totalAmountCents: number;
  currency: string;
  status: "ready";
  pdfObjectKey: string | null;
  generatedAt: Date;
  /** The admin submission that generates it. */
  clientRequest: ClientRequest;
};

export type ClientRequestStatement = {
  statement: GivingStatement;
  requestHash: string;
};

export type GivingFundCreateResult =
  | { status: "created"; fund: GivingFund }
  | { status: "code_conflict" };

export type GivingFundUpdateResult =
  | { status: "updated"; before: GivingFund; fund: GivingFund }
  | { status: "not_found" };

/**
 * A provider-driven status change. It has no donor fields: the donor of
 * record is set when the transaction is created and never changes; the
 * payer the provider reports goes to billingName/billingEmail.
 */
export type GivingTransactionStatusUpdateInput = {
  status: GivingTransactionStatus;
  providerCheckoutSessionId?: string | null;
  providerTransactionId?: string | null;
  givenAt?: Date;
  billingName?: string;
  billingEmail?: string;
  metadata?: Record<string, unknown>;
  feeCents?: number;
  netAmountCents?: number;
  reconciliationStatus?: GivingReconciliationStatus;
  payoutId?: string | null;
  availableOn?: Date | null;
  disputeId?: string | null;
  disputeStatus?: GivingDisputeStatus;
  disputedAmountCents?: number;
};

export type GivingTransactionFinanceUpdateInput = {
  providerChargeId?: string;
  feeCents?: number;
  netAmountCents?: number;
  reconciliationStatus?: GivingReconciliationStatus;
  payoutId?: string | null;
  availableOn?: Date | null;
  disputeId?: string | null;
  disputeStatus?: GivingDisputeStatus;
  disputedAmountCents?: number;
  metadata?: Record<string, unknown>;
};

/** What the provider had refunded of a gift when it was asked. */
export type GivingRefundStateInput = {
  refundedAmountCents: number;
  readAt: Date;
  metadata: Record<string, unknown>;
};

export type PaymentProviderEventInput = {
  provider: string;
  providerEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
};

export type PaymentProviderEventUpdateInput = {
  status: "processed" | "ignored" | "failed";
  errorMessage?: string | null;
};
