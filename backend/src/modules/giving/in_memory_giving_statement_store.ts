import type {
  GivingStatement,
  GivingStatementListQuery,
  MemberGivingStatementListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  ClientRequestStatement,
  GivingStatementCreateInput
} from "./giving.repository.js";
import { filterGivingStatements } from "./in_memory_giving_filters.js";
import { seedStatements } from "./in_memory_giving_seed_data.js";
import { cloneMapRecords } from "./in_memory_giving_tx_queue.js";

/**
 * The in-memory repository's annual statements, with the unique index on
 * the admin submission id that generated each one.
 */
export class InMemoryGivingStatementStore {
  private statements = new Map<string, GivingStatement>(
    seedStatements.map((statement) => [statement.id, statement])
  );
  private clientRequests = new InMemoryClientRequests();

  /** A page of all statements, or of one member's. */
  list(
    query: GivingStatementListQuery | MemberGivingStatementListQuery,
    userId?: string
  ): ListPage<GivingStatement> {
    // A member reads the newest statement of each year.
    const isListed = (statement: GivingStatement) =>
      userId === undefined ||
      (statement.userId === userId &&
        this.newest(
          (other) =>
            other.userId === userId && other.taxYear === statement.taxYear
        ) === statement);
    return pageAfterListCursor(
      filterGivingStatements(this.statements.values(), query).filter(isListed),
      (statement) => ({ at: statement.updatedAt, id: statement.id }),
      query
    );
  }

  getById(id: string): GivingStatement | null {
    return this.statements.get(id) ?? null;
  }

  newest(matches: (statement: GivingStatement) => boolean) {
    return newestFirst([...this.statements.values()].filter(matches))[0] ?? null;
  }

  findByClientRequest(clientRequestId: string): ClientRequestStatement | null {
    const earlier = this.clientRequests.earlier(
      "",
      clientRequestId,
      this.statements
    );
    return earlier
      ? { statement: earlier.value, requestHash: earlier.requestHash }
      : null;
  }

  create(input: GivingStatementCreateInput): GivingStatement {
    const statement: GivingStatement = {
      id: randomUUID(),
      userId: input.userId,
      donorName: input.donorName,
      donorEmail: input.donorEmail,
      taxYear: input.year,
      totalAmountCents: input.totalAmountCents,
      currency: input.currency,
      status: input.status,
      pdfObjectKey: input.pdfObjectKey,
      downloadUrl: null,
      generatedAt: input.generatedAt.toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.statements.set(statement.id, statement);
    this.clientRequests.remember("", input.clientRequest, statement.id);
    return statement;
  }

  /** Copies every statement and returns what puts them back. */
  snapshot(): () => void {
    const statements = cloneMapRecords(this.statements);
    const clientRequests = this.clientRequests.snapshot();
    return () => {
      this.statements = statements;
      clientRequests();
    };
  }
}

function newestFirst(statements: GivingStatement[]) {
  return statements.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
