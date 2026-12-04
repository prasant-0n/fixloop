# FixLoop Marketplace Operating Model & Pilot Scope (Gate A)

**Status:** Approved Baseline (ADR-016)  
**Operating Model:** Controlled Hybrid (Open Quotation Model A + Provider-Managed Dispatch Model C)

## 1. Selected Operating Model Rules

1. **Supply Participants:**
   - **Independent Technicians:** Register individually, complete KYC verification, manage personal skills/service areas/schedules, receive matched repair opportunities, and submit quotations directly (`provider_org_id = NULL`, `assigned_technician_id = self`).
   - **Service Provider Organizations:** Register as a business entity (`organizations`), verify business documents, invite/manage staff technicians (`organization_members`), configure org offerings & coverage (`provider_services`, `provider_service_areas`), submit quotations on behalf of the business (`provider_org_id != NULL`), and assign eligible staff technicians (`assigned_technician_id`) to confirmed bookings.
2. **Contracting & Accountability:**
   - Every `booking` explicitly separates `provider_org_id` (contracting business, nullable for independents) from `assigned_technician_id` (performing technician).
   - Provider Organizations remain accountable under platform policy for staff attendance, workmanship, and service continuity (if a staff technician leaves or is suspended, the Provider Manager must reassign an eligible verified technician or trigger controlled Ops reassignment).
3. **Platform Authority:**
   - FixLoop enforces the canonical state machines, `btree_gist` concurrency locks, cancellation/no-show policies, warranty snapshots, and immutable audit logs across both paths.

## 2. Initial Pilot Scope (Data-Driven via DB Seed — Never Hardcoded)

- **Geography:** Single Indian metro pilot cluster (default seed: Bengaluru Metro PIN cluster, configurable via `service_categories`, `technician_service_areas`, and `provider_service_areas`).
- **Initial 4 Service Categories:**
  1. Home Electrical
  2. Plumbing
  3. AC & HVAC Repair
  4. Home Appliance Repair (Washing Machine, Refrigerator, Microwave)
- **Language & Currency:** English (`en-IN`), INR (`numeric(12,2)`), `Asia/Kolkata` (`IST`).
- **Initial Supply Readiness Target:** 20–50 verified independent technicians and 3–5 verified provider organizations prior to opening broad customer demand.
