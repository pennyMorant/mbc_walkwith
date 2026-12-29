import { z } from "zod";
import { listCursorSchema, uuidListCursorSchema } from "./list_cursor.js";
import { sortValueSchema } from "./sort.js";

export const givingTransactionStatusSchema = z.enum([
  "pending",
  "succeeded",
  "failed",
  "refunded"
]);
export const givingReconciliationStatusSchema = z.enum([
  "unreconciled",
  "reconciled",
  "needs_review",
  "reviewed"
]);
export const givingDisputeStatusSchema = z.enum([
  "none",
  "warning",
  "open",
  "won",
  "lost",
  "closed"
]);
export const givingStatementStatusSchema = z.enum([
  "pending",
  "ready",
  "sent",
  "failed"
]);
export const givingFundStatusSchema = z.enum([
  "draft",
  "active",
  "paused",
  "archived"
]);
export const paymentProviderEventStatusSchema = z.enum([
  "received",
  "processed",
  "ignored",
  "failed"
]);

/**
 * A gift in the admin finance view. `donorName`, `donorEmail` and
 * `donorAddress` are the donor of record, as entered on the giving page;
 * Stripe never changes them. `userId` is null for a gift made there: it is a
 * member's when that member proved to own `donorEmail`. `billingName` and `billingEmail` are what
 * Stripe Checkout collected from the payer (a spouse's card, say), kept for
 * reconciliation only, and null until Stripe reports them.
 *
 * `reviewKey` names the refund, dispute or failed payout that needs review,
 * and is null when there is none. A gift whose review is done is `reviewed`
 * until one of those changes; then it needs review again.
 */
export const givingTransactionSchema = z.object({
  id: z.string(),
  userId: z.string().nullable().default(null),
  donorName: z.string().default(""),
  donorEmail: z.string().nullable().default(null),
  donorAddress: z.string().default(""),
  billingName: z.string().nullable().default(null),
  billingEmail: z.string().nullable().default(null),
  provider: z.string(),
  providerTransactionId: z.string().nullable().default(null),
  providerCheckoutSessionId: z.string().nullable().default(null),
  amountCents: z.number().int(),
  feeCents: z.number().int().default(0),
  netAmountCents: z.number().int().default(0),
  refundedAmountCents: z.number().int().default(0),
  currency: z.string().default("USD"),
  category: z.string(),
  fundId: z.string().nullable().default(null),
  status: givingTransactionStatusSchema,
  reconciliationStatus: givingReconciliationStatusSchema.default("unreconciled"),
  payoutId: z.string().nullable().default(null),
  availableOn: z.string().nullable().default(null),
  disputeId: z.string().nullable().default(null),
  disputeStatus: givingDisputeStatusSchema.default("none"),
  disputedAmountCents: z.number().int().default(0),
  reviewKey: z.string().nullable().default(null),
  reviewedAt: z.string().nullable().default(null),
  reviewedByName: z.string().nullable().default(null),
  givenAt: z.string(),
  createdAt: z.string()
});

/** Marks what the admin saw, named by the gift's `reviewKey`, as reviewed. */
export const givingTransactionReviewRequestSchema = z
  .object({ reviewKey: z.string().min(1).max(500) })
  .strict();

/**
 * A gift made on the public site, with or without an account. The names and
 * address are the donor's own, for the donation receipt.
 */
export const givingCheckoutSessionRequestSchema = z
  .object({
    amountCents: z.number().int().min(100).max(10000000),
    currency: z.string().trim().length(3).default("USD"),
    fundId: z.string().trim().min(1).max(80).optional(),
    donorName: z.string().trim().min(1).max(120),
    donorEmail: z.string().trim().max(254).email().toLowerCase(),
    donorAddress: z.string().trim().max(300).default("")
  })
  .strict();

export const givingCheckoutSessionResponseSchema = z.object({
  provider: z.literal("stripe"),
  checkoutSessionId: z.string(),
  checkoutUrl: z.string().url(),
  transactionId: z.string()
});

