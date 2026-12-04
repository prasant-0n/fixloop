# FixLoop R1 MVP Entity-Relationship Design & Database Standards

## 1. Core Transactional ERD (R1)

```mermaid
erDiagram
    users ||--o{ user_addresses : "owns"
    users ||--o| technician_profiles : "has"
    users ||--o{ organization_members : "belongs_to"
    organizations ||--o{ organization_members : "employs"
    organizations ||--o{ provider_services : "offers"
    technician_profiles ||--o{ technician_skills : "possesses"
    technician_profiles ||--o{ technician_working_schedules : "defines"
    technician_profiles ||--o{ technician_availability_exceptions : "blocks"

    users ||--o{ repair_requests : "submits"
    service_categories ||--o{ services : "groups"
    services ||--o{ repair_requests : "categorizes"
    user_addresses ||--o{ repair_requests : "located_at"

    repair_requests ||--o{ matching_runs : "evaluates"
    matching_runs ||--o{ matching_candidates : "produces"
    repair_requests ||--o{ quotations : "receives"
    quotations ||--o{ quotation_items : "itemizes"

    quotations |o--o| bookings : "converts_to"
    repair_requests |o--o{ bookings : "originates"
    technician_profiles ||--o{ bookings : "assigned_to"
    organizations |o--o{ bookings : "contracted_by"
    bookings ||--o{ change_orders : "extends"
    bookings ||--o{ booking_events : "audits"
    bookings ||--o| booking_warranty_snapshots : "locks_terms"
    bookings ||--o{ service_evidence : "documents"
    bookings ||--o| reviews : "rated_by"
    bookings ||--o{ disputes : "contested_via"
```

## 2. Normalized R1 MVP Schema Inventory (64 Tables)

- **IAM & Governance (10):** `users`, `user_profiles`, `user_sessions`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `auth_tokens`, `login_events`, `consent_records`
- **Customers, Files & Config (6):** `user_addresses`, `file_objects`, `idempotency_keys`, `data_export_jobs`, `system_settings`, `feature_flags`
- **Organizations & Technicians (12):** `organizations`, `organization_members`, `organization_invitations`, `organization_verification_documents`, `provider_service_areas`, `technician_profiles`, `technician_skills`, `technician_documents`, `technician_verification_reviews`, `technician_service_areas`, `technician_working_schedules`, `technician_availability_exceptions`
- **Catalogue & Policies (5):** `service_categories`, `services`, `service_skills`, `provider_services`, `system_policies`
- **Requests, Matching & Quotations (8):** `repair_requests`, `repair_request_attachments`, `matching_runs`, `matching_candidates`, `quotations`, `quotation_items`, `change_orders`, `change_order_items`
- **Bookings, Execution & Warranties (8):** `bookings`, `booking_assignments`, `booking_events`, `booking_reschedule_requests`, `booking_cancellation_records`, `no_show_records`, `service_evidence`, `booking_warranty_snapshots`
- **Notifications, Outbox, Trust & Audit (15):** `outbox_events`, `processed_events`, `notifications`, `notification_templates`, `notification_preferences`, `notification_deliveries`, `reviews`, `disputes`, `dispute_evidence`, `dispute_events`, `support_tickets`, `support_ticket_messages`, `user_reports`, `user_blocks`, `audit_logs`

## 3. PostgreSQL Concurrency, Money & Time Rules

- **Temporal Exclusion (`btree_gist`):** `EXCLUDE USING gist (assigned_technician_id WITH =, tstzrange(scheduled_start_at, scheduled_end_at, '[)') WITH &&) WHERE (assigned_technician_id IS NOT NULL AND status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'))`.
- **Canonical Lock Order:** `(1) repair_request -> (2) quotation -> (3) technician_profile -> (4) booking`.
- **Money:** `numeric(12,2) NOT NULL` + `currency char(3) NOT NULL DEFAULT 'INR'` + `decimal.js` arithmetic only.
- **Time:** `timestamptz NOT NULL DEFAULT now()` + explicit `service_timezone varchar(64) NOT NULL DEFAULT 'Asia/Kolkata'`.
- **Pool & Timeouts:** Max 20 connections/process, `statement_timeout = 10000ms`, `idle_in_transaction_session_timeout = 15000ms`.
