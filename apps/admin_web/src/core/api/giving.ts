import {
  givingExportResponseSchema,
  givingFundListResponseSchema,
  givingFundSchema,
  givingFundUpdateRequestSchema,
  givingFundUpsertRequestSchema,
  givingReconciliationResponseSchema,
  givingStatementGenerateRequestSchema,
  givingStatementListResponseSchema,
  givingStatementViewSchema,
  givingTransactionListResponseSchema,
  givingTransactionReviewRequestSchema,
  givingTransactionSchema,
  paymentProviderEventListResponseSchema,
  type GivingExportResponse,
  type GivingFund,
  type GivingFundListQuery,
  type GivingFundUpdateRequest,
  type GivingFundUpsertRequest,
  type GivingReconciliationQuery,
  type GivingReconciliationResponse,
  type GivingStatementView,
  type GivingStatementListQuery,
  type GivingStatementListResponse,
  type GivingStatementGenerateRequest,
  type GivingTransaction,
  type GivingTransactionExportQuery,
  type GivingTransactionListQuery,
  type GivingTransactionListResponse,
  type GivingTransactionReviewRequest,
  type PaymentProviderEventListQuery,
  type PaymentProviderEventListResponse
} from "@mbc/api-contracts";

import { apiClient } from "./client";
import type { QueryWithSelectAll } from "./filter_types";
import { pathSegment } from "./path_segments";

export type GivingTransactionFilters = QueryWithSelectAll<
  GivingTransactionListQuery,
  "status" | "reconciliationStatus"
>;

export type GivingTransactionExportFilters = QueryWithSelectAll<
  GivingTransactionExportQuery,
  "status" | "reconciliationStatus"
>;

export type GivingFundFilters = QueryWithSelectAll<
  GivingFundListQuery,
  "status"
>;

export type GivingStatementFilters = QueryWithSelectAll<
  GivingStatementListQuery,
  "status"
>;

export type PaymentProviderEventFilters = QueryWithSelectAll<
  PaymentProviderEventListQuery,
  "status"
>;

export type GivingReconciliationFilters = QueryWithSelectAll<
  GivingReconciliationQuery,
  "status"
>;

export async function listGivingTransactions(
  filters: GivingTransactionFilters = {}
): Promise<GivingTransactionListResponse> {
  const params = transactionParams(filters);
  params.set("limit", String(filters.limit ?? 50));
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/giving/transactions?${params.toString()}`,
    givingTransactionListResponseSchema
  );
}

export function getGivingTransaction(id: string): Promise<GivingTransaction> {
  return apiClient.getData(
    `/admin/giving/transactions/${pathSegment(id)}`,
    givingTransactionSchema
  );
}

export function reviewGivingTransaction(
  id: string,
  input: GivingTransactionReviewRequest
): Promise<GivingTransaction> {
  return apiClient.postData(
    `/admin/giving/transactions/${pathSegment(id)}/review`,
    givingTransactionReviewRequestSchema.parse(input),
    givingTransactionSchema
  );
}

export async function listGivingFunds(
  filters: GivingFundFilters = {}
): Promise<GivingFund[]> {
  const params = new URLSearchParams();
  appendParam(params, "status", filters.status);
  appendParam(params, "query", filters.query);
  params.set("limit", String(filters.limit ?? 50));
  return (
    await apiClient.getData(
      `/admin/giving/funds?${params.toString()}`,
      givingFundListResponseSchema
    )
  ).items;
}

export async function createGivingFund(
  input: GivingFundUpsertRequest
): Promise<GivingFund> {
  const payload = givingFundUpsertRequestSchema.parse(input);
  return apiClient.postData("/admin/giving/funds", payload, givingFundSchema);
}

export async function updateGivingFund(
  fundId: string,
  input: GivingFundUpdateRequest
): Promise<GivingFund> {
  const payload = givingFundUpdateRequestSchema.parse(input);
  return apiClient.patchData(
    `/admin/giving/funds/${pathSegment(fundId)}`,
    payload,
    givingFundSchema
  );
}

export async function listGivingStatements(
  filters: GivingStatementFilters = {}
): Promise<GivingStatementListResponse> {
  const params = new URLSearchParams();
  if (filters.year) {
    params.set("year", String(filters.year));
  }
  appendParam(params, "status", filters.status);
  appendParam(params, "query", filters.query);
  params.set("limit", String(filters.limit ?? 50));
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/giving/statements?${params.toString()}`,
    givingStatementListResponseSchema
  );
}

export async function listPaymentProviderEvents(
  filters: PaymentProviderEventFilters = {}
): Promise<PaymentProviderEventListResponse> {
  const params = new URLSearchParams();
  appendParam(params, "provider", filters.provider);
  appendParam(params, "status", filters.status);
  appendParam(params, "query", filters.query);
  params.set("limit", String(filters.limit ?? 50));
  appendParam(params, "cursor", filters.cursor);
  return apiClient.getData(
    `/admin/giving/provider-events?${params.toString()}`,
    paymentProviderEventListResponseSchema
  );
}

export async function getGivingReconciliation(
  filters: GivingReconciliationFilters = {}
): Promise<GivingReconciliationResponse> {
  const params = new URLSearchParams();
  if (filters.year) {
    params.set("year", String(filters.year));
  }
  appendParam(params, "provider", filters.provider);
  appendParam(params, "status", filters.status);
  appendParam(params, "fundId", filters.fundId);
  return apiClient.getData(
    `/admin/giving/reconciliation?${params.toString()}`,
    givingReconciliationResponseSchema
  );
}

export async function generateGivingStatement(
  year: number,
  input: GivingStatementGenerateRequest
): Promise<GivingStatementView> {
  const payload = givingStatementGenerateRequestSchema.parse(input);
  return apiClient.postData(
    `/admin/giving/statements/${pathSegment(year)}/generate`,
    payload,
    givingStatementViewSchema
  );
}

export async function downloadGivingStatement(
  statementId: string
): Promise<GivingExportResponse> {
  return apiClient.getData(
    `/admin/giving/statements/${pathSegment(statementId)}/download`,
    givingExportResponseSchema
  );
}

/** The CSV of every gift that matches, whatever the list has loaded. */
export async function exportGivingTransactions(
  filters: GivingTransactionExportFilters = {}
): Promise<GivingExportResponse> {
  return apiClient.getData(
    `/admin/giving/export?${transactionParams(filters).toString()}`,
    givingExportResponseSchema
  );
}

function transactionParams(filters: GivingTransactionExportFilters) {
  const params = new URLSearchParams();
  if (filters.year) {
    params.set("year", String(filters.year));
  }
  appendParam(params, "status", filters.status);
  appendParam(params, "reconciliationStatus", filters.reconciliationStatus);
  appendParam(params, "category", filters.category);
  appendParam(params, "fundId", filters.fundId);
  appendParam(params, "query", filters.query);
  return params;
}

function appendParam(
  params: URLSearchParams,
  key: string,
  value: string | null | undefined
) {
  const clean = value?.trim();
  if (clean) {
    params.set(key, clean);
  }
}