/** What the public giving page offers; closed, it takes no gifts. */
export const publicGivingSchema = z.object({
  open: z.boolean(),
  funds: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string()
    })
  )
});

export const givingReceiptQuerySchema = z.object({
  session: z.string().trim().min(1).max(255)
});

/**
 * The donation receipt the donor returns to after paying. Its Stripe session
 * id is the only key to it, and only the donor's browser is given it.
 * `processing` until Stripe confirms the money, which takes days from a bank
 * account. The amount is what the church kept after refunds.
 */
export const givingReceiptResponseSchema = z.object({
  status: z.enum(["processing", "paid", "failed", "refunded"]),
  receipt: z
    .object({
      number: z.string(),
      donorName: z.string(),
      donorEmail: z.string().nullable(),
      donorAddress: z.string(),
      amountCents: z.number().int(),
      currency: z.string(),
      fundName: z.string().nullable(),
      givenAt: z.string(),
      /** The church's tax id, when it is filled in. */
      churchTaxId: z.string()
    })
    .nullable()
});

export const givingStatementSchema = z.object({
  id: z.string(),
  userId: z.string().nullable().default(null),
  donorName: z.string().default(""),
  donorEmail: z.string().nullable().default(null),
  taxYear: z.number().int(),
  totalAmountCents: z.number().int(),
  currency: z.string().default("USD"),
  status: givingStatementStatusSchema,
  pdfObjectKey: z.string().nullable().default(null),
  downloadUrl: z.string().nullable().default(null),
  generatedAt: z.string().nullable().default(null),
  updatedAt: z.string()
});

export const givingStatementViewSchema = givingStatementSchema
  .omit({ pdfObjectKey: true, downloadUrl: true })
  .extend({
    /** Gifts changed since; it cannot be downloaded, a new one is needed. */
    outdated: z.boolean(),
    downloadAvailable: z.boolean()
  });

export const paymentProviderEventSchema = z.object({
  id: z.string(),
  provider: z.string(),
  providerEventId: z.string(),
  eventType: z.string(),
  status: paymentProviderEventStatusSchema,
  errorMessage: z.string().nullable().default(null),
  receivedAt: z.string(),
  processedAt: z.string().nullable().default(null)
});

export const givingFundSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string().default(""),
  status: givingFundStatusSchema,
  targetAmountCents: z.number().int().nullable().default(null),
  sort: sortValueSchema,
  totalAmountCents: z.number().int().default(0),
  transactionCount: z.number().int().default(0),
  createdAt: z.string(),
  updatedAt: z.string()
});

export const givingSummarySchema = z.object({
  /** The year asked for; null when the summary covers every year. */
  year: z.number().int().nullable(),
  /** What the church received: less refunds and lost disputes, not fees. */
  totalAmountCents: z.number().int(),
  totalFeeCents: z.number().int().default(0),
  totalNetAmountCents: z.number().int().default(0),
  refundedAmountCents: z.number().int().default(0),
  disputedAmountCents: z.number().int().default(0),
  transactionCount: z.number().int(),
  donorCount: z.number().int(),
  currency: z.string(),
  byCategory: z.array(
    z.object({
      category: z.string(),
      amountCents: z.number().int(),
      count: z.number().int()
    })
  )
});

/**
 * A page of the gifts that match, newest given first. The response's
 * `summary` counts every succeeded gift that matches, not the page.
 */
export const givingTransactionListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: givingTransactionStatusSchema.optional(),
  reconciliationStatus: givingReconciliationStatusSchema.optional(),
  category: z.string().optional(),
  fundId: z.string().optional(),
  query: z.string().trim().optional(),
  cursor: listCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).default(50)
});

/** The export holds every gift that matches, so it has no page. */
export const givingTransactionExportQuerySchema =
  givingTransactionListQuerySchema.omit({ cursor: true, limit: true });

export const memberGivingTransactionListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: givingTransactionStatusSchema.optional(),
  category: z.string().optional(),
  cursor: listCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).default(20)
});

