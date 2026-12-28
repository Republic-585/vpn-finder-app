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

## Phase 1 non-goals
- No custody of private keys or seed phrases.
- No automatic external-wallet spending.
- No real-money internal top-ups or withdrawals yet.
- No partner payout execution yet.
- No modification to the existing TON Connect module or existing Stars checkout flow.
