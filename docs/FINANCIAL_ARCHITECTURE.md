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

## Future ecosystem currency and crypto conversion

The product target is broader than a RUB-only service balance. Finder is intended to support a closed-loop internal account unit (working name: Finder Units; final name, denomination, and legal classification are not yet approved). This is an accounting unit inside Finder, not automatically a stablecoin, token, deposit, or redeemable e-money claim.

### User experience target
- Users can link multiple external wallets and see their assets without transferring control of those wallets to Finder.
- A user may explicitly choose an eligible asset and network, request a conversion quote, review the rate, network fee, Finder fee, minimum/maximum, final credited amount, and expiry, then confirm the operation in the wallet/provider.
- Only a settled and reconciled incoming payment can credit internal units. A connected/read-only wallet address alone never authorizes a debit or creates a balance.
- The resulting Finder Units can be spent inside the ecosystem on eligible services and future features. Peer-to-peer transfers, cash-out, yield, lending, and external tokenization are separate product/legal decisions and remain out of scope until expressly approved.
- Every conversion is opt-in. No background swaps, automatic wallet selection, or hidden conversion.

### Conversion lifecycle
1. Create a short-lived quote with source asset, network, destination internal unit, rate source/time, spread, all fees, expected net amount, min/max, and expiry.
2. Create a conversion order tied to the quote, the user's Telegram identity, a unique idempotency key, and a provider/on-chain payment reference.
3. Display a payment instruction or open the user's wallet/provider for explicit signature. Never ask for a seed phrase or private key.
4. Track pending, detected, confirming, confirmed, credited, expired, underpaid, overpaid, failed, and refunded states. Confirmation thresholds are network- and asset-specific.
5. Verify provider webhooks or chain/indexer observations server-side; deduplicate events and reconcile the actual received amount before posting.
6. Post an atomic, balanced multi-currency ledger transaction: incoming asset clearing, conversion/FX clearing, disclosed fees, and the user's Finder Unit liability. Credit only the net amount actually supported by settlement.
7. Keep immutable quote, rate, provider event, transaction, and reconciliation references. Corrections use compensating entries, never edits to posted ledger history.

### Extensible data model target
- financial_currencies / unit registry: code, precision, display metadata, accounting class, activation status, and legal/product flags.
- financial_assets: chain, contract/mint or native-asset identifier, canonical asset ID, decimals, and supported status.
- financial_conversion_quotes: source asset/network, target unit, source amount, rate snapshot, spread, fees, expected net credit, expiry, provider, and quote status.
- financial_conversion_orders: owner, quote, source/destination amounts, payment reference, lifecycle status, idempotency key, and settlement timestamps.
- financial_chain_deposits or provider-neutral settlement records: observed transfer/event identifiers, confirmations, actual amount, and reconciliation state.
- Provider adapters and webhook inbox remain isolated from the ledger. A provider adapter may be replaced without changing account balances or historical transactions.

### Financial and operational controls
- Use canonical asset identifiers, never ticker symbols alone; token contract/mint and network are part of the asset identity.
- Store decimal amounts as PostgreSQL numeric, not JavaScript floating-point values. Keep raw chain units and decimals for audit.
- Quote rates must be timestamped and attributable to a source. The quote is immutable after acceptance.
- Handle underpayment, overpayment, late payment, wrong network, wrong asset, chain reorg, provider dispute, and refund as explicit states/workflows; never silently credit an estimate.
- Maintain per-asset and per-currency clearing accounts, exposure limits, provider limits, velocity limits, reconciliation reports, and an emergency pause switch.
- Wallet connections are identity/address associations only. Signing authority, settlement custody, and Finder ledger accounting are distinct capabilities.

### Rollout gates
- Phase A: Finder Balance UI and ledger history; sandbox stays visibly separate and is not presented as money.
- Phase B: approve the internal unit's business meaning, denomination, issuance/redemption policy, permitted uses, fees, and user terms.
- Phase C: legal and provider review for the actual operating model and jurisdictions, including licensing, AML/KYC, sanctions screening, consumer disclosures, tax/accounting treatment, and safeguarding/segregation where applicable.
- Phase D: implement one provider/network end-to-end in a controlled pilot with test vectors, webhook replay tests, settlement reconciliation, refund tests, and operational limits.
- Phase E: add networks/assets and additional ecosystem uses through adapters and explicit feature flags.

No real crypto-to-Finder-Unit conversion is enabled by this document or by the current sandbox implementation. The conversion feature remains disabled until its legal, provider, settlement, and accounting gates are satisfied.
