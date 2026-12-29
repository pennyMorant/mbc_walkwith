import type {
  GivingStatement,
  GivingStatementGenerateRequest,
  GivingStatementView,
  GivingTransaction
} from "@mbc/api-contracts";

import { appError } from "../../shared/http/app-error.js";
import {
  clientRequest,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import {
  buildAnnualStatementPdfBase64,
  buildStatementCsv,
  type StatementChurch
} from "./annual-statement-export.js";
import type {
  GivingRepository,
  GivingStatementTransactionQuery
} from "./giving.repository.js";
import { givingStatementGenerateAudit } from "./giving_audit.js";
import { sumReceivedCents } from "./giving_calculations.js";
import {
  statementGenerateRequestConflict,
  statementNoConfirmedGiftsError
} from "./giving_errors.js";

export class AnnualStatementService {
  constructor(
    private readonly repository: GivingRepository,
    private readonly church: () => Promise<StatementChurch>
  ) {}

  /**
   * The statement without its storage keys. Once a refund, a lost dispute or
   * a late gift changes what it adds up to, it is outdated: it cannot be
   * downloaded, and an admin generates a new one.
   */
  async view(statement: GivingStatement): Promise<GivingStatementView> {
    const { pdfObjectKey: _key, downloadUrl: _url, ...shown } = statement;
    const generated =
      statement.status === "ready" || statement.status === "sent";
    const outdated =
      generated &&
      (await this.repository.sumStatementGifts(giftsOf(statement))) !==
        statement.totalAmountCents;
    return { ...shown, outdated, downloadAvailable: generated && !outdated };
  }

  /**
   * Totals what the church received in the year and saves the statement and
   * its audit row in one transaction. Its clientRequestId makes it
   * idempotent: the same request again (a retry after a lost answer, a second click)
   * returns the statement the first one generated, as it is now, without
   * reading the gifts again, writing or auditing. The same id with another
   * year or donor is refused with idempotency_conflict.
   */
  generate(
    actorUserId: string | null,
    year: number,
    input: GivingStatementGenerateRequest
  ) {
    const query = statementQuery(year, input);
    const request = clientRequest(input.clientRequestId, query);
    return this.repository.runInTransaction(async (repository, audit) => {
      const earlier = await repository.lockStatementClientRequest(request.id);
      if (earlier) {
        const { statement, requestHash } = earlier;
        return settleClientRequest(
          { status: "earlier", value: statement, requestHash },
          request,
          () => statementGenerateRequestConflict(statement.id)
        );
      }
      const transactions =
        await repository.listConfirmedTransactionsForStatement(query);
      if (transactions.length === 0) {
        throw statementNoConfirmedGiftsError(year, query);
      }
      const currency = singleCurrency(transactions.map((item) => item.currency));
      const statement = await repository.createStatement({
        ...query,
        ...statementDonor(input, transactions),
        totalAmountCents: sumReceivedCents(transactions),
        currency,
        status: "ready",
        pdfObjectKey: null,
        generatedAt: new Date(),
        clientRequest: request
      });
      await audit.record(givingStatementGenerateAudit(actorUserId, statement));
      return statement;
    });
  }

  async exportById(statementId: string) {
    const statement = await this.repository.getStatementById(statementId);
    return statement ? this.exportReadyStatement(statement) : null;
  }

  async exportForMember(userId: string, year: number) {
    const statement = await this.repository.getStatementForUserByYear(
      userId,
      year
    );
    return statement ? this.exportReadyStatement(statement) : null;
  }

  private async exportReadyStatement(statement: GivingStatement) {
    if (statement.status !== "ready" && statement.status !== "sent") {
      return null;
    }
    const transactions =
      await this.repository.listConfirmedTransactionsForStatement(
        giftsOf(statement)
      );
    if (transactions.length === 0) {
      throw statementStale(statement);
    }
    const total = sumReceivedCents(transactions);
    const currency = singleCurrency(transactions.map((item) => item.currency));
    if (
      total !== statement.totalAmountCents ||
      currency !== statement.currency
    ) {
      throw statementStale(statement);
    }
    return {
      statement,
      csv: buildStatementCsv(statement, transactions),
      pdfBase64: buildAnnualStatementPdfBase64(
        statement,
        transactions,
        await this.church()
      )
    };
  }
}

function giftsOf(statement: GivingStatement): GivingStatementTransactionQuery {
  return {
    year: statement.taxYear,
    userId: statement.userId,
    donorName: statement.donorName,
    donorEmail: statement.donorEmail
  };
}

function statementStale(statement: GivingStatement) {
  return appError({
    code: "statement_stale",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "Giving records changed after this statement was generated.",
    recoverable: true,
    retryable: false,
    evidence: { statementId: statement.id, taxYear: statement.taxYear },
    nextAction: "regenerate_statement"
  });
}

function statementQuery(
  year: number,
  input: GivingStatementGenerateRequest
): GivingStatementTransactionQuery {
  return {
    year,
    userId: input.userId ?? null,
    donorName: input.donorName || "All donors",
    donorEmail: input.donorEmail ?? null
  };
}

/**
 * The donor the statement names. A member or an email picked without a name
 * is named as on their latest gift, never as "All donors".
 */
function statementDonor(
  input: GivingStatementGenerateRequest,
  transactions: GivingTransaction[]
) {
  if (!input.userId && !input.donorEmail) return {};
  const latest = transactions.reduce((newest, gift) =>
    gift.givenAt > newest.givenAt ? gift : newest
  );
  return {
    donorName: input.donorName || latest.donorName,
    donorEmail: input.donorEmail || latest.donorEmail
  };
}

function singleCurrency(currencies: string[]) {
  const values = new Set(currencies.map((currency) => currency.toUpperCase()));
  if (values.size === 1) {
    return [...values][0]!;
  }
  throw appError({
    code: "statement_currency_mismatch",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: "A giving statement cannot combine multiple currencies.",
    recoverable: true,
    retryable: false,
    evidence: { currencies: [...values].sort() },
    nextAction: "review_giving_records"
  });
}
