# Finder Financial Architecture

Status: approved target architecture; foundational implementation is being introduced in controlled phases.

## Product decisions
- External wallets are optional user-owned wallets for portfolio viewing and, after explicit user choice, service payments.
- A connected address never grants Finder authority to spend. Every external payment requires a separate wallet-side signature/confirmation.
- Finder Balance is an internal accounting balance for paying Finder services only.
- Partner Balance is a separate payable ledger for service owners and other eligible partners.
- Users manually choose the payment source for every checkout. No automatic wallet selection or silent debit.
- Refunds default to the original payment rail where supported; an alternative route requires explicit user agreement.
- Currency handling is multi-currency. Every ledger posting retains transaction currency and amount; FX snapshots are stored separately. A base/reporting currency is selected after legal and provider review.
- Partner payout methods are extensible: bank transfer, crypto, provider-managed. Minimum payout thresholds are configurable per partner and currency.

## Financial boundaries
1. External wallet addresses and public portfolio snapshots are not Finder liabilities and are not spendable Finder Balance.
2. Finder Balance is represented by user-available and user-reserved ledger accounts. The client cannot edit balances.
3. Partner earnings are represented by partner-pending and partner-available accounts. Partner funds never merge with user balances.
4. System clearing, provider clearing, revenue, fee, and refund accounts are separate.
5. The existing partner_application_payments Stars flow remains unchanged during the foundation phase. It will be migrated to the common payment lifecycle only after parity tests and a controlled cutover.

## Ledger invariants
- Double-entry: every posted transaction balances per currency.
- Append-only: posted ledger entries cannot be updated or deleted.
- Corrections use compensating transactions; history is never rewritten.
- Idempotency keys prevent duplicate intents and ledger operations.
- Provider events are deduplicated by provider and provider event ID.
- Amounts use exact PostgreSQL numeric(38,18), never floating-point arithmetic.
- Currency is explicit on every account and ledger entry.
- Client UI never creates or posts ledger entries. Trusted server-side functions are the only writers.
- Financial tables have RLS enabled and no anon/authenticated table privileges; access is through trusted server-side workflows.

## Core entities
- financial_accounts: user, partner, and system accounts, separated by type and currency.
- financial_transactions: transaction headers and idempotency.
- financial_ledger_entries: debit/credit entries with per-currency balancing.
- financial_account_balances: service-role-only balance projection.
- payment_intents: checkout and top-up requests.
- payment_provider_transactions: provider attempts and confirmations.
- payment_provider_events: deduplicated webhook inbox.
- financial_refunds: refund lifecycle.
- partner_accruals: pending/available/paid partner earnings.
- partner_payout_requests and partner_payout_settings: payout workflow, thresholds, and methods.
- financial_exchange_rates: timestamped FX snapshots.

## Phased rollout
1. Financial data foundation and invariant tests. No live top-ups, internal spending, or partner payouts.
2. Server-side balance read APIs and test-mode operations; validate reversals, idempotency, and reconciliation.
3. Payment adapters and checkout (Telegram Stars, TON Connect, USDT/TRON, then additional providers). Every checkout requires manual source selection.
4. Partner accruals, holds, refunds, and manually approved payouts.
5. Cabinet and wallet UI integration, finance reporting, and reconciliation automation.

## Phase 2 implementation: sandbox balance and checkout
- `financial-core` Edge Function v3 initializes a RUB account pair and a separate FTEST account pair after Telegram initData validation.
- `FTEST` is a test-only currency. It is not RUB, has no exchange rate, cannot be used by live payment providers, and must never be shown as withdrawable or as real monetary value.
- Sandbox top-ups create a paid test payment intent and a balanced ledger transaction. Each top-up is capped at 1,000.00 FTEST, with a 10,000 FTEST / 24-hour issuance ceiling and 20 operations per 24 hours per Telegram account.
- Sandbox checkout intents expire after 15 minutes. Payment requires explicit `finder_balance` selection and sufficient FTEST available balance; posting debits the user liability and credits a sandbox-only revenue account.
- Idempotency is enforced for top-ups, checkout creation, and checkout payment. Repeated payment requests return the original financial transaction instead of spending twice.
- All four privileged database functions are `SECURITY DEFINER`, have a fixed empty search path, validate the JWT role as `service_role`, and have EXECUTE revoked from PUBLIC, anon, and authenticated. Only the trusted Edge Function uses them.
- The API actions are `summary`, `history`, `sandbox_topup`, `sandbox_checkout_create`, and `sandbox_checkout_pay`. Amounts are decimal strings in the Edge Function; no client-supplied Telegram ID is trusted.
- This is backend test infrastructure only. It does not activate real RUB deposits, Stars, TON, TRON, provider settlement, or live service purchases.

## Phase 1 non-goals
- No custody of private keys or seed phrases.
- No automatic external-wallet spending.
- No real-money internal top-ups or withdrawals yet.
- No partner payout execution yet.
- No modification to the existing TON Connect module or existing Stars checkout flow.
