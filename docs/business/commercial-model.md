# FixLoop Future Commercial Model (R3 Planning Reference — Sec 24)

**Status:** Deferred to Release 3 (P2) — **NO live payment processing, card storage, payouts, or commissions in R1 MVP.**

## Commercial Models Under Evaluation (Pre-R3 Decision)

1. **Completed-Booking Commission:** Configurable percentage fee (`platform_commissions` versioned per category/tier) deducted upon verified job completion.
2. **Provider Subscription / SaaS Operations Plan:** Monthly fee for Service Provider Organizations using multi-staff dispatch, branch management, and analytics.
3. **Hybrid Model:** Zero listing fee + modest completed-booking commission for marketplace leads + optional SaaS tier for provider internal jobs.

## Non-Negotiable Engineering Guardrails When R3 Is Enabled

- **No Hardcoded Commission Rates:** Use versioned policy configuration stamped at booking creation.
- **Double-Entry Financial Ledger First:** Deploy `financial_ledger_accounts`, `financial_ledger_transactions`, `financial_ledger_entries`, and `financial_adjustments` (append-only, balanced debit=credit, reversing entries for corrections) before enabling provider balances or payouts.
- **Strict PCI Boundaries:** Never store card numbers, CVV, or bank credentials; integrate a compliant Indian payment gateway with HMAC webhook signature verification and idempotent webhook ingestion.
- **Metric Separation:** Quoted estimate value != Collected cash != Recognized platform revenue != Provider payable.