export const givingStatementListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: givingStatementStatusSchema.optional(),
  query: z.string().trim().optional(),
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).default(50)
});

export const paymentProviderEventListQuerySchema = z.object({
  provider: z.string().trim().optional(),
  status: paymentProviderEventStatusSchema.optional(),
  query: z.string().trim().optional(),
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(200).default(50)
});

export const givingReconciliationQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  provider: z.string().trim().optional(),
  status: givingReconciliationStatusSchema.optional(),
  fundId: z.string().optional()
});

export const givingFundListQuerySchema = z.object({
  status: givingFundStatusSchema.optional(),
  query: z.string().trim().optional(),
  limit: z.coerce.number().int().positive().max(200).default(50)
});

export const givingFundCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);

export const givingFundUpsertRequestSchema = z
  .object({
    code: givingFundCodeSchema,
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).default(""),
    status: givingFundStatusSchema.default("draft"),
    targetAmountCents: z
      .number()
      .int()
      .nonnegative()
      .max(2_147_483_647)
      .nullable()
      .default(null),
    sort: sortValueSchema
  })
  .strict();

export const givingFundUpdateRequestSchema = givingFundUpsertRequestSchema
  .omit({ code: true })
  .partial()
  .refine((input) => Object.keys(input).length > 0, {
    message: "At least one giving fund field is required."
  });

export const memberGivingStatementListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  status: givingStatementStatusSchema.optional(),
  cursor: uuidListCursorSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).default(20)
});

/**
 * A statement an admin generates. `clientRequestId` names the submission:
 * the same id again with the same year and donor returns the statement it
 * generated, and with another year or donor is refused
 * (`idempotency_conflict`).
 */
export const givingStatementGenerateRequestSchema = z.object({
  clientRequestId: z.string().uuid(),
  userId: z.string().nullable().optional(),
  donorName: z.string().trim().max(120).optional(),
  donorEmail: z.string().trim().email().toLowerCase().nullable().optional()
});

export const givingTransactionListResponseSchema = z.object({
  items: z.array(givingTransactionSchema),
  nextCursor: z.string().nullable(),
  summary: givingSummarySchema
});

/**
 * A member's own gift, as the App shows it. Donor identity, fees, net,
 * payouts, disputes, reconciliation and provider ids stay in the finance
 * view; the schema is strict so none of them reaches a member.
 */
export const memberGivingTransactionSchema = givingTransactionSchema
  .pick({
    id: true,
    amountCents: true,
    currency: true,
    category: true,
    status: true,
    givenAt: true
  })
  .extend({
    /** What the church kept: less refunds and lost disputes, 0 until paid. */
    receivedAmountCents: z.number().int().nonnegative()
  })
  .strict();

export const memberGivingSummarySchema = givingSummarySchema
  .pick({
    year: true,
    totalAmountCents: true,
    transactionCount: true,
    currency: true
  })
  .strict();

export const memberGivingTransactionListResponseSchema = z.object({
  items: z.array(memberGivingTransactionSchema),
  nextCursor: z.string().nullable(),
  summary: memberGivingSummarySchema
});

export const givingStatementListResponseSchema = z.object({
  items: z.array(givingStatementViewSchema),
  nextCursor: z.string().nullable()
});

export const paymentProviderEventListResponseSchema = z.object({
  items: z.array(paymentProviderEventSchema),
  nextCursor: z.string().nullable()
});

export const givingFundListResponseSchema = z.object({
  items: z.array(givingFundSchema)
});

export const givingReconciliationResponseSchema = z.object({
  year: z.number().int(),
  provider: z.string().nullable().default(null),
  currency: z.string(),
  grossAmountCents: z.number().int(),
  feeCents: z.number().int(),
  netAmountCents: z.number().int(),
  refundedAmountCents: z.number().int(),
  disputedAmountCents: z.number().int(),
  transactionCount: z.number().int(),
  unreconciledCount: z.number().int(),
  needsReviewCount: z.number().int(),
  disputeCount: z.number().int(),
  payoutCount: z.number().int()
});

