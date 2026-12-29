import type {
  GivingFund,
  GivingStatement,
  GivingTransaction
} from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

/**
 * Audit rows for admin giving changes. The service records them through the
 * writer bound to the change's transaction, so a change and its row commit
 * or roll back together. Reads and exports are audited by their routes.
 */
export function givingFundCreateAudit(
  actorUserId: string | null,
  fund: GivingFund
): AuditLogInput {
  return {
    actorUserId,
    action: "giving.fund.create",
    resourceType: "giving_fund",
    resourceId: fund.id,
    afterJson: fund
  };
}

export function givingFundUpdateAudit(
  actorUserId: string | null,
  change: { before: GivingFund; fund: GivingFund }
): AuditLogInput {
  return {
    actorUserId,
    action: "giving.fund.update",
    resourceType: "giving_fund",
    resourceId: change.fund.id,
    beforeJson: change.before,
    afterJson: change.fund
  };
}

/** What of the gift was in question when the admin marked it reviewed. */
export function givingTransactionReviewAudit(
  actorUserId: string | null,
  transaction: GivingTransaction
): AuditLogInput {
  return {
    actorUserId,
    action: "giving.transaction.review",
    resourceType: "giving_transaction",
    resourceId: transaction.id,
    afterJson: {
      status: transaction.status,
      refundedAmountCents: transaction.refundedAmountCents,
      disputeId: transaction.disputeId,
      disputeStatus: transaction.disputeStatus,
      disputedAmountCents: transaction.disputedAmountCents,
      payoutId: transaction.payoutId,
      reviewKey: transaction.reviewKey
    }
  };
}

/** Whether the statement has a donor email, never the email or the name. */
export function givingStatementGenerateAudit(
  actorUserId: string | null,
  statement: GivingStatement
): AuditLogInput {
  return {
    actorUserId,
    action: "giving.statement.generate",
    resourceType: "giving_statement",
    resourceId: statement.id,
    afterJson: {
      taxYear: statement.taxYear,
      totalAmountCents: statement.totalAmountCents,
      status: statement.status,
      userId: statement.userId,
      hasDonorEmail: Boolean(statement.donorEmail)
    }
  };
}

/**
 * The filters of a list or export for its audit row: whether there was a
 * search, never the text, which is often a donor's name or email.
 */
export function givingReadAuditFilters(
  query: Record<string, string | number | undefined>
) {
  const { query: search, cursor: _cursor, ...filters } = query;
  return {
    ...filters,
    hasQuery: Boolean(search),
    queryLength: String(search ?? "").length
  };
}
