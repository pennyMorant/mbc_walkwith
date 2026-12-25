import type {
  GivingReconciliationQuery,
  GivingFundListQuery,
  GivingStatementListQuery,
  GivingTransactionExportQuery,
  PaymentProviderEventListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery
} from "@mbc/api-contracts";
import { and, eq, gte, inArray, lt, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import {
  annualStatements,
  givingFunds,
  paymentProviderEvents,
  givingTransactions
} from "../../shared/db/schema/giving.js";
import type { GivingStatementTransactionQuery } from "./giving.repository.js";

/** Only a gift that was paid can be reconciled. */
const paidGift = inArray(givingTransactions.status, ["succeeded", "refunded"]);

export function fundWhere(query: GivingFundListQuery) {
  const filters = [
    query.status ? eq(givingFunds.status, query.status) : undefined,
    query.query
      ? or(
          containsText(givingFunds.code, query.query),
          containsText(givingFunds.name, query.query),
          containsText(givingFunds.description, query.query)
        )
      : undefined
  ].filter((filter) => filter !== undefined);
  return filters.length > 0 ? and(...filters) : undefined;
}

export function transactionWhere(
  query: (
    | GivingTransactionExportQuery
    | Omit<MemberGivingTransactionListQuery, "cursor" | "limit">
  ) & { userId?: string }
) {
  const filters = [
    query.year
      ? gte(
          givingTransactions.givenAt,
          new Date(`${query.year}-01-01T00:00:00.000Z`)
        )
      : undefined,
    query.year
      ? lt(
          givingTransactions.givenAt,
          new Date(`${query.year + 1}-01-01T00:00:00.000Z`)
        )
      : undefined,
    query.userId ? eq(givingTransactions.userId, query.userId) : undefined,
    query.status ? eq(givingTransactions.status, query.status) : undefined,
    "reconciliationStatus" in query && query.reconciliationStatus
      ? and(
          eq(givingTransactions.reconciliationStatus, query.reconciliationStatus),
          paidGift
        )
      : undefined,
    query.category ? eq(givingTransactions.category, query.category) : undefined,
    "fundId" in query && query.fundId
      ? eq(givingTransactions.fundId, query.fundId)
      : undefined,
    "query" in query && query.query
      ? or(
          containsText(givingTransactions.donorName, query.query),
          containsText(givingTransactions.donorEmail, query.query),
          containsText(givingTransactions.category, query.query),
          containsText(givingTransactions.providerTransactionId, query.query)
        )
      : undefined
  ].filter((filter) => filter !== undefined);
  return filters.length > 0 ? and(...filters) : undefined;
}

export function reconciliationWhere(
  query: GivingReconciliationQuery & { year: number }
) {
  const filters = [
    gte(
      givingTransactions.givenAt,
      new Date(`${query.year}-01-01T00:00:00.000Z`)
    ),
    lt(
      givingTransactions.givenAt,
      new Date(`${query.year + 1}-01-01T00:00:00.000Z`)
    ),
    query.provider ? eq(givingTransactions.provider, query.provider) : undefined,
    query.status
      ? eq(givingTransactions.reconciliationStatus, query.status)
      : undefined,
    query.fundId ? eq(givingTransactions.fundId, query.fundId) : undefined,
    paidGift
  ].filter((filter) => filter !== undefined);
  return and(...filters);
}

/**
 * A statement's confirmed gifts in its year: by user id, else exact email,
 * else exact donor name, or every donor for "All donors".
 */
export function statementTransactionWhere(
  query: GivingStatementTransactionQuery
) {
  const identityFilter = query.userId
    ? eq(givingTransactions.userId, query.userId)
    : query.donorEmail
      ? eq(givingTransactions.donorEmail, query.donorEmail)
      : query.donorName === "All donors"
        ? undefined
        : eq(givingTransactions.donorName, query.donorName);
  return and(
    eq(givingTransactions.status, "succeeded"),
    gte(givingTransactions.givenAt, new Date(`${query.year}-01-01T00:00:00.000Z`)),
    lt(givingTransactions.givenAt, new Date(`${query.year + 1}-01-01T00:00:00.000Z`)),
    identityFilter
  );
}

export function statementWhere(
  query: (GivingStatementListQuery | MemberGivingStatementListQuery) & {
    userId?: string;
  }
) {
  const filters = [
    query.year ? eq(annualStatements.taxYear, query.year) : undefined,
    query.userId ? eq(annualStatements.userId, query.userId) : undefined,
    query.status ? eq(annualStatements.status, query.status) : undefined,
    "query" in query && query.query
      ? or(
          containsText(annualStatements.donorName, query.query),
          containsText(annualStatements.donorEmail, query.query),
          containsText(annualStatements.userId, query.query)
        )
      : undefined
  ].filter((filter) => filter !== undefined);
  return filters.length > 0 ? and(...filters) : undefined;
}

export function providerEventWhere(query: PaymentProviderEventListQuery) {
  const filters = [
    query.provider ? eq(paymentProviderEvents.provider, query.provider) : undefined,
    query.status ? eq(paymentProviderEvents.status, query.status) : undefined,
    query.query
      ? or(
          containsText(paymentProviderEvents.providerEventId, query.query),
          containsText(paymentProviderEvents.eventType, query.query),
          containsText(paymentProviderEvents.errorMessage, query.query)
        )
      : undefined
  ].filter((filter) => filter !== undefined);
  return filters.length > 0 ? and(...filters) : undefined;
}
