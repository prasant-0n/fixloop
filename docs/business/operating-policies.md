# FixLoop Marketplace Operating Policies (Versioned Registry)

**Status:** Approved Baseline (Version `v1.0-pilot`)  
**Storage:** Persisted in `system_policies` and stamped (`policy_version_id`) onto every `repair_request`, `quotation`, and `booking` at creation so policy changes never retroactively alter active agreements.

## Policy Parameter Baseline (Sec 23.2)

| Policy Key                          | Pilot Value                           | Governance Rule                                                                                 |
| ----------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `opportunity_delivery_strategy`     | `RANKED_BATCH_BROADCAST`              | Send to top 10 deterministic candidates; auto-expand batch if `< 2` responses in `ttl / 2`      |
| `opportunity_response_ttl_hours`    | `24` (`2` for urgent)                 | Unanswered opportunities expire with `OPPORTUNITY_EXPIRED_NO_RESPONSE`                          |
| `max_active_quotes_per_request`     | `5`                                   | Caps customer decision fatigue while ensuring price comparison                                  |
| `max_open_quotes_per_technician`    | `10`                                  | Prevents lead hoarding by inactive/overloaded pros                                              |
| `quotation_default_validity_hours`  | `48`                                  | Expired quotes transition to `EXPIRED` and cannot be accepted                                   |
| `booking_acceptance_ttl_minutes`    | `120`                                 | Applies to `PENDING_ACCEPTANCE` (fixed-price or provider staff assignment)                      |
| `rematch_on_rejection_or_timeout`   | `true` (max `2` waves)                | Returns request to `MATCHING` if provider withdraws or acceptance expires                       |
| `free_cancellation_cutoff_hours`    | `4`                                   | Cancellations `< 4h` before `scheduled_start_at` record late-cancel reason & reliability strike |
| `reschedule_max_count_per_booking`  | `2` per actor                         | Requires mutual approval and `btree_gist` slot revalidation                                     |
| `no_show_grace_minutes`             | `30`                                  | Tech/Customer no-show creates `no_show_records` with evidence for Ops review                    |
| `completion_auto_confirm_hours`     | `72`                                  | `COMPLETION_PENDING` auto-transitions to `COMPLETED` unless customer opens dispute              |
| `additional_work_approval_required` | `true`                                | Extra scope requires `change_orders` row with explicit Customer `APPROVED` event                |
| `default_warranty_days`             | `30` (workmanship) / `0` (inspection) | Snapshotted immutably into `booking_warranty_snapshots` at booking confirmation                 |
| `low_supply_fallback_hours`         | `6`                                   | If 0 quotes after 6h, notify customer with reschedule/broaden-window options                    |
| `admin_manual_override_rule`        | `REASON_REQUIRED`                     | Overrides require explicit permission + `>=10` char reason + `audit_logs` before/after          |
