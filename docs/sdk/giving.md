# Giving SDK

This document covers giving, funds, transaction history, annual statements, PDF sharing, fees, disputes, and Stripe-backed flows.

## Backend and Contracts

- Contracts: `packages/api_contracts/src/giving.ts`
- Backend module: `backend/src/modules/giving/`
- Admin Web page: `apps/admin_web/src/features/giving/pages/GivingPage.vue`
- Website page: `/give`, in the website's own repository ([Public Web](../surfaces/public_web.md))
- Admin API helper: `apps/admin_web/src/core/api/giving.ts`

## SDK Rules

- Giving is donation/payment processing, not digital in-app purchase.
- Annual statement PDF generation and sharing must be explicit user actions.
- Annual statement exports come from the backend statement service's exact,
  unpaginated query of the gifts the church received. A `statement_stale` response requires
  regeneration; clients must not combine an old total with new transaction data.
- Fees, payouts, refunds, and disputes must be represented accurately.
- Clients read fee, net, cumulative refund, payout, and reconciliation state from
  backend canonical records. They must not derive them from Checkout redirects or
  provider payloads.
- `GET /member/giving/transactions` returns the member view
  (`memberGivingTransactionListResponseSchema`): each gift has only `id`,
  `amountCents`, `currency`, `category`, `status`, and `givenAt`, and the
  summary only `year`, `totalAmountCents`, `transactionCount`, and `currency`.
  `year` is the year asked for, and `null` when none was: the totals then cover
  every year. A client that shows one year's totals asks for that year.
  Both schemas are strict. Donor identity, fees, net, payouts, disputes,
  reconciliation, and provider ids stay in the admin finance view
  (`givingTransactionSchema`).
- The admin transaction, statement and provider event lists load further pages
  on request; their totals come from the backend too. The CSV export holds
  every gift the filters match, whatever is loaded on the page.
- In the admin finance view, `donorName`/`donorEmail` are the donor of
  record, taken from the website's form when the checkout was created; Stripe never
  changes them. `billingName`/`billingEmail` are the payer Stripe Checkout
  reported (null until it does), for reconciliation only; the admin
  transaction drawer shows both.
- Partial refunds remain confirmed gifts with a cumulative refund amount,
  which an older event arriving late never lowers; full
  refunds move to `refunded`. Both require backend finance review.
- The admin marks a gift reviewed with the `reviewKey` it was shown, never one
  built by the client; `giving_review_outdated` means reload and look again.
- Admin fund creation and updates require `giving:manage`; financial exports,
  statement generation, and downloads require `giving:export`.
- Admin statement generation sends a `clientRequestId` (UUID) from the
  generator form (`GivingStatementGenerateForm`,
  `givingStatementGeneratePayload`). It stays while the admin retries a failed
  or unanswered generate and is replaced once a statement is generated or the
  page is opened again: the backend returns the statement a lost answer
  already generated and refuses the same id for another year or donor
  (`idempotency_conflict`, `nextAction: refresh`), which reloads the statement
  list for the year sent before and gives the form a new id
  ([Admin SDK](admin.md#errors)).
- The admin statement download audit records the statement's member `userId`
  and `hasDonorEmail`, never the donor's name or email.
- Annual statement `status` is a closed value. A client offers
  an export only when `downloadAvailable` is true; it does not derive that
  from the status.
- `outdated` marks a statement whose gifts changed since: it cannot be
  exported.
- `receivedAmountCents` is what the church kept of a gift, which totals and
  statements add up.
- Do not hide payment provider failures.
- Backend provider-event replay treats `received` and `failed` records as
  recoverable work; only `processed` and `ignored` records short-circuit as
  completed duplicates. Clients continue to read canonical transaction state.
- Never treat a client-side success state as final payment confirmation without backend confirmation.

## Documentation Linkage

If giving SDK behavior changes, update:

- `docs/sdk/giving.md`
- `docs/api.md`
- `docs/product_vision_zh.md`
- `docs/privacy_security.md` when sensitive data handling changes
