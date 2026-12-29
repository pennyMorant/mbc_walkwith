import type {
  GivingStatement,
  GivingStatementListQuery,
  GivingTransaction,
  GivingTransactionExportQuery,
  GivingTransactionListQuery,
  MemberGivingStatementListQuery,
  MemberGivingTransactionListQuery
} from "@mbc/api-contracts";
import { and, desc, sum } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  annualStatements,
  givingTransactions
} from "../../shared/db/schema/giving.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { statementFromRow, transactionFromRow } from "./postgres_giving_mappers.js";
import type { GivingStatementTransactionQuery } from "./giving.repository.js";
import {
  receivedAmount,
  statementTransactionWhere,
  statementWhere,
  transactionWhere
} from "./postgres_giving_queries.js";

/** Gifts by when they were given and statements by when they changed. */
export class PostgresGivingLists {
  constructor(private readonly db: AppDbOrTransaction) {}

  async transactions(
    query: (GivingTransactionListQuery | MemberGivingTransactionListQuery) & {
      userId?: string;
    }
  ): Promise<ListPage<GivingTransaction>> {
    const rows = await this.db
      .select()
      .from(givingTransactions)
      .where(
        and(
          transactionWhere(query),
          afterListCursor(
            givingTransactions.givenAt,
            givingTransactions.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(desc(givingTransactions.givenAt), desc(givingTransactions.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.givenAt, id: row.id }),
      transactionFromRow
    );
  }

  /** Every gift that matches, in the order of the list's pages. */
  async allTransactions(
    query: GivingTransactionExportQuery
  ): Promise<GivingTransaction[]> {
    const rows = await this.db
      .select()
      .from(givingTransactions)
      .where(transactionWhere(query))
      .orderBy(desc(givingTransactions.givenAt), desc(givingTransactions.id));
    return rows.map(transactionFromRow);
  }

  async statements(
    query: (GivingStatementListQuery | MemberGivingStatementListQuery) & {
      userId?: string;
    }
  ): Promise<ListPage<GivingStatement>> {
    const rows = await this.db
      .select()
      .from(annualStatements)
      .where(
        and(
          statementWhere(query),
          afterListCursor(
            annualStatements.updatedAt,
            annualStatements.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(desc(annualStatements.updatedAt), desc(annualStatements.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      statementFromRow
    );
  }

  async sumStatementGifts(query: GivingStatementTransactionQuery) {
    const [row] = await this.db
      .select({ total: sum(receivedAmount).mapWith(Number) })
      .from(givingTransactions)
      .where(statementTransactionWhere(query));
    return row?.total ?? 0;
  }
}
