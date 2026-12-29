import type {
  GivingFund,
  GivingReconciliationQuery,
  GivingStatement,
  GivingStatementListQuery,
  GivingTransaction,
  GivingTransactionExportQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery
} from "@mbc/api-contracts";

import { pageAfterListCursor } from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type { GivingStatementTransactionQuery } from "./giving.repository.js";
import { receivedAmountCents } from "./giving_calculations.js";

/** The year a gift was given in, by the church's clock. */
export type GiftYear = (transaction: GivingTransaction) => number;

export function filterGivingStatements(
  statements: Iterable<GivingStatement>,
  query: GivingStatementListQuery | MemberGivingStatementListQuery
) {
  const search = "query" in query ? query.query : undefined;

  return [...statements].filter((statement) => {
    if (query.year && statement.taxYear !== query.year) {
      return false;
    }
    if (query.status && statement.status !== query.status) {
      return false;
    }
    return matchesSearch(
      [statement.donorName, statement.donorEmail, statement.userId],
      search
    );
  });
}

/** Only a gift that was paid can be reconciled. */
export function isPaidGift({ status }: GivingTransaction) {
  return status === "succeeded" || status === "refunded";
}

export function filterGivingTransactions(
  transactions: Iterable<GivingTransaction>,
  query: GivingTransactionExportQuery | MemberGivingTransactionListQuery,
  yearOf: GiftYear
) {
  const search = "query" in query ? query.query : undefined;

  return [...transactions].filter((transaction) => {
    if (query.year && yearOf(transaction) !== query.year) {
      return false;
    }
    if (query.status && transaction.status !== query.status) {
      return false;
    }
    if (
      "reconciliationStatus" in query &&
      query.reconciliationStatus &&
      (transaction.reconciliationStatus !== query.reconciliationStatus ||
        !isPaidGift(transaction))
    ) {
      return false;
    }
    if (query.category && transaction.category !== query.category) {
      return false;
    }
    if (
      "fundId" in query &&
      query.fundId &&
      transaction.fundId !== query.fundId
    ) {
      return false;
    }
    return matchesSearch(
      [
        // A receipt's number is the start of the gift's id.
        transaction.id,
        transaction.donorName,
        transaction.donorEmail,
        transaction.category,
        transaction.providerTransactionId
      ],
      search
    );
  });
}

/** A page of gifts, newest given first. */
export function pageGivingTransactions(
  transactions: GivingTransaction[],
  query: { limit: number; cursor?: string | undefined }
) {
  return pageAfterListCursor(
    transactions,
    (transaction) => ({ at: transaction.givenAt, id: transaction.id }),
    query
  );
}

export function filterGivingReconciliationTransactions(
  transactions: Iterable<GivingTransaction>,
  query: GivingReconciliationQuery,
  year: number,
  yearOf: GiftYear
) {
  return [...transactions].filter((transaction) => {
    if (yearOf(transaction) !== year) {
      return false;
    }
    if (query.provider && transaction.provider !== query.provider) {
      return false;
    }
    if (query.status && transaction.reconciliationStatus !== query.status) {
      return false;
    }
    if (query.fundId && transaction.fundId !== query.fundId) {
      return false;
    }
    return isPaidGift(transaction);
  });
}

export function givingFundWithStats(
  fund: GivingFund,
  transactions: Iterable<GivingTransaction>
): GivingFund {
  const fundTransactions = [...transactions].filter(
    (transaction) =>
      transaction.fundId === fund.id && receivedAmountCents(transaction) > 0
  );

  return {
    ...fund,
    totalAmountCents: fundTransactions.reduce(
      (total, transaction) => total + receivedAmountCents(transaction),
      0
    ),
    transactionCount: fundTransactions.length
  };
}

/** A gift the church received, of the statement's year and donor. */
export function transactionMatchesStatement(
  transaction: GivingTransaction,
  query: GivingStatementTransactionQuery,
  givenByMember: (transaction: GivingTransaction, userId: string) => boolean,
  yearOf: GiftYear
) {
  if (
    receivedAmountCents(transaction) === 0 ||
    yearOf(transaction) !== query.year
  ) {
    return false;
  }
  if (query.userId) {
    return givenByMember(transaction, query.userId);
  }
  if (query.donorEmail) {
    return transaction.donorEmail === query.donorEmail;
  }
  return query.donorName === "All donors" || transaction.donorName === query.donorName;
}