export const givingExportResponseSchema = z.object({
  filename: z.string(),
  contentType: z.string(),
  csv: z.string(),
  pdfBase64: z.string().optional()
});

export const givingWebhookAckResponseSchema = z.object({
  handled: z.boolean(),
  duplicate: z.boolean().optional(),
  pending: z.boolean().optional()
});

export type GivingTransactionStatus = z.infer<
  typeof givingTransactionStatusSchema
>;
export type GivingReconciliationStatus = z.infer<
  typeof givingReconciliationStatusSchema
>;
export type GivingDisputeStatus = z.infer<typeof givingDisputeStatusSchema>;
export type GivingStatementStatus = z.infer<
  typeof givingStatementStatusSchema
>;
export type GivingFundStatus = z.infer<typeof givingFundStatusSchema>;
export type PaymentProviderEventStatus = z.infer<
  typeof paymentProviderEventStatusSchema
>;
export type GivingTransaction = z.infer<typeof givingTransactionSchema>;
export type GivingFund = z.infer<typeof givingFundSchema>;
export type GivingCheckoutSessionRequest = z.infer<
  typeof givingCheckoutSessionRequestSchema
>;
export type GivingCheckoutSessionResponse = z.infer<
  typeof givingCheckoutSessionResponseSchema
>;
export type GivingStatement = z.infer<typeof givingStatementSchema>;
export type GivingStatementView = z.infer<typeof givingStatementViewSchema>;
export type PaymentProviderEvent = z.infer<
  typeof paymentProviderEventSchema
>;
export type GivingSummary = z.infer<typeof givingSummarySchema>;
export type GivingTransactionListQuery = z.infer<
  typeof givingTransactionListQuerySchema
>;
export type GivingTransactionExportQuery = z.infer<
  typeof givingTransactionExportQuerySchema
>;
export type MemberGivingTransactionListQuery = z.infer<
  typeof memberGivingTransactionListQuerySchema
>;
export type GivingStatementListQuery = z.infer<
  typeof givingStatementListQuerySchema
>;
export type PaymentProviderEventListQuery = z.infer<
  typeof paymentProviderEventListQuerySchema
>;
export type GivingReconciliationQuery = z.infer<
  typeof givingReconciliationQuerySchema
>;
export type GivingFundListQuery = z.infer<typeof givingFundListQuerySchema>;
export type GivingFundUpsertRequest = z.infer<
  typeof givingFundUpsertRequestSchema
>;
export type GivingFundUpdateRequest = z.infer<
  typeof givingFundUpdateRequestSchema
>;
export type GivingTransactionReviewRequest = z.infer<
  typeof givingTransactionReviewRequestSchema
>;
export type GivingReconciliationResponse = z.infer<
  typeof givingReconciliationResponseSchema
>;
export type MemberGivingStatementListQuery = z.infer<
  typeof memberGivingStatementListQuerySchema
>;
export type GivingStatementGenerateRequest = z.infer<
  typeof givingStatementGenerateRequestSchema
>;
export type GivingTransactionListResponse = z.infer<
  typeof givingTransactionListResponseSchema
>;
export type MemberGivingTransaction = z.infer<
  typeof memberGivingTransactionSchema
>;
export type MemberGivingSummary = z.infer<typeof memberGivingSummarySchema>;
export type MemberGivingTransactionListResponse = z.infer<
  typeof memberGivingTransactionListResponseSchema
>;
export type GivingStatementListResponse = z.infer<
  typeof givingStatementListResponseSchema
>;
export type PaymentProviderEventListResponse = z.infer<
  typeof paymentProviderEventListResponseSchema
>;
export type GivingFundListResponse = z.infer<
  typeof givingFundListResponseSchema
>;
export type GivingExportResponse = z.infer<typeof givingExportResponseSchema>;
export type GivingWebhookAckResponse = z.infer<
  typeof givingWebhookAckResponseSchema
>;
export type PublicGiving = z.infer<typeof publicGivingSchema>;
export type GivingReceiptResponse = z.infer<typeof givingReceiptResponseSchema>;
