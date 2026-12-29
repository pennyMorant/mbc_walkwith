import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const givingFunds = pgTable(
  "giving_funds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", {
      enum: ["draft", "active", "paused", "archived"]
    })
      .notNull()
      .default("draft"),
    targetAmountCents: integer("target_amount_cents"),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    statusIdx: index("idx_giving_funds_status").on(table.status),
    sortIdx: index("idx_giving_funds_sort").on(
      table.sort
    )
  })
);

export const givingTransactions = pgTable(
  "giving_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id"),
    donorName: text("donor_name").notNull().default(""),
    donorEmail: text("donor_email"),
    donorAddress: text("donor_address").notNull().default(""),
    // What Stripe Checkout collected from the payer, kept for finance
    // reconciliation; the donor of record stays donor_name/donor_email.
    billingName: text("billing_name"),
    billingEmail: text("billing_email"),
    provider: text("provider").notNull(),
    providerTransactionId: text("provider_transaction_id"),
    providerCheckoutSessionId: text("provider_checkout_session_id"),
    providerChargeId: text("provider_charge_id"),
    amountCents: integer("amount_cents").notNull(),
    feeCents: integer("fee_cents").notNull().default(0),
    netAmountCents: integer("net_amount_cents").notNull().default(0),
    refundedAmountCents: integer("refunded_amount_cents").notNull().default(0),
    // When the refunds behind that amount were read from Stripe.
    refundsReadAt: timestamp("refunds_read_at", { withTimezone: true }),
    currency: text("currency").notNull().default("USD"),
    category: text("category").notNull(),
    fundId: uuid("fund_id").references(() => givingFunds.id, {
      onDelete: "set null"
    }),
    metadata: jsonb("metadata").notNull().default({}),
    status: text("status", {
      enum: ["pending", "succeeded", "failed", "refunded"]
    })
      .notNull()
      .default("pending"),
    reconciliationStatus: text("reconciliation_status", {
      enum: ["unreconciled", "reconciled", "needs_review", "reviewed"]
    })
      .notNull()
      .default("unreconciled"),
    payoutId: text("payout_id"),
    availableOn: timestamp("available_on", { withTimezone: true }),
    disputeId: text("dispute_id"),
    disputeStatus: text("dispute_status", {
      enum: ["none", "warning", "open", "won", "lost", "closed"]
    })
      .notNull()
      .default("none"),
    disputedAmountCents: integer("disputed_amount_cents").notNull().default(0),
    // When that dispute was read from Stripe.
    disputesReadAt: timestamp("disputes_read_at", { withTimezone: true }),
    // What needs review (giving_finance_state.ts), and who reviewed it; the
    // name is kept as it was then. Both are cleared when the key changes.
    reviewKey: text("review_key"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedByName: text("reviewed_by_name"),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    givenAt: timestamp("given_at", {
      withTimezone: true,
      precision: 3
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    userIdx: index("idx_giving_transactions_user").on(
      table.userId,
      table.givenAt,
      table.id
    ),
    statusIdx: index("idx_giving_transactions_status").on(table.status),
    categoryIdx: index("idx_giving_transactions_category").on(table.category),
    fundIdx: index("idx_giving_transactions_fund").on(table.fundId),
    givenAtIdx: index("idx_giving_transactions_given_at").on(
      table.givenAt,
      table.id
    ),
    providerIdx: index("idx_giving_transactions_provider").on(
      table.provider,
      table.providerTransactionId
    ),
    providerTransactionUniqueIdx: uniqueIndex(
      "uq_giving_transactions_provider_transaction"
    )
      .on(table.provider, table.providerTransactionId)
      .where(sql`${table.providerTransactionId} is not null`),
    checkoutSessionIdx: index("idx_giving_transactions_checkout_session").on(
      table.provider,
      table.providerCheckoutSessionId
    ),
    checkoutSessionUniqueIdx: uniqueIndex(
      "uq_giving_transactions_checkout_session"
    )
      .on(table.provider, table.providerCheckoutSessionId)
      .where(sql`${table.providerCheckoutSessionId} is not null`),
    providerChargeUniqueIdx: uniqueIndex(
      "uq_giving_transactions_provider_charge"
    )
      .on(table.provider, table.providerChargeId)
      .where(sql`${table.providerChargeId} is not null`),
    reconciliationIdx: index("idx_giving_transactions_reconciliation").on(
      table.reconciliationStatus
    ),
    payoutIdx: index("idx_giving_transactions_payout").on(
      table.provider,
      table.payoutId
    ),
    disputeIdx: index("idx_giving_transactions_dispute").on(
      table.provider,
      table.disputeId
    )
  })
);

/**
 * The charges each payout pays out, kept for the ones no gift has yet: a
 * payout can be reported before the event that gives a gift its charge id.
 */
export const givingPayoutCharges = pgTable(
  "giving_payout_charges",
  {
    provider: text("provider").notNull(),
    providerChargeId: text("provider_charge_id").notNull(),
    payoutId: text("payout_id").notNull(),
    payoutFailed: boolean("payout_failed").notNull().default(false)
  },
  (table) => ({
    primaryKey: primaryKey({
      name: "giving_payout_charges_pk",
      columns: [table.provider, table.providerChargeId]
    }),
    payoutIdx: index("idx_giving_payout_charges_payout").on(
      table.provider,
      table.payoutId
    )
  })
);

export const annualStatements = pgTable(
  "annual_statements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id"),
    donorName: text("donor_name").notNull().default(""),
    donorEmail: text("donor_email"),
    taxYear: integer("tax_year").notNull(),
    totalAmountCents: integer("total_amount_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    pdfObjectKey: text("pdf_object_key"),
    status: text("status", {
      enum: ["pending", "ready", "sent", "failed"]
    })
      .notNull()
      .default("pending"),
    generatedAt: timestamp("generated_at", { withTimezone: true }),
    // The admin submission that generated it: its id and the hash of the
    // year and donor it asked for, so a retry returns this statement and
    // the same id with another year or donor is refused.
    clientRequestId: uuid("client_request_id"),
    clientRequestHash: text("client_request_hash"),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    updatedAt: timestamp("updated_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    userIdx: index("idx_annual_statements_user").on(
      table.userId,
      table.updatedAt,
      table.id
    ),
    yearIdx: index("idx_annual_statements_tax_year").on(
      table.taxYear,
      table.updatedAt,
      table.id
    ),
    statusIdx: index("idx_annual_statements_status").on(table.status),
    clientRequestIdx: uniqueIndex("uq_annual_statements_client_request").on(
      table.clientRequestId
    ),
    clientRequestCheck: check(
      "annual_statements_client_request_check",
      sql`(${table.clientRequestId} is null) = (${table.clientRequestHash} is null)`
    )
  })
);

export const paymentProviderEvents = pgTable(
  "payment_provider_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    eventType: text("event_type").notNull(),
    status: text("status", {
      enum: ["received", "processed", "ignored", "failed"]
    })
      .notNull()
      .default("received"),
    payload: jsonb("payload").notNull().default({}),
    errorMessage: text("error_message"),
    // Whole milliseconds, the precision of the list cursor that names a row
    // by this time and its id.
    receivedAt: timestamp("received_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true })
  },
  (table) => ({
    providerEventIdx: uniqueIndex("uq_payment_provider_events_provider_event").on(
      table.provider,
      table.providerEventId
    ),
    providerStatusIdx: index("idx_payment_provider_events_provider_status").on(
      table.provider,
      table.status
    ),
    receivedAtIdx: index("idx_payment_provider_events_received_at").on(
      table.receivedAt,
      table.id
    )
  })
);
