import type {
  GivingReconciliationQuery,
  GivingFundListQuery,
  GivingStatementListQuery,
  GivingTransactionExportQuery,
  PaymentProviderEventListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery
} from "@mbc/api-contracts";
import { and, eq, gt, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import {
  annualStatements,
  givingFunds,
  paymentProviderEvents,
  givingTransactions
} from "../../shared/db/schema/giving.js";
import { users } from "../../shared/db/schema/members.js";
import { appSettings } from "../../shared/db/schema/settings.js";
import { defaultChurchTimeZone } from "../settings/church_time_zone.js";
import type { GivingStatementTransactionQuery } from "./giving.repository.js";

/** Only a gift that was paid can be reconciled. */
const paidGift = inArray(givingTransactions.status, ["succeeded", "refunded"]);

/** `receivedAmountCents` (giving_calculations.ts) of a succeeded gift. */
export const receivedAmount = sql<number>`greatest(0,
  ${givingTransactions.amountCents} - ${givingTransactions.refundedAmountCents}
  - case when ${givingTransactions.disputeStatus} = 'lost'
      then ${givingTransactions.disputedAmountCents} else 0 end)`;

export const receivedGift = and(
  eq(givingTransactions.status, "succeeded"),
  gt(receivedAmount, 0)
);

/** Given in the year by the church's clock, as receipts date gifts. */
function givenInYear(year: number) {
  const start = (of: number) => sql`make_timestamptz(${of}::int, 1, 1, 0, 0, 0,
    coalesce((select ${appSettings.value} #>> '{}' from ${appSettings}
      where ${appSettings.key} = 'church.timezone'), ${defaultChurchTimeZone}))`;
  return and(
    gte(givingTransactions.givenAt, start(year)),
    lt(givingTransactions.givenAt, start(year + 1))
  );
}

/**
 * Recorded under the member's id, or paid on the public site under an email
 * the member proved to own. Anyone can type an email there or sign up with
 * it, so an unproved one shows nothing, and an unpaid gift is not theirs yet.
 */
export function givenByMember(userId: string) {
  return or(
    eq(givingTransactions.userId, userId),
    and(
      isNull(givingTransactions.userId),
      paidGift,
      sql`${givingTransactions.donorEmail} = (
        select ${users.email} from ${users}
        where ${users.id}::text = ${userId}
          and ${users.verifiedEmail} = ${users.email}
      )`
    )
  );
}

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
    query.year ? givenInYear(query.year) : undefined,
    query.userId ? givenByMember(query.userId) : undefined,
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
          // A receipt's number is the start of the gift's id.
          containsText(sql`${givingTransactions.id}::text`, query.query),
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
    givenInYear(query.year),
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
 * What a statement lists: the gifts the church received in its year, by user
 * id, else exact email, else exact donor name, or every donor for
 * "All donors".
 */
export function statementTransactionWhere(
  query: GivingStatementTransactionQuery
) {
  const identityFilter = query.userId
    ? givenByMember(query.userId)
    : query.donorEmail
      ? eq(givingTransactions.donorEmail, query.donorEmail)
      : query.donorName === "All donors"
        ? undefined
        : eq(givingTransactions.donorName, query.donorName);
  return and(
    receivedGift,
    givenInYear(query.year),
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
    // A member reads the newest statement of each year.
    query.userId
      ? and(
          eq(annualStatements.userId, query.userId),
          sql`not exists (
            select 1 from ${annualStatements} newer
            where newer.user_id = ${query.userId}
              and newer.tax_year = ${annualStatements.taxYear}
              and (newer.updated_at, newer.id)
                > (${annualStatements.updatedAt}, ${annualStatements.id})
          )`
        )
      : undefined,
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
