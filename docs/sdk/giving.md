# Giving SDK

This document covers giving, funds, transaction history, annual statements, PDF sharing, fees, disputes, and Stripe-backed flows.

## Mobile Files

- Domain: `apps/mobile/lib/features/giving/domain/giving_record.dart`
- Repository: `apps/mobile/lib/features/giving/data/giving_repository.dart`
- Read providers (member overview, active funds):
  `apps/mobile/lib/features/giving/application/giving_providers.dart`
- Checkout action: `apps/mobile/lib/features/giving/application/giving_checkout_actions.dart`
  (creates the Checkout session, opens it, refreshes history only when it
  opened, and hands the Checkout return to confirmation polling)
- Confirmation polling: `apps/mobile/lib/features/giving/application/giving_confirmation_polling.dart`
- Statement export action: `apps/mobile/lib/features/giving/application/giving_statement_actions.dart`
  (fetches the export, shares its PDF, and deletes statement PDFs)
- Statement cleanup: `apps/mobile/lib/features/giving/application/giving_statement_cleanup.dart`
  (deletes statement PDFs when the App's account changes)
- Statement files: `apps/mobile/lib/features/giving/data/annual_statement_file_service.dart`
- Checkout card: `apps/mobile/lib/features/giving/presentation/widgets/giving_checkout_card.dart`
- History page: `apps/mobile/lib/features/giving/presentation/giving_history_page.dart`
- Annual statements: `apps/mobile/lib/features/giving/presentation/annual_statements_page.dart`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/giving.ts`
- Backend module: `backend/src/modules/giving/`
- Admin Web page: `apps/admin_web/src/features/giving/pages/GivingPage.vue`
- Admin API helper: `apps/admin_web/src/core/api/giving.ts`

## SDK Rules

- Giving is donation/payment processing, not digital in-app purchase.
- Member giving history requires `MemberSession`. `memberGivingOverviewProvider`
  reads it from `currentMemberProvider`, so a member never sees the guest view
  while the session is restoring. The giving and annual statement pages show
  the guest view when the overview is null and do not read the session.
  When the overview fails, both show `GivingOverviewErrorCard`: the session
  restore error when the restore failed, otherwise the giving load error,
  with a retry through `retryAfterSessionError` (see `auth.md`).
- `activeGivingFundsProvider` is an autoDispose provider that follows
  `currentMemberProvider`: it waits for session restore, refetches only when
  the member or token changes (not on profile edits), and is dropped when no
  checkout card shows it. `GET /member/giving/funds` is member-only, so a
  guest gets an empty list without a request; guests see a sign-in card
  instead of checkout. When the funds fail to load, the card shows the error
  with a retry through `retryAfterSessionError`.
- The checkout and statement actions report unexpected failures with
  `reportUnlessExpected` and rethrow them for the screen to show. A report
  names only the step: no amount, fund, donor or statement year, and a file
  error loses its path, which names the statement year.
- While `features.givingEnabled` is off the backend refuses a new checkout
  with `feature_disabled`: `GivingCheckoutActions.startCheckout` refreshes
  the public settings, so the Mine giving entry goes away, and the checkout
  card says the feature is turned off ([Errors](errors.md)). History,
  statements and confirmation polling keep working.
- `GivingCheckoutActions.startCheckout` resolves the member when they tap,
  with `requireCurrentMember`; a guest gets `MemberSignInRequired` without a
  request. The checkout request carries no donor name or email: the backend
  takes both from the signed-in member's canonical profile, and the email is
  Stripe's receipt address. The request schema is strict, so a client that
  sends donor fields gets a `400`.
- `GivingStatementActions.fetchExport` resolves the member with
  `requireCurrentMember`; the export is shown only in the sheet that asked
  for it. An export that arrives after another member signed in, or nobody
  is, fails with `MemberSignInRequired`, and an open sheet closes when the
  account changes. The annual statements page runs one export at a time: while one
  loads or its sheet shows, the other statements' previews are disabled,
  so two exports never run together or stack their sheets.
- Annual statement PDF generation and sharing must be explicit user actions.
- The PDF leaves the App only through the system share sheet, which can also
  save it (Files on iOS). The App does not open it in another app: the
  platforms do not open a `file:` link to its private directory.
- Statement PDFs live only in the App's temporary directory. Sharing deletes
  its file when the share sheet returns. On Android share_plus shares a copy
  of its own in `share_plus/` there, which stays because the receiving app
  may still be reading it. Writing a new PDF deletes every earlier statement
  PDF, that copy included.
- `givingStatementCleanupProvider`, which `WalkWithApp` listens to, deletes
  them all when `localAccountKeyProvider` settles on another account, however
  the member's session ended (sign-out, a rejected token, a password reset,
  another member signing in), and when the App starts as a guest. A share
  under way during the change deletes them again when it ends. An unexpected
  failure is reported without the file path, and the next export or account
  change tries again.
- Annual statement exports come from the backend statement service's exact,
  unpaginated confirmed-gift query. A `statement_stale` response requires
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
- `fetchMemberOverview` follows `nextCursor` through every page of this year's
  gifts and of the annual statements (`readEveryListPage`,
  `apps/mobile/lib/core/api/list_pages.dart`). The totals shown are the
  backend's `summary`, never a sum of loaded rows; a page that fails fails the
  overview, so a partial history is never shown as the whole one.
- The admin transaction, statement and provider event lists load further pages
  on request; their totals come from the backend too. The CSV export holds
  every gift the filters match, whatever is loaded on the page.
- In the admin finance view, `donorName`/`donorEmail` are the donor of
  record, taken from the member when the checkout was created; Stripe never
  changes them. `billingName`/`billingEmail` are the payer Stripe Checkout
  reported (null until it does), for reconciliation only; the admin
  transaction drawer shows both. The App's `GivingTransactionDto` and
  `GivingSummaryDto` parse the member view and require every field.
- Partial refunds remain confirmed gifts with a cumulative refund amount,
  which an older event arriving late never lowers; full
  refunds move to `refunded`. Both require backend finance review.
- The admin marks a gift reviewed with the `reviewKey` it was shown, never one
  built by the client; `giving_review_outdated` means reload and look again.
- Active giving funds come from the backend; clients must not hardcode fund ids.
- Fund allocation is chosen before checkout and confirmed by the backend webhook flow.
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
- Mobile checkout must load active funds through `GET /member/giving/funds` and
  submit both `category` and `fundId` to `/member/giving/checkout-sessions`.
- Mobile financial JSON is parsed by strict DTOs under `data/dto`; malformed
  identities, amounts, states, dates, envelopes, or checkout URLs must fail the
  repository request instead of becoming zero-value domain records.
- Annual statement `status` is the `GivingStatementStatus` enum. The App offers
  a statement export only when the backend's `downloadAvailable` is true; it
  does not derive that from the status. A missing `downloadAvailable` fails.
- Fund `status` (`GivingFundStatus`) and transaction `status`
  (`GivingTransactionStatus`) are enums from `giving.ts`. The active-fund read
  fails when any returned fund is not `active`, and the history card labels
  every transaction status with no unknown fallback.
- Mobile checkout amounts are converted to integer cents without floating-point
  rounding and must stay within the shared request range of USD 1.00 through
  USD 100,000.00.
- The `checkout=success` deep link means the hosted Checkout flow finished, not
  that the gift is confirmed. The history page shows the return, hands it to
  `GivingCheckoutActions.handleCheckoutReturn`, and clears the one-time route
  value at once. `GivingConfirmationPolling` (application layer, kept for the
  App session) owns the refresh rules: opening Checkout records the session's
  `transactionId` and the member who gave it; any return refreshes canonical
  history; a finished return then reads the overview again 5, 15 and 30
  seconds later and stops as soon as that transaction is no longer pending,
  that member is no longer the one signed in (sign-out or a switch to another
  account, whose overview it never reads for the gift), or the three reads
  ran out. Leaving the page does not stop it; opening another Checkout does.
  Without a recorded transaction (the App restarted while Checkout was open)
  it stops once no gift of the member signed in at its first read is
  pending.
- The transaction overview and statement list are independent authenticated
  reads and may run concurrently; either request failing keeps the overview in
  an error state.
- `MockGivingRepository` is allowed only behind `AppConfig.useMockRemoteData`.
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
