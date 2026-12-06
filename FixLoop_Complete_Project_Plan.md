# FixLoop — Complete Industry-Standard Project & Engineering Execution Plan

**Document Type:** Master Project Execution Plan (PMP / Software Architecture / Delivery Blueprint)  
**Source Baseline:** [FixLoop_Product_Requirements_and_Engineering_Specification.md](./FixLoop_Product_Requirements_and_Engineering_Specification.md) (Version 2.0, dated 4 December 2026)  
**Plan Version:** 1.0  
**Status:** Ready for Gate A & Gate B Formal Sign-Off  
**Target Market:** India (Pilot Launch: 1 City, 3–5 Service Categories, English, INR)  
**Architecture Style:** Modular Monolith (`pnpm` Monorepo) — Zero-Cost, Local-First Infrastructure  
**Governing Industry Standards:**

- **Project & Delivery Governance:** PMI PMBOK Hybrid Agile, Stage-Gate Control (Gates A–D), IEEE/ISO/IEC 12207 Lifecycle Processes, Conventional Commits & Semantic Versioning
- **Requirements & Traceability:** ISO/IEC/IEEE 29148 (RTM), MoSCoW / P0–P2 Prioritization
- **Architecture & Domain Modeling:** C4 Model (Context, Container, Component), Domain-Driven Design (Bounded Contexts, Transactional Outbox), MADR (Architecture Decision Records)
- **API & Data Standards:** OpenAPI 3.1 (Contract-First via Zod), ISO 4217 (`INR`), ISO 8601 UTC (`timestamptz`) + IANA Time Zones (`Asia/Kolkata`), PostgreSQL ACID + `btree_gist` Concurrency Safety
- **Security & Privacy:** OWASP ASVS Level 2, STRIDE Threat Modeling, Least-Privilege RBAC + Tenant (`organization_id`) Isolation, India DPDPA 2023 Engineering Readiness
- **Quality, Accessibility & Reliability:** Testing Pyramid + Risk-Based Coverage, WCAG 2.2 AA, Twelve-Factor App, SRE Observability & Verified Backup/Restore (RPO/RTO)

---

## 1. Executive Summary & Strategic Framing

### 1.1 Purpose of This Plan

The baseline specification (`FixLoop_Product_Requirements_and_Engineering_Specification.md`, v2.0) establishes an ambitious, well-governed vision for **FixLoop**, a local repair-services marketplace and service-operations platform. However, v2.0 is explicitly marked as a **proposed baseline with open business and technical decisions** across 37 sections, ~80+ candidate database tables, and 17 phases.

This execution plan converts that specification into a **concrete, conflict-free, industry-standard engineering and delivery blueprint** so that implementation proceeds in disciplined vertical slices without scope explosion, concurrency bugs, or cross-tenant security vulnerabilities.

### 1.2 Core Engineering & Product Strategy

1. **Strict Release Partitioning (MVP vs. Maturity vs. Expansion):**
   - **Release 1 (R1 — MVP):** End-to-end verifiable marketplace loop — Auth/RBAC, Customer/Technician/Provider onboarding & verification, Service catalogue & PIN-code coverage, Availability & scheduling, Repair requests & deterministic matching, Versioned quotations, Atomic concurrency-safe bookings, Job execution & evidence, Warranty snapshots, In-app notifications (Transactional Outbox + BullMQ), Basic support/disputes, Admin queues & Audit logs.
   - **Release 2 (R2 — Operational Maturity):** Real-time Socket.IO messaging, Full warranty claim & rework lifecycle, Parts/materials tracking, Operational control center SLA queues & funnel analytics, Email/SMS adapters, Urgent service rules.
   - **Release 3 (R3 — Commercial & Ecosystem Expansion):** Payment gateway + Immutable double-entry financial ledger + Commission/payouts, Resource/equipment sharing bounded context, PWA/mobile/regional i18n.
2. **Zero-Cost, Local-First Mandate:** Every R1 capability runs deterministically inside a local Docker Compose environment (PostgreSQL + Valkey + Mailpit + local disk storage behind clean ports/adapters) with zero mandatory paid third-party SaaS dependencies.
3. **Correctness Over Breadth:** Per Section 21 of the baseline specification, FixLoop is judged on transactional data integrity, zero double-booking, airtight tenant isolation, complete state-machine auditability, and reproducible automated tests—not framework proliferation.

---

## 2. Specification Audit, Gap Resolution & Binding Decisions (Phase 0)

A line-by-line review of the v2.0 baseline specification uncovered **10 structural ambiguities, overlaps, or unmade decisions** that would cause rework if left open during implementation. Below is the binding engineering resolution for each, to be ratified at **Gate A / Gate B**.

### 2.1 Gap Resolution Matrix

| ID       | Baseline Spec Reference                  | Identified Gap / Tension                                                                                                                                                                                                                                               | Binding Plan Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Target ADR |
| -------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **G-01** | Sec 23.1 (Marketplace Operating Model)   | Presents Models A (Open Quote), B (Managed Dispatch), C (Provider-led), and recommends "Controlled Hybrid (A+C)" without finalizing schema impact.                                                                                                                     | **Adopt Controlled Hybrid (A+C):** Independent verified technicians and verified Provider Organizations both receive matched repair requests. Provider Organizations contract on behalf of their organization (`provider_org_id`) and assign an eligible staff technician (`assigned_technician_id`). Independent technicians act as both contractor (`provider_org_id = NULL`) and `assigned_technician_id`.                                                                                                                                                                                                                                                                                                                     | ADR-016    |
| **G-02** | Sec 4.2, 4.3, 5.1, 5.3 vs. Sec 12.7–12.8 | **Workflow Contradiction:** Sec 4.2/5.1 states Customer accepts quote → `BOOKING_CREATED`, while Sec 4.3 states system creates `PENDING_ACCEPTANCE` booking → Technician accepts → `CONFIRMED`. Why must a technician accept a booking right after submitting a quote? | **Unify Two Deterministic Booking Paths:**<br>1. **Quote-Led Path:** Quotation carries optional `proposed_start_at`/`proposed_end_at`. When Customer accepts (`POST /quotations/:id/accept`), for an **Independent Technician** the booking is created directly in `CONFIRMED` inside the same ACID transaction (if slot still valid) OR `PENDING_ACCEPTANCE` if the booking came from a **Provider Organization** (pending manager assignment of a specific staff technician) or required final slot re-confirmation.<br>2. **Fixed-Price Direct Path:** Customer requests a fixed-price service via `POST /bookings` → creates `PENDING_ACCEPTANCE` → Technician/Provider confirms (`POST /bookings/:id/accept`) → `CONFIRMED`. | ADR-017    |
| **G-03** | Sec 5.5 vs. Sec 25.1–25.3                | **Overlapping State Models:** Account status (`PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`...) overlaps with Customer/Technician/Provider lifecycle states (`REGISTERED`, `ONBOARDING`, `VERIFICATION_PENDING`, `ACTIVE`...).                                         | **Enforce 4 Orthogonal State Dimensions:**<br>1. `users.account_status` (Security/Auth access)<br>2. `technician_profiles.verification_status` / `organizations.verification_status` (KYC/credential review)<br>3. `technician_profiles.onboarding_stage` / `organizations.lifecycle_status` (Setup progress)<br>4. `technician_profiles.availability_status` (Accepting work or paused). Never collapse these into one column.                                                                                                                                                                                                                                                                                                   | ADR-018    |
| **G-04** | Sec 8.2, ADR-005 vs. Sec 26.1            | **Frontend Stack Ambiguity:** "React/Next.js — Next.js if SSR/routing justifies it" vs. Sec 26.1 requiring SEO-friendly public discovery pages.                                                                                                                        | **Standardize on Next.js (App Router, TypeScript):** Use React Server Components (RSC) + SSR/ISR for public SEO discovery (`(public)` route group) and Client Components + TanStack Query for authenticated dashboards (`(customer)`, `(technician)`, `(provider)`, `(admin)` route groups) in one unified `apps/web` deployable.                                                                                                                                                                                                                                                                                                                                                                                                 | ADR-005    |
| **G-05** | Sec 11.1 (Cache/Queue Service)           | Flags Redis license change (RSALv2/SSPLv2) without picking an open-source distribution.                                                                                                                                                                                | **Standardize on Valkey 8 (BSD-3-Clause):** Drop-in wire-compatible with `ioredis` and BullMQ, eliminating commercial licensing risk while keeping Redis API compatibility.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | ADR-008    |
| **G-06** | Sec 6.2 & Sec 31.1                       | Lists ~80+ candidate tables across P0/P1/P2 without isolating the MVP physical schema.                                                                                                                                                                                 | **Partition Physical Migrations by Release:** Build **64 normalized tables for R1 MVP** (after consolidating auth tokens, user profiles, job updates, and quotation versioning); isolate R2 tables (Materials, Full Warranty Claims, Chat, Search Funnel, Ops SLA/Incidents, Org Branches) and R3 tables (Financial Ledger, Payments, Resource Sharing) into later Drizzle migration phases while adding non-breaking extension columns (`currency`, `policy_version_id`) to R1 tables.                                                                                                                                                                                                                                           | ADR-002    |
| **G-07** | Sec 3.11, 5.6 (#4, #5), 13.2 (#7, #8)    | Mandates zero double-booking under concurrency without specifying the exact PostgreSQL mechanism.                                                                                                                                                                      | **PostgreSQL `btree_gist` Exclusion Constraint + Transactional Locking:** Enable `btree_gist` and enforce `EXCLUDE USING gist (assigned_technician_id WITH =, tstzrange(scheduled_start_at, scheduled_end_at, '[)') WITH &&) WHERE (status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING'))` on `bookings`, combined with deterministic row locking (`SELECT ... FOR UPDATE`) during booking creation/assignment.                                                                                                                                                                                                                                                                                                           | ADR-019    |
| **G-08** | Sec 7.5, 12, 29.1                        | Requires OpenAPI 3.x + Zod validation + typed frontend client, risking drift if maintained manually.                                                                                                                                                                   | **Contract-First Single Source of Truth:** Define Zod schemas + OpenAPI metadata in `packages/contracts` using `@asteasolutions/zod-to-openapi`. Auto-generate `docs/api/openapi.yaml`, runtime Express validation middleware, React Hook Form resolvers, and typed `openapi-fetch` client from one package.                                                                                                                                                                                                                                                                                                                                                                                                                      | ADR-013    |
| **G-09** | Sec 9.3, 11.3, 23.4                      | Requires private local upload storage + malware scanning "where feasible" without specifying exact implementation.                                                                                                                                                     | **Port/Adapter Storage + Magic-Byte Verification:** Implement `StoragePort` (`LocalDiskStorageAdapter` writing UUID filenames to non-webroot `/var/lib/fixloop/uploads`). Enforce size limits, extension allowlist, magic-byte inspection (`file-type`), SHA-256 checksums, and authenticated short-lived download authorization. Add optional ClamAV Docker Compose service under `--profile security`.                                                                                                                                                                                                                                                                                                                          | ADR-010    |
| **G-10** | Sec 23.2, 24.1                           | Demands configurable, versioned marketplace policies (deadlines, cancellation windows, max active offers) without defining storage.                                                                                                                                    | **Versioned Policy Registry (`system_policies`):** Store JSON-schema-validated operational policy versions in PostgreSQL; stamp every `repair_request`, `quotation`, and `booking` with `policy_version_id` at creation so in-flight bookings are never retroactively broken by admin rule updates.                                                                                                                                                                                                                                                                                                                                                                                                                               | ADR-016    |

### 2.2 Master Architecture Decision Record (ADR) Register

All ADRs must follow MADR format in `docs/architecture/adr/` (Context, Options Considered, Decision, Consequences, Security Impact, Date) and be approved at **Gate B**:

| ADR ID      | Decision Area                                   | Approved Direction                                                                                                                                              | Status                   |
| ----------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **ADR-001** | System Architecture                             | Modular Monolith (`apps/api` with strict domain module boundaries)                                                                                              | Proposed → Ratify Gate B |
| **ADR-002** | Primary Database                                | PostgreSQL 16+ (authoritative ACID system of record; R1/R2/R3 migration separation)                                                                             | Proposed → Ratify Gate B |
| **ADR-003** | Data Access / ORM                               | Drizzle ORM + explicit SQL for `btree_gist` constraints, CTEs, and `SKIP LOCKED`                                                                                | Proposed → Ratify Gate B |
| **ADR-004** | Backend Runtime & Framework                     | Node.js 22 LTS + Express 5 (or Express 4 + async wrapper) + TypeScript strict mode                                                                              | Proposed → Ratify Gate B |
| **ADR-005** | Frontend Architecture                           | Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui + TanStack Query + RHF/Zod                                                                          | **Resolved (Gap G-04)**  |
| **ADR-006** | Authorization Model                             | Hybrid RBAC + Resource Ownership + Organization (`organization_id`) Policy Layer                                                                                | Proposed → Ratify Gate B |
| **ADR-007** | Multi-Tenancy Model                             | Shared PostgreSQL schema with mandatory `organization_id` scoping on tenant queries                                                                             | Proposed → Ratify Gate B |
| **ADR-008** | Cache & Queue Infrastructure                    | Valkey 8 (BSD-3-Clause Redis-compatible) + BullMQ (ephemeral cache & queues only)                                                                               | **Resolved (Gap G-05)**  |
| **ADR-009** | Event Reliability                               | Transactional Outbox in PostgreSQL (`outbox_events`) + Idempotent BullMQ relay worker                                                                           | Proposed → Ratify Gate B |
| **ADR-010** | Binary File Storage                             | `StoragePort` abstraction with `LocalDiskStorageAdapter` (non-webroot) for MVP; S3-compatible adapter later                                                     | **Resolved (Gap G-09)**  |
| **ADR-011** | Authentication & Sessions                       | Argon2id + 15-min JWT access token + rotating opaque refresh token in `HttpOnly; SameSite=Lax` cookie with token-family reuse detection                         | Proposed → Ratify Gate B |
| **ADR-012** | Real-Time Transport                             | Socket.IO gated to R2 messaging & live ops updates (R1 uses polling/SSE or lightweight invalidation if needed; Socket.IO auth & server-derived rooms mandatory) | Proposed → Ratify Gate B |
| **ADR-013** | API Contract Governance                         | Versioned REST (`/api/v1`) + Zod-to-OpenAPI 3.1 single source of truth (`packages/contracts`)                                                                   | **Resolved (Gap G-08)**  |
| **ADR-014** | Money & Time Representation                     | Fixed-precision `numeric(12,2)` (plus explicit `currency = 'INR'`) + `decimal.js` arithmetic; `timestamptz` UTC + explicit IANA `timezone`                      | Proposed → Ratify Gate B |
| **ADR-015** | Local & CI Infrastructure                       | Docker Compose (local-first) + Multi-stage non-root Dockerfiles + GitHub Actions                                                                                | Proposed → Ratify Gate B |
| **ADR-016** | Marketplace Operating Model & Policy Versioning | Controlled Hybrid (Model A Open Quotation + Model C Provider-Managed Dispatch) + `system_policies` versioning                                                   | **New (Gap G-01, G-10)** |
| **ADR-017** | Quote-to-Booking Convergence                    | Unified `bookings` creation supporting both Quote-Acceptance and Fixed-Price Direct flows                                                                       | **New (Gap G-02)**       |
| **ADR-018** | Actor Lifecycle Separation                      | Four orthogonal state axes (Account, Verification, Onboarding/Org Lifecycle, Availability)                                                                      | **New (Gap G-03)**       |
| **ADR-019** | Booking Concurrency Control                     | PostgreSQL `btree_gist` temporal exclusion constraints + `SELECT ... FOR UPDATE` + `Idempotency-Key`                                                            | **New (Gap G-07)**       |

---

## 3. Product Scope, Release Strategy & Requirements Traceability

### 3.1 Release Tiers (MoSCoW / Phased Delivery)

| Release Tier                   | Target Scope                                                                                   | Included Specification Sections                                                                                                                                          | Excluded / Deferred                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| **R0: Foundation**             | Phase 0 + Phase 1 (Specs, ADRs, Threat Model, Monorepo, CI, Docker, Health/Logging)            | Sec 0, 7.2, 11, 14, 15, 16 (Ph 0–1), 32, 34.2 (Gates A–C)                                                                                                                | Product features                                                                                          |
| **R1: MVP Marketplace**        | End-to-end verified marketplace from request to completion, dispute, & audit                   | Sec 3.1–3.12, 3.14 (in-app + dev email), 3.16–3.18 (baseline), 3.22–3.23, 23.1–23.4 (warranty snapshot + evidence), 23.6, 25 (foundations), 26.1, 30                     | Live payments, ledger, resource sharing, full warranty claims/rework, parts inventory, Socket.IO chat, AI |
| **R2: Operational Maturity**   | P1 enhancements: Chat, Full Warranty Claims & Rework, Materials, Ops Control Center, Analytics | Sec 3.3 (branches), 3.6 (radius), 3.9 (weighted match), 3.13 (Socket.IO chat), 3.14 (email/realtime), 3.15 (full reputation), 3.21, 23.3 (P1), 23.5, 23.7, 26.2–26.3, 27 | Live payment gateway, payouts, resource sharing, native mobile                                            |
| **R3: Commercial & Ecosystem** | P2 expansion: Financial Ledger & Payments, Resource Sharing, PWA/i18n/Mobile                   | Sec 3.19, 3.20, 24.2, 24.3, Phase 15–16                                                                                                                                  | Out of initial build roadmap until R1/R2 market validation succeeds                                       |

### 3.2 Requirements Traceability Matrix (RTM)

| Spec Sec  | Domain                                                         | Priority                 | Release           | Owning Backend Module      | Verification Method                                      |
| --------- | -------------------------------------------------------------- | ------------------------ | ----------------- | -------------------------- | -------------------------------------------------------- |
| 3.1       | Identity & Access Management (Auth, RBAC, Sessions, Reset)     | P0                       | R1                | `iam`                      | Unit + Postgres Integration + Supertest + ZAP            |
| 3.2       | User Profiles & Customer Addresses (Masking, DPDPA export/del) | P0                       | R1                | `users`                    | Integration + IDOR/BOLA tests                            |
| 3.3       | Organization Management (Business profile, members, invites)   | P0 (branches P1)         | R1 / R2           | `organizations`            | Cross-tenant isolation integration tests                 |
| 3.4       | Technician Management & Verification Queue                     | P0                       | R1                | `technicians`              | Integration + Unauthorized doc download tests            |
| 3.5       | Service Catalogue & Pricing Models                             | P0                       | R1                | `catalogue`                | Unit (decimal math) + API contract tests                 |
| 3.6       | Service Area & Location (PIN/city R1; radius R2)               | P0 / P1                  | R1 / R2           | `service-areas`            | Integration (coverage matching)                          |
| 3.7       | Availability & Scheduling (Schedules, exceptions, slots)       | P0                       | R1                | `scheduling`               | Unit (TZ/slot math) + Concurrency tests                  |
| 3.8       | Repair Request Management                                      | P0                       | R1                | `repair-requests`          | State machine tests + Upload security tests              |
| 3.9       | Matching & Discovery (Deterministic R1; Weighted R2)           | P0 / P1                  | R1 / R2           | `matching`                 | Deterministic rule unit + Integration tests              |
| 3.10      | Quotation, Versioning & Change Orders                          | P0                       | R1                | `quotations`               | Immutability, expiry, approval & decimal tests           |
| 3.11      | Booking Management (Concurrency-safe, cancel, reschedule)      | P0                       | R1                | `bookings`                 | Parallel `Promise.all` DB lock + `btree_gist` tests + k6 |
| 3.12      | Job Execution, Completion & Service Evidence                   | P0                       | R1                | `bookings` / `evidence`    | State transition + file authorization tests              |
| 3.13      | Communication & Real-Time Messaging                            | P1                       | R2                | `messaging`                | Socket.IO room authorization + persistence tests         |
| 3.14      | Notifications (In-app + Outbox P0; Email/Realtime P1)          | P0 / P1                  | R1 / R2           | `notifications` + `outbox` | Transaction-outbox reliability + idempotency tests       |
| 3.15      | Reviews & Reputation                                           | P1 (eligibility gate P0) | R1 (basic) / R2   | `reviews`                  | Eligibility + duplicate prevention tests                 |
| 3.16      | Disputes & Resolution                                          | P0 / P1                  | R1 / R2           | `disputes`                 | Booking independence + private internal notes tests      |
| 3.17      | Customer Support Tickets & SLA                                 | P0                       | R1 (basic) / R2   | `support`                  | Role scoping + audit trail tests                         |
| 3.18      | Trust, Safety & Fraud Rules                                    | P0 / P1                  | R1 / R2           | `trust-safety`             | Rate-limit, block, spam flag & audit tests               |
| 3.19 / 24 | Payments, Invoices & Immutable Ledger                          | P2                       | R3                | `billing` / `ledger`       | Double-entry invariant + webhook signature tests         |
| 3.20      | Community Resource Sharing                                     | P2                       | R3                | `resource-sharing`         | Separate bounded context test suite                      |
| 3.21 / 27 | Analytics, Metrics & Ops Control Center                        | P1                       | R2 (P0 queues R1) | `analytics` / `admin`      | Cohort definition accuracy + query EXPLAIN checks        |
| 3.22      | Administration & Governance                                    | P0                       | R1                | `admin`                    | RBAC privilege boundary + reason-required audit tests    |
| 3.23 / 28 | Audit Logs, Health, Resilience & Observability                 | P0                       | R1                | `audit` / `platform`       | Redaction tests, `/health/ready`, DLQ recovery           |
| 23.3      | Warranty Snapshot (R1) & Full Claims/Rework (R2)               | P0 / P1                  | R1 / R2           | `warranties`               | Immutable snapshot + claim window tests                  |
| 23.5      | Parts & Materials Catalogue/Usage                              | P1                       | R2                | `materials`                | Quotation integration + inventory boundary tests         |
| 26.1      | Public Service Discovery & SEO Profiles                        | P0                       | R1                | `catalogue` / `web`        | SSR check + PII non-disclosure tests                     |

### 3.3 Pilot Launch Configuration (Gate A Target Proposal)

Per Section 33.4, launch scope must be tightly bounded and data-driven (not hardcoded):

- **Initial Pilot City:** 1 Indian Tier-1/Tier-2 metro (configurable in `service_areas` / `system_settings`, e.g., Bengaluru or Pune PIN-code cluster).
- **Initial 4 Service Categories:** (1) Home Electrical, (2) Plumbing, (3) AC & Refrigeration Repair, (4) Home Appliance Repair (Washing Machine/Microwave).
- **Initial Supply Target:** 20–50 manually verified independent technicians and 3–5 partner service-provider organizations prior to opening demand.

### 3.4 Market Validation & Business Assumptions Register (Sec 33 & 34.1 — Pre-Broad-Build P0)

Technical execution must not assume marketplace liquidity. Before opening broad customer demand or coding P1/P2 features:

- **Supply Validation Gate:** Recruit 20–50 local technicians/providers across the 4 pilot categories via direct outreach; verify practical KYC doc availability (without Aadhaar), onboarding time (<15 min), and schedule update reliability.
- **Demand Validation Gate:** Conduct 15–20 structured customer interviews on quote-comparison willingness, trust signals, and fallback expectation when zero technicians match within SLA.

| Assumption ID | Assumption (Sec 33.5)                                                                           | Confidence        | Validation Method                                   | Owner         | Target Gate |
| ------------- | ----------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------- | ------------- | ----------- |
| **BA-01**     | Customers in target PIN cluster value comparing 2–3 itemized quotes over instant blind dispatch | Low (Unvalidated) | 15 customer interviews + clickable prototype test   | Product Owner | Gate A      |
| **BA-02**     | Independent techs & small providers will respond to opportunities within 2–24h SLA              | Low (Unvalidated) | Manual WhatsApp/concierge supply pilot with 20 pros | Product Owner | Gate A      |
| **BA-03**     | Chosen 4 pilot categories have sufficient verified supply density per PIN cluster               | Medium            | Local supply mapping spreadsheet by PIN code        | Product Owner | Gate A      |
| **BA-04**     | Providers accept platform accountability rules & post-booking audit history                     | Medium            | Onboarding pilot agreement review                   | Product Owner | Gate A      |
| **BA-05**     | Future unit economics (booking commission or lead subscription) are viable post-MVP             | Low (Unvalidated) | Post-R1 provider willingness-to-pay survey          | Product Owner | Pre-R3      |

---

## 4. Domain Model, State Machines & Business Rules Blueprint

### 4.1 DDD Bounded Context Map

```mermaid
flowchart LR
    subgraph Core["Core Marketplace Contexts"]
        REQ["Repair Requests & Deterministic Matching"]
        QUO["Quotations & Change Orders"]
        BKG["Scheduling, Bookings & Job Execution"]
    end

    subgraph Supporting["Supporting Operational Contexts"]
        IAM["IAM, RBAC & Tenancy"]
        TECH["Technician Profiles & KYC Verification"]
        CAT["Service Catalogue, Pricing & Areas"]
        WAR["Warranty Snapshots & Service Evidence"]
        TRUST["Disputes, Support, Reviews & Trust"]
    end

    subgraph Generic["Platform & Async Infrastructure"]
        OUT["Transactional Outbox & BullMQ Workers"]
        NOTIF["Notifications & Dev Email Adapter"]
        AUDIT["Immutable Audit Logs & File Storage Port"]
    end

    subgraph Future["R3 Future Bounded Contexts"]
        FIN["Payments & Double-Entry Financial Ledger"]
        RES["Equipment / Resource Sharing"]
    end

    IAM -->|"Auth & Org Scope"| REQ & QUO & BKG & TECH & TRUST
    TECH -->|"Approved & Eligible Supply"| REQ & BKG
    CAT -->|"Services, Pricing & PIN Coverage"| REQ & QUO
    REQ -->|"Matched Opportunities"| QUO
    QUO -->|"Immutable Accepted Snapshot"| BKG
    BKG -->|"Completion Event"| WAR & TRUST
    REQ & QUO & BKG & TECH & TRUST -->|"Atomic DB Tx"| OUT
    OUT -->|"Idempotent Events"| NOTIF
    IAM & TECH & QUO & BKG & TRUST -->|"Security & Domain Actions"| AUDIT
    BKG -.->|"R3 Future Settlement"| FIN
```

**Module Isolation Rule:** Modules never query another module's Drizzle tables directly via SQL joins across module boundaries in application logic unless via an explicit read-model/query service or approved foreign-key integrity at the DB schema layer. Writes across domains happen strictly through the owning module's Application Service inside a shared `UnitOfWork` (PostgreSQL transaction) or asynchronously via `outbox_events`.

### 4.2 Resolved State Transition Matrices

#### A. Repair Request Lifecycle (`repair_requests.status`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: Customer submits (address + PIN validated)
    DRAFT --> CANCELLED: Customer discards
    SUBMITTED --> MATCHING: Matching job runs
    MATCHING --> QUOTATION_PENDING: >=1 eligible candidate matched
    MATCHING --> EXPIRED: No match / SLA timeout
    QUOTATION_PENDING --> QUOTATION_ACCEPTED: Customer accepts 1 quote
    QUOTATION_PENDING --> CANCELLED: Customer cancels before booking
    QUOTATION_PENDING --> EXPIRED: Validity window lapses
    QUOTATION_ACCEPTED --> BOOKING_CREATED: Atomic booking created
    BOOKING_CREATED --> CLOSED: Booking terminal completed/cancelled
```

| From                                    | To                   | Allowed Actor            | Guard / Invariant                                                                        | Outbox Event             |
| --------------------------------------- | -------------------- | ------------------------ | ---------------------------------------------------------------------------------------- | ------------------------ |
| `DRAFT`                                 | `SUBMITTED`          | Customer (owner)         | Valid active service, customer owns address, PIN covered, >=1 photo if category requires | `RepairRequestSubmitted` |
| `SUBMITTED`                             | `MATCHING`           | System                   | Transactional transition or worker pickup                                                | `MatchingStarted`        |
| `MATCHING`                              | `QUOTATION_PENDING`  | System                   | >=1 verified, area-compatible technician/provider matched                                | `OpportunityOffered`     |
| `MATCHING`                              | `EXPIRED`            | System (Scheduled)       | Matching window exceeded with 0 quotes/matches                                           | `RepairRequestExpired`   |
| `QUOTATION_PENDING`                     | `QUOTATION_ACCEPTED` | Customer (owner)         | Target quotation is `SUBMITTED`, unexpired; auto-supersedes/rejects competing quotes     | `QuotationAccepted`      |
| `DRAFT`/`SUBMITTED`/`QUOTATION_PENDING` | `CANCELLED`          | Customer (owner) / Admin | No active `CONFIRMED` booking exists; reason code required                               | `RepairRequestCancelled` |

#### B. Quotation Lifecycle (`quotations.status`) & Change Orders (`change_orders.status`)

- **Quotation States:** `DRAFT` → `SUBMITTED` → (`ACCEPTED` | `REJECTED` | `EXPIRED` | `SUPERSEDED`).
- **Versioning Rule:** A customer requesting a revision (`POST /quotations/:id/request-revision`) transitions the existing quote to `SUPERSEDED` (once new revision is submitted) or keeps `parent_quotation_id` chain; `ACCEPTED` quotations are **strictly immutable** (enforced at service layer + DB update trigger/guard preventing price/line-item updates when `status = 'ACCEPTED'`).
- **Change Order States (Post-Booking Additional Work):** `PROPOSED` → (`APPROVED` | `REJECTED` | `EXPIRED`). Chargeable work outside the accepted quotation snapshot cannot be added to completion totals unless `change_orders.status = 'APPROVED'` by the Customer.

#### C. Unified Booking & Job Execution Lifecycle (`bookings.status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING_ACCEPTANCE: Fixed-price direct OR Provider org quote acceptance
    [*] --> CONFIRMED: Independent tech quote accepted + slot atomically locked
    PENDING_ACCEPTANCE --> CONFIRMED: Tech/Provider assigns & accepts within SLA
    PENDING_ACCEPTANCE --> EXPIRED: Acceptance SLA breached
    PENDING_ACCEPTANCE --> CANCELLED: Customer or Provider cancels
    CONFIRMED --> IN_PROGRESS: Assigned tech checks in / starts job
    CONFIRMED --> CANCELLED: Policy-checked cancel (Customer/Tech/Admin)
    CONFIRMED --> NO_SHOW: Tech or Customer no-show verified
    IN_PROGRESS --> COMPLETION_PENDING: Tech uploads evidence & completion summary
    IN_PROGRESS --> FAILED_SERVICE: Tech cannot diagnose / part unavailable (exception outcome)
    COMPLETION_PENDING --> COMPLETED: Customer confirms OR auto-complete SLA expires (no dispute)
```

_Note on Rescheduling & Disputes:_

- **Rescheduling** uses `booking_reschedule_requests` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `EXPIRED`) rather than mutating `bookings.status` directly. Approval executes an atomic DB transaction that revalidates availability, relies on the `btree_gist` exclusion constraint to block overlaps, updates `scheduled_start_at`/`scheduled_end_at`, and appends a `booking_events` audit entry.
- **Disputes** (`OPENED` → `UNDER_REVIEW` → `INVESTIGATION` → `AWAITING_INFORMATION` → `RESOLVED` | `REJECTED` | `CLOSED` | `ESCALATED`) run completely independently of `bookings.status` (Invariant #11).

#### D. Orthogonal Account, Verification & Lifecycle States

1. **User Security Status (`users.account_status`):** `PENDING_EMAIL_VERIFICATION` → `ACTIVE` → `SUSPENDED` / `DEACTIVATED` → `DELETION_PENDING` → `ANONYMIZED`.
2. **Technician KYC Verification (`technician_profiles.verification_status`):** `NOT_SUBMITTED` → `PENDING` → `UNDER_REVIEW` → (`APPROVED` | `REJECTED` | `REQUIRES_RESUBMISSION`) → `EXPIRED`.
3. **Technician Operational Status (`technician_profiles.operational_status`):** `ONBOARDING` → `ACTIVE` ↔ `INACTIVE` / `SUSPENDED` (Note: only `users.account_status = 'ACTIVE'` AND `verification_status = 'APPROVED'` AND `operational_status = 'ACTIVE'` allows receiving opportunities or accepting bookings).
4. **Organization Lifecycle (`organizations.lifecycle_status` + `verification_status`):** Independent from individual member `user.account_status`. Closing or suspending an org immediately blocks new org assignments and flags active bookings in the Ops Exception Queue.

### 4.3 Marketplace Operating Policies (Configurable in `system_policies`)

All policies from Section 23.2 are externalized into versioned JSON policy rows stamped onto new transactions:

- `opportunity_broadcast_limit`: Max `5` concurrent quotes per repair request; max `10` active open quotes per independent technician.
- `opportunity_response_ttl_hours`: `24h` standard, `2h` urgent.
- `quotation_default_validity_hours`: `48h`.
- `booking_acceptance_ttl_minutes`: `120m` for `PENDING_ACCEPTANCE`.
- `free_cancellation_cutoff_hours`: `4h` before `scheduled_start_at` (post-cutoff triggers structured late-cancel reason recording and reliability score tracking; no monetary fee charged in R1 MVP).
- `reschedule_max_count_per_booking`: `2` per party.
- `completion_auto_confirm_hours`: `72h` after `COMPLETION_PENDING` if no customer response and no open dispute.
- `default_warranty_days`: Category-dependent (e.g., `30` days standard workmanship warranty snapshot; `0` days inspection-only).

### 4.4 Deterministic Matching Algorithm & Scoring Specification (Sec 3.9)

Matching in R1 is **100% deterministic, explainable, and persisted** in `matching_runs` + `matching_candidates` (including explicit `excluded_reason` codes for non-selected candidates so Ops can audit supply gaps):

1. **Hard Eligibility Filters (Must ALL pass):**
   - `users.account_status = 'ACTIVE'`
   - `technician_profiles.verification_status = 'APPROVED'` AND `operational_status = 'ACTIVE'` (or `organizations.verification_status = 'APPROVED'` with >=1 eligible affiliated technician)
   - Skill / Offering match (`technician_skills` or `provider_services` active for `repair_request.service_id`)
   - Coverage match (`technician_service_areas` or `provider_service_areas` matches customer address `pincode` or `city`)
   - Trust isolation: no active `user_blocks` between customer and technician/provider
   - Capacity cap: technician active open quotes < `policy.opportunity_broadcast_limit`
   - Schedule compatibility: working hours minus exceptions and active bookings overlap the customer's preferred time window
2. **Deterministic R1 Ranking Order:**
   - Tier 1: Exact `pincode` match before city-wide fallback
   - Tier 2: Lower current active booking workload for target date (fairness balancing)
   - Tier 3: Faster historical median opportunity response time (neutral default for new verified pros)
   - Tie-breaker: Stable deterministic `technician_id ASC`
3. **Broadcast Cap:** Deliver `OpportunityOffered` to top `N` (default `10`) ranked candidates per batch; re-run matching expansion automatically if `< 2` responses arrive before `ttl / 2`.

### 4.5 Operational Exception Reason Codes & Recovery Mapping (Sec 23.6 & 34.1)

Generic `CANCELLED` status is forbidden for operational failures. Every exception records a structured `reason_code` + optional free text + deterministic recovery transition:

| Sec 23.6 Scenario                     | Structured `reason_code`                                 | System State Effect & Recovery Action                                                                         |
| ------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Technician no-response                | `OPPORTUNITY_EXPIRED_NO_RESPONSE`                        | Close `matching_candidate`; trigger secondary matching wave or notify customer of low supply                  |
| Technician rejects lead               | `OPPORTUNITY_DECLINED_CAPACITY` / `_DISTANCE` / `_SCOPE` | Record reason; unlock candidate slot; expand matching if needed                                               |
| Provider withdraws post-quote/booking | `PROVIDER_WITHDREW_STAFFING`                             | Transition booking to `CANCELLED` (or admin reassignment queue), alert customer & Ops Queue                   |
| Technician no-show                    | `NO_SHOW_TECHNICIAN`                                     | Insert `no_show_records`; transition booking to `NO_SHOW`; prioritize Admin Ops queue + rematch offer         |
| Customer unavailable                  | `NO_SHOW_CUSTOMER`                                       | Insert `no_show_records` (requires tech check-in timestamp/note); transition to `NO_SHOW`                     |
| Cannot diagnose / repair              | `FAILED_UNDIAGNOSABLE` / `FAILED_BEYOND_REPAIR`          | Transition `IN_PROGRESS -> FAILED_SERVICE`; record diagnostic evidence; prevent misleading `COMPLETED`        |
| Required part unavailable             | `PART_UNAVAILABLE_DELAY`                                 | Offer customer choice: reschedule proposal, change-order revision, or penalty-free cancellation               |
| Extra work requested                  | `SCOPE_CHANGE_ADDITIONAL_WORK`                           | Create `change_orders` row (`PROPOSED`); require explicit Customer `APPROVED` event before billing/completion |
| Provider becomes inactive             | `PROVIDER_DEACTIVATED`                                   | Block new leads/bookings; push open bookings to Admin Ops Reassignment Queue                                  |
| Technician suspended                  | `TECHNICIAN_SUSPENDED`                                   | Immediately revoke matching eligibility; flag all future `CONFIRMED` bookings in Ops Exception Queue          |
| Quality disputed                      | `DISPUTE_QUALITY` / `_INCOMPLETE`                        | Open independent `disputes` record; halt auto-complete timer on `COMPLETION_PENDING` bookings                 |
| Notification failure                  | `DELIVERY_FAILED_EXHAUSTED`                              | Mark `notification_deliveries = FAILED` after 5 retries; keep in-app notification intact; surface in Ops DLQ  |
| Worker crashes mid-job                | `WORKER_RECOVERY_REPLAY`                                 | BullMQ stalled-job recovery + PostgreSQL `outbox_events` ensure zero lost domain events                       |

### 4.6 Canonical Business Invariants Enforcement Matrix (Sec 5.6)

| #   | Business Invariant (Spec Sec 5.6)                      | Database / Transaction Enforcement                                            | Service / API Layer Enforcement                                        | Automated Test Verification             |
| --- | ------------------------------------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------- |
| 1   | Resource access restricted to owner / authorized actor | Foreign keys + indexed owner/org columns                                      | Mandatory `ActorContext` scoping in every repository query             | Integration/Supertest #1, #2            |
| 2   | Organization data strictly scoped to membership        | `organization_id` NOT NULL on org-owned records                               | `organization_members` active-status check middleware                  | Cross-org isolation suite #3            |
| 3   | Only eligible, approved technicians accept work        | Check/lookup on `verification_status` & `account_status`                      | Pre-check + `FOR UPDATE` revalidation inside booking tx                | RBAC & unverified tech negative test #4 |
| 4   | At most 1 active assigned tech per exclusive booking   | `booking_assignments` partial unique index (`WHERE is_active = true`)         | Atomic assignment service inside PostgreSQL tx                         | Parallel acceptance race test #7        |
| 5   | Appointment availability revalidated at confirmation   | `btree_gist` exclusion constraint `no_overlapping_active_technician_bookings` | Re-run availability check after locking `technician_profile`           | Concurrent booking race test #8         |
| 6   | Completed booking cannot be ordinarily cancelled       | State machine transition guard                                                | Reject `POST /bookings/:id/cancel` when `status = 'COMPLETED'` (`409`) | Booking state test #13                  |
| 7   | Accepted quotation is immutable                        | DB `BEFORE UPDATE` trigger blocking price/item mutation when `ACCEPTED`       | Revision endpoint forces new `parent_quotation_id` record              | Quotation immutability test #11         |
| 8   | Additional chargeable work requires approval           | `change_orders.status` checked before completion total rollup                 | Explicit customer `POST /change-orders/:id/respond` endpoint           | Change-order approval test #12          |
| 9   | Only eligible completed bookings receive reviews       | Service eligibility check (`status = 'COMPLETED'`)                            | Reject review creation on non-completed bookings (`422`)               | Review eligibility test #14             |
| 10  | One review per eligible booking per reviewer           | `UNIQUE (booking_id, reviewer_id)` constraint in PostgreSQL                   | Map unique constraint violation (`23505`) to `409`                     | Duplicate review test #15               |
| 11  | Dispute status independent of booking status           | Separate `disputes` table & lifecycle; no cascade mutate on `bookings`        | Dispute service never forces booking rollback                          | Dispute independence test #16           |
| 12  | Sensitive verification documents never public          | `file_objects.access_scope = 'RESTRICTED'`, outside webroot                   | `GET /files/:id/download` checks owner OR KYC reviewer + audits        | Unauthorized download test #17          |
| 13  | Important state changes create audit/history records   | Append-only `booking_events`, `dispute_events`, `audit_logs`                  | Emitted in same `UnitOfWork` transaction as mutation                   | Audit assertion in all state tests      |
| 14  | Queue/event processing is idempotent                   | `processed_events` PK (`event_id`) + BullMQ `jobId = eventId`                 | Handler exits cleanly if `event_id` already committed                  | Queue retry idempotency test #19        |
| 15  | Financial records immutable when introduced (R3)       | Append-only ledger tables (no `UPDATE`/`DELETE` grants in R3)                 | Reversal/adjustment entries only                                       | R3 ledger invariant test suite          |

---

## 5. System & Backend Architecture Blueprint

### 5.1 C4 Level 1 & Level 2 Container Diagram

```mermaid
flowchart TB
    User["Customers, Technicians, Provider Managers, Support, Admins"]

    subgraph FixLoop["FixLoop Platform - Local Docker Compose / Single Host"]
        WEB["apps/web: Next.js App Router - SSR Public + Workspaces"]
        API["apps/api: Express + TypeScript Modular Monolith"]
        WRK["apps/worker: BullMQ Workers & Outbox Relay"]
        PG[("PostgreSQL 16+: Authoritative SoR + btree_gist + Outbox")]
        VK[("Valkey 8: BullMQ Queues, Rate Limits, Cache")]
        FS[("Local Private Storage: Non-Webroot StoragePort")]
        MAIL["Mailpit: Local Dev SMTP Capture"]
    end

    User -->|"HTTPS / Browser"| WEB
    WEB -->|"REST JSON + Cookies (/api/v1)"| API
    API -->|"Drizzle ORM (ACID Tx)"| PG
    API -->|"Read/Write Cache & Rate Limits"| VK
    API -->|"Private File Read/Write"| FS
    PG -.->|"Outbox Poll (SKIP LOCKED)"| WRK
    WRK -->|"Enqueue / Consume"| VK
    WRK -->|"Update Delivery / Expiry"| PG
    WRK -->|"Dev Email Adapter"| MAIL
```

### 5.2 Monorepo & Modular Monolith Structure

Aligned with Section 7.2 and strengthened for compile-time and lint-time boundary enforcement:

```text
fixloop/
├── apps/
│   ├── web/                          # Next.js App Router (Public + 4 role workspaces)
│   └── api/                          # Express Modular Monolith + BullMQ Worker entrypoint
│       └── src/
│           ├── app.ts                # Express pipeline & middleware assembly
│           ├── server.ts             # HTTP server + graceful shutdown
│           ├── worker.ts             # BullMQ worker + Outbox relay process
│           ├── shared/               # DB pool, UnitOfWork, Errors, StoragePort, Idempotency
│           └── modules/              # Strictly isolated business domains:
│               ├── iam/
│               ├── users/
│               ├── organizations/
│               ├── technicians/
│               ├── catalogue/
│               ├── service-areas/
│               ├── scheduling/
│               ├── repair-requests/
│               ├── matching/
│               ├── quotations/
│               ├── bookings/
│               ├── warranties/
│               ├── notifications/
│               ├── reviews/
│               ├── disputes/
│               ├── support/
│               ├── trust-safety/
│               └── admin/
├── packages/
│   ├── config/                       # Zod-validated env loaders (fail-fast startup)
│   ├── contracts/                    # Zod + OpenAPI 3.1 schemas, DTOs, Error Codes, Event Contracts
│   ├── logger/                       # Pino structured logger + mandatory PII redaction paths
│   ├── shared-kernel/                # Decimal money helpers, TZ utilities, StateMachine engine
│   └── ui/                           # Shared design tokens & accessible shadcn primitives
├── infra/
│   ├── docker/                       # Multi-stage non-root Dockerfiles (api, web)
│   └── scripts/                      # db-reset, db-backup, db-restore, seed, open-api-gen
├── docs/                             # Living docs per Section 35 tree (created per phase)
├── tests/                            # Cross-module E2E (Playwright) & Load tests (k6)
├── docker-compose.yml                # Postgres 16, Valkey 8, Mailpit, optional ClamAV profile
├── pnpm-workspace.yaml
└── turbo.json                        # Cached monorepo task orchestration (free local/CI)
```

**Automated Boundary Enforcement:** Configure `eslint-plugin-boundaries` (or `dependency-cruiser`) in CI so `modules/<A>` cannot import internal files (`*.repository.ts`, `*.schema.ts`) from `modules/<B>`. Cross-module imports are restricted strictly to `<B>.facade.ts` or shared `packages/contracts`.

**Standard Backend Module Internal Layout (Sec 7.3):** Every domain folder inside `apps/api/src/modules/<domain>/` follows a uniform 9-file pattern (omitting files only when trivially unused):

- `<domain>.routes.ts` — Express router, rate limiters, auth/RBAC/idempotency/validation middleware binding
- `<domain>.controller.ts` — HTTP request extraction -> service invocation -> DTO envelope formatting (zero business logic)
- `<domain>.service.ts` — Use cases, state-machine validation, transaction (`UnitOfWork`) boundaries, outbox emission
- `<domain>.repository.ts` — Drizzle SQL queries accepting explicit `ActorContext` for ownership/`organization_id` scoping
- `<domain>.schema.ts` — Drizzle table definitions & indexes for this domain
- `<domain>.types.ts` — Internal domain types & `*.facade.ts` public cross-module interface
- `<domain>.policy.ts` — Pure resource-level authorization predicates
- `<domain>.events.ts` — Typed `outbox_events` builders & R1 consumer handlers
- `<domain>.test.ts` — Colocated unit tests + integration tests against real PostgreSQL

### 5.3 HTTP Middleware Pipeline Order (Exact Specification)

1. `requestIdMiddleware` — Reads `X-Request-Id` (validated UUID format) or generates UUIDv7/v4; attaches to AsyncLocalStorage for automatic Pino logging.
2. `helmetMiddleware` — Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, HSTS in prod, strict CSP on web).
3. `corsMiddleware` — Strict explicit origin allowlist from validated env (`WEB_ORIGIN`), `credentials: true`.
4. `httpLoggerMiddleware` — `pino-http` logging method, path, status, latency, `requestId`, `userId` (NEVER headers `authorization`/`cookie` or request bodies containing secrets).
5. `bodyParserMiddleware` — `express.json({ limit: '1mb' })` (multipart uploads routed exclusively to dedicated `multer`/busboy upload endpoints with tight file-size caps).
6. `rateLimiterMiddleware` — Valkey-backed sliding-window limiters (strict tiers for `/auth/*` e.g., 10 req/15m IP+account, standard tier for general API).
7. `authenticateMiddleware` — Verifies Bearer JWT signature/expiry (`aud`, `iss`, `sub`, `jti`), verifies user `account_status === 'ACTIVE'` (fast Valkey revocation check + DB fallback).
8. `csrfProtectionMiddleware` — Enforced on cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) checking `Origin`/`Referer` + double-submit token or custom header (`X-Requested-With` / `X-CSRF-Token`).
9. `idempotencyMiddleware` — Applied on critical mutating routes (`POST /repair-requests`, `POST /quotations/:id/accept`, `POST /bookings`, `POST /bookings/:id/accept`, `POST /bookings/:id/reviews`).
10. `authorize(permission, resourceScopeResolver)` — Evaluates RBAC permission + tenant (`organization_id`) / ownership predicate.
11. `validateRequest(zodContract)` — Validates `body`, `params`, `query` against `packages/contracts` schema.
12. `controller -> service -> repository` — Pure business logic inside `UnitOfWork` transaction.
13. `globalErrorHandler` — Maps `AppError` subclasses to standardized envelope; strips stack traces in non-dev environments.

### 5.4 Transactional Outbox & BullMQ Worker Architecture

1. **Atomic Write:** Whenever a service executes a state change (e.g., `BookingConfirmed`), it writes the domain mutation, the `audit_logs` record, AND the `outbox_events` row (`status = 'PENDING'`) inside the **same PostgreSQL transaction**.
2. **Outbox Relay Worker:** A lightweight relay loop inside `apps/worker` polls `outbox_events` every `1–2s` (or triggered via `pg_notify` optimization with polling fallback) using:
   ```sql
   SELECT * FROM outbox_events
   WHERE status = 'PENDING' AND available_at <= now()
   ORDER BY created_at ASC
   LIMIT 50
   FOR UPDATE SKIP LOCKED;
   ```
   It enqueues each event into BullMQ with `jobId: event.eventId` (preventing duplicate BullMQ jobs) and marks `status = 'PUBLISHED'`.
3. **Idempotent Consumers:** Every BullMQ worker stores processed `eventId` in `processed_events` (or `notification_deliveries` unique constraint on `(event_id, channel, recipient_id)`) before emitting side effects.
4. **Resilience Controls:** Max `5` retries, exponential backoff (`5s * 2^attempt` + random jitter), job timeout `30s`, `removeOnFail: false` (preserved in BullMQ Failed / Dead Letter set + surfaced in Admin Ops Queue), graceful `SIGTERM` closing HTTP connections first, draining active BullMQ jobs, then closing DB/Valkey pools.
5. **Redis/Valkey Degradation:** Cache reads fail open to PostgreSQL. If Valkey is temporarily down, synchronous core API writes (bookings, quotes) continue succeeding in PostgreSQL; `outbox_events` safely buffers async events in Postgres until Valkey returns.

### 5.5 Critical Sequence Diagram — Atomic Quote Acceptance & Double-Booking Prevention

```mermaid
sequenceDiagram
    autonumber
    actor Customer
    participant API as Express API + Idempotency
    participant PG as PostgreSQL (ACID Tx + btree_gist)
    participant WRK as Outbox Relay + BullMQ

    Customer->>API: POST /api/v1/quotations/:id/accept (Idempotency-Key)
    API->>PG: Insert idempotency_keys (IN_PROGRESS, sha256)
    API->>PG: BEGIN TRANSACTION
    API->>PG: SELECT ... FOR UPDATE (1. repair_request, 2. quotation, 3. technician)
    PG-->>API: Locked rows (verify unexpired, tech APPROVED, org active)
    API->>PG: Revalidate availability & INSERT bookings + booking_warranty_snapshots
    alt Slot Overlaps Active Booking
        PG-->>API: SQLSTATE 23P01 (exclusion_violation from btree_gist)
        API->>PG: ROLLBACK
        API-->>Customer: 409 BOOKING_SLOT_CONFLICT
    else Slot Free
        API->>PG: UPDATE quotation -> ACCEPTED, superseding quotes -> SUPERSEDED
        API->>PG: INSERT booking_events + audit_logs + outbox_events (BookingConfirmed)
        API->>PG: UPDATE idempotency_keys -> COMPLETED + COMMIT
        API-->>Customer: 201 Created (Booking DTO + Warranty Snapshot)
    end
    WRK->>PG: Poll outbox_events FOR UPDATE SKIP LOCKED
    WRK->>WRK: Enqueue BullMQ jobId=eventId -> Send notifications (idempotent)
```

### 5.6 Valkey Eviction Isolation & Cache Policy Matrix (Sec 28.2 & 34.1)

> **Critical Infrastructure Invariant:** BullMQ queues **must never** run on a Redis/Valkey instance configured with `allkeys-lru` eviction (evicting queue keys corrupts jobs). Run **Valkey with `maxmemory-policy noeviction`** for BullMQ/rate-limits, AND strictly bound cache key growth with explicit TTLs (or deploy a dedicated ephemeral cache Valkey container if scale demands). **Never** cache authorization checks, live booking availability slots, or quotation acceptance states.

| Cache Data Type                      | Key Format               | Schema Ver | TTL                | Invalidation Trigger                                    | If Valkey Down                                           | Stale Read Acceptable?                                     |
| ------------------------------------ | ------------------------ | ---------- | ------------------ | ------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| Service Categories & Active Services | `cat:v1:services:active` | `v1`       | `15 min`           | Admin service/category create/update                    | Fail open to PG                                          | Yes (<= 15m lag)                                           |
| Public Pilot PIN / City Directory    | `area:v1:cities:active`  | `v1`       | `30 min`           | Admin service-area update                               | Fail open to PG                                          | Yes (<= 30m lag)                                           |
| Public Technician Summary Card       | `tech:v1:pub:{techId}`   | `v1`       | `5 min`            | Profile update / KYC suspension / Review update         | Fail open to PG                                          | Yes (<= 5m; suspension also invalidates key synchronously) |
| Revoked JWT / Session Blocklist      | `iam:v1:revoked:{jti}`   | `v1`       | `15 min` (JWT TTL) | Logout / Logout-all / Token reuse / Suspension          | Fallback to `user_sessions` DB check on critical actions | **No**                                                     |
| Booking Availability / Slots         | _Not cached_             | N/A        | `0`                | N/A — always computed live + validated via `btree_gist` | N/A                                                      | **Strictly Prohibited**                                    |

---

## 6. Database Design & Data Governance Plan

### 6.1 Phased Entity Inventory

#### Release 1 (MVP) Normalized Core Schema (64 Tables)

1. **IAM & Governance (10 tables):** `users`, `user_profiles` (incorporates customer profile fields), `user_sessions` (hashed refresh token + `token_family_id` + `revoked_at`), `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `auth_tokens` (consolidated single-use hashed email verification, phone OTP dev adapter, and password reset tokens with `channel`/`token_type`), `login_events`, `consent_records`.
2. **Customers, Files & Platform Config (6 tables):** `user_addresses`, `file_objects` (private metadata: storage key, MIME, bytes, SHA-256, uploader, `access_scope`), `idempotency_keys` (`key`, `user_id`, `endpoint`, `request_hash`, `status`, `response_status`, `response_body`, `expires_at`), `data_export_jobs`, `system_settings`, `feature_flags`.
3. **Organizations & Technicians (12 tables):** `organizations`, `organization_members`, `organization_invitations`, `organization_verification_documents`, `provider_service_areas`, `technician_profiles`, `technician_skills`, `technician_documents`, `technician_verification_reviews`, `technician_service_areas`, `technician_working_schedules`, `technician_availability_exceptions`.
4. **Catalogue & Policies (5 tables):** `service_categories`, `services`, `service_skills`, `provider_services` (org/tech offerings + pricing type), `system_policies` (versioned operating rules & warranty policy templates).
5. **Requests, Matching & Quotations (8 tables):** `repair_requests`, `repair_request_attachments`, `matching_runs`, `matching_candidates`, `quotations` (self-referential `parent_quotation_id` versioning replaces separate table), `quotation_items`, `change_orders`, `change_order_items`.
6. **Bookings, Execution & Warranties (8 tables):** `bookings`, `booking_assignments`, `booking_events`, `booking_reschedule_requests`, `booking_cancellation_records`, `no_show_records`, `service_evidence` (unifies job progress updates, notes & before/after attachments), `booking_warranty_snapshots`.
7. **Notifications, Outbox, Trust, Support & Operations (15 tables):** `outbox_events`, `processed_events` (consumer idempotency guard), `notifications`, `notification_templates` (i18n/localized template registry), `notification_preferences`, `notification_deliveries`, `reviews` (basic post-completion eligibility), `disputes`, `dispute_evidence`, `dispute_events`, `support_tickets` (`assigned_agent_id` tracked directly + audited), `support_ticket_messages`, `user_reports` (handles user, message & review reports), `user_blocks`, `audit_logs`.

_(Note: Consolidation keeps MVP at exactly 64 well-normalized tables vs. ~85+ candidate entities in Sections 6.2 & 31.1, deferring `organization_branches`, `conversations`/`messages`, `material_catalogue`/`material_usage`, `warranty_claims`/`rework_jobs`, `saved_providers`, `platform_incidents`, `search_events`, `financial_ledger_*`, `payment_*`, and `resource_*` cleanly to R2 and R3.)_

### 6.2 Core Transactional ERD (R1 Marketplace Heart)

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

### 6.3 Concurrency, Locking & Database Engineering Standards

1. **Zero Double-Booking Physical Constraint:**
   ```sql
   CREATE EXTENSION IF NOT EXISTS btree_gist;

   ALTER TABLE bookings
   ADD CONSTRAINT no_overlapping_active_technician_bookings
   EXCLUDE USING gist (
     assigned_technician_id WITH =,
     tstzrange(scheduled_start_at, scheduled_end_at, '[)') WITH &&
   )
   WHERE (
     assigned_technician_id IS NOT NULL
     AND status IN ('CONFIRMED', 'IN_PROGRESS', 'COMPLETION_PENDING')
   );
   ```
   - **Deadlock Prevention Order:** Whenever locking multiple aggregates in a transaction (e.g., accepting a quotation and creating a booking), always acquire `FOR UPDATE` locks in canonical order: `(1) repair_request -> (2) quotation -> (3) technician_profile -> (4) booking`.
   - **Optimistic Concurrency Control:** Include `version integer NOT NULL DEFAULT 1` on `repair_requests`, `quotations`, and `bookings` for update/patch conflict detection (`409 CONFLICT`).
2. **Money & Time Precision:**
   - All monetary amounts stored as `numeric(12, 2) NOT NULL` paired with `currency char(3) NOT NULL DEFAULT 'INR'` and `CHECK (amount >= 0)`.
   - All server computations use `decimal.js` (never JS native IEEE-754 `number` arithmetic).
   - All timestamps stored as `timestamptz NOT NULL DEFAULT now()`. Appointments also store `service_timezone varchar(64) NOT NULL DEFAULT 'Asia/Kolkata'`.
3. **Migration & Seed Discipline:**
   - All schema changes via versioned Drizzle SQL migrations (`drizzle-kit generate` → code-reviewed SQL → `drizzle-kit migrate`). Zero `drizzle-kit push` in CI or production-like environments.
   - Deterministic idempotent seed scripts (`pnpm db:seed`) creating default roles, permissions, Indian pilot categories/services, sample PIN codes, and test users (dev/test only).
4. **Composite Indexing & Query Safeguards (Sec 6.3 & 31.3):**
   - `bookings (assigned_technician_id, status, scheduled_start_at)` — Technician schedule & active-job lookups
   - `bookings (provider_org_id, status, created_at DESC)` — Provider org scoped booking boards
   - `outbox_events (status, available_at) WHERE status = 'PENDING'` — Partial index for sub-millisecond relay polling
   - `notifications (user_id, read_at, created_at DESC)` — Unread badge count & inbox cursor pagination
   - `technician_service_areas (pincode, service_area_status)` & `provider_service_areas (pincode, is_active)` — Deterministic matching lookups
   - `repair_requests (customer_id, status, created_at DESC)` & `audit_logs (entity_type, entity_id, created_at DESC)`
   - **Connection & Timeout Guardrails:** Pool max `20` connections per API/worker process; `statement_timeout = 10000ms` (10s); `idle_in_transaction_session_timeout = 15000ms` (prevents hung locks); log queries `> 200ms` via Drizzle custom logger.

### 6.4 Data Classification & Retention Matrix (DPDPA 2023 Readiness)

| Classification   | Examples                                                                                                                                      | Storage & Access Controls                                                                                                                                                                                 | Logging & Redaction                                                                                              | Retention / Deletion Rule                                                                                                                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Public**       | `service_categories`, `services`, approved technician public profile (display name, skills, city, aggregate rating)                           | Public GET endpoints; cacheable in Valkey (TTL 5m)                                                                                                                                                        | Standard info logs allowed                                                                                       | Indefinite while active                                                                                                                                                                                                                           |
| **Internal**     | `system_policies`, `matching_runs`, anonymized operational counts                                                                             | Authenticated Admin/Ops roles only                                                                                                                                                                        | Aggregate metrics only                                                                                           | 3 years                                                                                                                                                                                                                                           |
| **Confidential** | `repair_requests`, `quotations`, `bookings`, `disputes`, `support_tickets`, `organization_members`                                            | Owner + explicitly assigned tech/provider org + scoped support/admin                                                                                                                                      | Log IDs & status transitions only; never full descriptions/messages                                              | Retained for operational/dispute audit window (configurable, e.g., 3 years); masked upon user deletion                                                                                                                                            |
| **Restricted**   | Password hashes, refresh tokens, auth tokens, KYC documents (`technician_documents`), exact `user_addresses` (house/flat/street), phone/email | Non-webroot private storage; exact residential address masked (`city`, `pincode`, locality only) until booking is `CONFIRMED`; KYC docs accessible only to owner + authorized KYC reviewer + audit-logged | **Strictly redacted** in Pino (`password`, `token`, `authorization`, `cookie`, `addressLine1`, `phone`, `email`) | KYC docs purged or archived per regulatory policy post-rejection/account deletion; `DELETION_PENDING` → 30-day grace → cryptographic anonymization of PII on `users`/`user_profiles` while preserving immutable booking financial/audit integrity |

---

## 7. API, Contract & Event Governance Plan

### 7.1 Contract-First OpenAPI 3.1 Workflow

1. All request/response schemas live in `packages/contracts` using Zod + `@asteasolutions/zod-to-openapi`.
2. A build script (`pnpm contracts:generate`) produces `docs/api/openapi.yaml` and checks for breaking changes against `main` in CI (`oasdiff` or schema diff check).
3. `apps/api` serves Swagger UI at `/api/docs` in `development`/`staging` only (disabled or admin-gated in production).
4. `apps/web` consumes generated TypeScript types directly from `@fixloop/contracts` with a centralized `apiClient` that enforces envelope unwrapping, correlation ID propagation, and silent 401 refresh-token rotation with request queuing.

### 7.2 Standard Response Envelopes & Error Code Taxonomy

- **Success Envelope:** `{ "success": true, "message": "...", "data": { ... }, "meta": { "requestId": "uuid", "pagination"?: { "page": 1, "limit": 20, "total": 45, "totalPages": 3 } } }`
- **Error Envelope:** `{ "success": false, "error": { "code": "MACHINE_READABLE_CODE", "message": "Safe user-facing explanation", "details"?: [...] }, "meta": { "requestId": "uuid" } }`
- **Canonical Error Codes:**
  - `400 VALIDATION_ERROR` (Zod field violations)
  - `401 UNAUTHENTICATED` / `TOKEN_EXPIRED` / `TOKEN_REUSE_DETECTED`
  - `403 FORBIDDEN_RESOURCE` / `TENANT_SCOPE_VIOLATION` / `TECHNICIAN_NOT_VERIFIED`
  - `404 RESOURCE_NOT_FOUND` (Also returned for cross-tenant/private resource IDs where enumeration prevention applies — Sec 7.5)
  - `409 INVALID_STATE_TRANSITION` / `BOOKING_SLOT_CONFLICT` / `QUOTATION_IMMUTABLE` / `IDEMPOTENCY_CONFLICT` / `OPTIMISTIC_LOCK_CONFLICT`
  - `415 UNSUPPORTED_MEDIA_TYPE` (Non-JSON body on JSON routes or disallowed MIME)
  - `422 SERVICE_AREA_UNSUPPORTED` / `QUOTATION_EXPIRED` / `BOOKING_NOT_ELIGIBLE_FOR_REVIEW`
  - `429 RATE_LIMIT_EXCEEDED` (Includes `Retry-After` & `X-RateLimit-*` headers)
- **Pagination, Filtering & HTTP Governance (Sec 29.1 & 29.3):**
  - **Pagination:** Keyset/cursor pagination (`?cursor=...&limit=20`) for chronological feeds (`notifications`, `audit-logs`, `opportunities`); bounded offset pagination (`max limit = 100`, deterministic `(created_at DESC, id DESC)` tie-break) for admin search tables.
  - **Whitelisted Sorting/Filtering:** Reject unknown `?sort=` or `?filter=` fields with `400 VALIDATION_ERROR`.
  - **HTTP Policy:** `Cache-Control: private, no-store` on all authenticated/sensitive API responses; strict safe-redirect allowlist on auth flows; API deprecation uses standard `Deprecation: true` + `Sunset` headers with minimum 90-day notice post-R1.

### 7.3 Idempotency-Key Specification

- Required on: `POST /repair-requests`, `POST /quotations/:id/accept`, `POST /bookings`, `POST /bookings/:id/accept`, `POST /bookings/:id/reviews`, `POST /bookings/:id/disputes`.
- **Protocol:** Client sends UUID `Idempotency-Key` header.
  1. Server inserts `(key, actor_user_id, method_path, sha256(body), status='IN_PROGRESS')` into `idempotency_keys`.
  2. Unique constraint collision on `(key, actor_user_id, method_path)`:
     - If `request_hash` differs → `422 IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`.
     - If `status = 'IN_PROGRESS'` → `409 CONCURRENT_REQUEST_IN_FLIGHT`.
     - If `status = 'COMPLETED'` → Replay exact saved HTTP status & JSON body without re-executing business logic.
  3. Keys expire after `24 hours` via scheduled BullMQ cleanup job.

### 7.4 R1 MVP API Inventory & Security Controls

| Domain                         | Core R1 Endpoints (`/api/v1/...`)                                                                                                                                                                                                                                                                                                                                               | Auth & Scope                                         | Special Controls                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Health**                     | `GET /health/live`, `GET /health/ready`                                                                                                                                                                                                                                                                                                                                         | Public (no secrets in response)                      | Checks Postgres `SELECT 1` + Valkey `PING`                                                                                                                        |
| **Auth**                       | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `/logout-all`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-phone/send`, `/verify-phone/confirm`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`                                                                                                                                                 | Public (auth endpoints) / Authenticated (sessions)   | Strict IP+identity rate limit; phone OTP uses local dev console/Mailpit adapter; anti-enumeration 200 on forgot-password; Cookie + CSRF on `/refresh` & `/logout` |
| **Users & Privacy**            | `GET/PATCH /users/me`, CRUD `/users/me/addresses`, `POST /users/me/data-export-requests`, `GET /users/me/data-export-requests/:id`, `POST /users/me/deletion-requests`                                                                                                                                                                                                          | Authenticated Self                                   | Ownership enforced (`req.user.id === target`)                                                                                                                     |
| **Organizations**              | `POST /organizations`, `GET/PATCH /organizations/:orgId`, `GET /organizations/:orgId/members`, `POST /organizations/:orgId/invitations`, `POST /organizations/invitations/:token/accept`, `PATCH/DELETE /organizations/:orgId/members/:memberId`, `PUT /organizations/:orgId/service-areas`                                                                                     | `organization:manage:own`                            | Mandatory `organization_id` tenant filter on every query; single-use hashed invitation tokens                                                                     |
| **Technicians & Files**        | `POST /technicians/onboarding`, `GET/PATCH /technicians/me`, `PUT /technicians/me/skills`, `PUT /technicians/me/service-areas`, `POST /technicians/me/documents`, `GET /technicians/:id/public-profile`, `POST /files/upload`, `GET /files/:fileId/download`                                                                                                                    | Self / Public (profile) / Authorized Reviewer (docs) | Public profile omits phone/KYC/address; document download checks owner OR verified Admin/Reviewer + writes `audit_logs`                                           |
| **Catalogue**                  | `GET /service-categories`, `GET /services`, `GET /services/:id`, `POST/PATCH /admin/service-categories`, `POST/PATCH /organizations/:orgId/services`                                                                                                                                                                                                                            | Public reads / Admin / Org Manager                   | Valkey-cached public catalogue reads (invalidated on mutation)                                                                                                    |
| **Scheduling**                 | `GET /technicians/:id/availability`, `PUT /technicians/me/working-schedule`, `POST /technicians/me/availability-exceptions`                                                                                                                                                                                                                                                     | Public/Customer (slots) / Self or Org Manager        | Real-time slot computation in `service_timezone` (`Asia/Kolkata`) minus active `bookings` & `exceptions`                                                          |
| **Requests & Matching**        | `POST/GET/PATCH /repair-requests`, `POST /repair-requests/:id/submit`, `/cancel`, `GET /technicians/me/opportunities`, `POST /technicians/me/opportunities/:id/decline`, `POST /repair-requests/:id/quotes`                                                                                                                                                                     | `repair_request:*`                                   | Mask customer exact street address in `/opportunities` until booking is `CONFIRMED`                                                                               |
| **Quotations**                 | `GET /repair-requests/:id/quotations`, `GET /quotations/:id`, `POST /quotations/:id/submit`, `/accept`, `/reject`, `/request-revision`                                                                                                                                                                                                                                          | Customer owner / Quoting Tech or Org                 | Server recomputes line-item totals via `decimal.js`; immutable snapshot on `accept`                                                                               |
| **Bookings & Execution**       | `POST/GET /bookings`, `GET /bookings/:id`, `POST /bookings/:id/accept`, `/assign-technician`, `/reschedule-requests`, `POST /reschedule-requests/:id/respond`, `/cancel`, `/start`, `/submit-completion`, `/confirm-completion`, `/no-show`, `POST /bookings/:id/change-orders`, `POST /change-orders/:id/respond`, `POST /bookings/:id/evidence`, `GET /bookings/:id/warranty` | Customer / Assigned Tech / Org Manager               | `Idempotency-Key`; PostgreSQL `FOR UPDATE` + `btree_gist`; explicit actor & transition guards                                                                     |
| **Notifications**              | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`, `GET/PATCH /users/me/notification-preferences`                                                                                                                                                                                                                                           | Authenticated Self                                   | Cursor pagination                                                                                                                                                 |
| **Reviews, Disputes, Support** | `POST /bookings/:id/reviews`, `GET /technicians/:id/reviews`, `POST /reviews/:id/reports`, `POST /bookings/:id/disputes`, `GET /disputes/:id`, `POST /disputes/:id/evidence`, `POST/GET /support/tickets`, `GET /support/tickets/:id`, `POST /support/tickets/:id/messages`, `POST /users/:id/report`, `POST /users/:id/block`                                                  | Participant / Support / Moderator                    | Review only if `booking.status === 'COMPLETED'`; internal notes field filtered out from non-staff DTOs                                                            |
| **Admin & Ops**                | `GET /admin/dashboard`, `/admin/users`, `PATCH /admin/users/:id/status`, `POST /admin/technicians/:id/verification-decisions`, `GET /admin/verifications`, `/admin/ops/queues`, `/admin/reports`, `/admin/disputes`, `/admin/support/tickets`, `/admin/policies`, `/admin/queues/failed-jobs`, `/admin/audit-logs`                                                              | Admin / Moderator / Support / Super Admin            | Reason string mandatory (`min 10 chars`) on privileged mutations; before/after snapshot written to `audit_logs`                                                   |

### 7.5 Canonical Domain Event Contract (Sec 28.3)

Every event persisted to `outbox_events` conforms to:

```json
{
  "eventId": "uuidv7",
  "eventName": "BookingConfirmed",
  "eventVersion": 1,
  "aggregateType": "Booking",
  "aggregateId": "uuid",
  "occurredAt": "2026-12-05T10:15:30.123Z",
  "actorId": "uuid",
  "correlationId": "uuid",
  "causationId": "uuid",
  "payload": {}
}
```

**P0 Event List:** `UserRegistered`, `EmailVerificationRequested`, `PasswordResetRequested`, `TechnicianVerificationSubmitted`, `TechnicianVerificationDecided`, `RepairRequestSubmitted`, `OpportunityOffered`, `QuotationSubmitted`, `QuotationAccepted`, `QuotationRevisionRequested`, `BookingCreated`, `BookingConfirmed`, `BookingRescheduleRequested`, `BookingRescheduled`, `BookingCancelled`, `JobStarted`, `ChangeOrderProposed`, `ChangeOrderResponded`, `JobCompletionSubmitted`, `JobCompleted`, `DisputeOpened`, `DisputeResolved`, `SupportTicketUpdated`, `AccountSecurityAlert`.

---

## 8. Frontend Architecture, UX & Design System Plan

### 8.1 Next.js App Router Structure & 5 Surfaces

```mermaid
flowchart TD
    Root["FixLoop Web App - apps/web"]
    Root --> PUB["(public) Route Group: SSR Landing, Services, City Discovery, Tech Profile, Privacy/Terms/Grievance"]
    Root --> AUTH["(auth) Route Group: Login, Register, Reset Password, Verify Email/Phone"]
    Root --> CUST["(customer) Workspace: Requests, Quote Comparison, Bookings, Disputes, Addresses"]
    Root --> TECH["(technician) Workspace: Onboarding & KYC, Availability, Opportunities, Quotes, Jobs"]
    Root --> PROV["(provider) Workspace: Org Profile, Staff & Invites, Services, Assignment Board"]
    Root --> ADM["(admin) Workspace: KYC Queue, Ops Queues, Disputes & Support, Moderation, Audit Logs"]
```

- **Same-Origin Cookie & Auth Proxy Architecture:** To prevent cross-port `SameSite=Lax` cookie issues between `apps/web` (`:3000`) and `apps/api` (`:4000`), configure Next.js `rewrites()` in dev (and Nginx/Caddy reverse proxy in Docker prod) to forward `/api/v1/*` through the web origin. Store the short-lived `15m` access token in client memory (Zustand) and the rotating refresh token in an `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` cookie. Next.js Middleware guards workspace routes UX-side, while Express always enforces real backend authorization.

### 8.2 Design System, Tokens & Engineering Rules

- **Foundation:** Tailwind CSS v4 + `@fixloop/ui` (Radix UI primitives + `class-variance-authority` + `@tanstack/react-table` + `react-day-picker` + `cmdk` + `sonner` + `recharts` + `@tailwindcss/typography` + `tw-animate-css` + `lucide-react` at uniform `16px/18px` `1.5` stroke).
- **Mandatory `/unslop` Craft Baseline ([design-system.md](./docs/design/design-system.md)):** Every UI screen must follow the FixLoop warm-workshop design direction (`#f7f6f2` canvas, `#ffffff` cards, `#18181b` primary ink, `#0f766e` single accent, `Plus Jakarta Sans` + `JetBrains Mono` `tabular-nums`, `4px` spacing grid, weights `400–600`, sentence case, zero emojis/glows/hue-gradients, `cubic-bezier(0.22, 1, 0.36, 1)` motion).
- **Design Tokens:** Define CSS custom properties in `packages/ui/tokens.css` for semantic surfaces (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--status-confirmed`, `--status-warning`, `--status-danger`) rather than raw hex codes scattered in components.
- **Data Fetching & State Rules:**
  - Server State: **TanStack Query v5** with structured query key factories (`queryKeys.bookings.detail(id)`).
  - Forms: **React Hook Form** + `@hookform/resolvers/zod` consuming `@fixloop/contracts` schemas directly.
  - Client Global State: **Zustand** restricted strictly to ephemeral UI state (active sidebar collapse, active org switcher context, auth access token in memory). Never mirror server entities in Zustand.
  - **High-Risk State Transitions:** Do **NOT** use optimistic UI updates for quotation acceptance, booking confirmation, cancellation, or KYC approvals; always show explicit pending/disabled loading states until the PostgreSQL ACID response returns, with clear 409 conflict recovery banners (e.g., _"This slot was just booked — please pick another slot"_).
- **Required UX States on Every View:** Loading skeleton, Empty state (with primary CTA), Error boundary + Retry action, Success toast/confirmation banner.

### 8.3 Accessibility (WCAG 2.2 AA) & India Localization

- **Accessibility Baseline:**
  - Skip-to-main-content links on every shell.
  - Full keyboard operability across date/slot pickers, quote comparison tables, and modal drawers.
  - `aria-live="polite"` announcements on async status updates and form validation summaries (`role="alert"`).
  - Contrast >= 4.5:1 (normal text), >= 3:1 (large text/UI icons), visible `2px` focus rings, `prefers-reduced-motion` respected.
  - Automated `axe-core` checks integrated into Playwright E2E journeys.
- **India Localization & Legal UI Baseline (Sec 9.5 & 30.4):**
  - Currency formatter: `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` consuming decimal strings.
  - Date/Time formatter: `Intl.DateTimeFormat('en-IN', { timeZone: booking.serviceTimezone, ... })` displaying explicit `IST` label.
  - Phone validation: E.164 / Indian `+91` 10-digit normalization (`^[6-9]\d{9}$`).
  - Public Compliance Pages in `(public)`: `/privacy` (DPDPA Privacy Notice & data categories), `/terms` (Platform Disclaimer & Non-Emergency Notice per Sec 23.7), and `/grievance` (Grievance Officer contact placeholder prior to public launch).
  - UI copy extracted into `locales/en-IN.json` dictionary structure from day 1 to ease future regional language expansion (Phase 16).

### 8.4 Mandatory Gate C UX Deliverables (Pre-Coding Wireframes)

Before coding complex interactive pages in Phases 3–11, produce lightweight low-fidelity wireframes + flow diagrams in `docs/design/` for the 11 mandatory workflows (Sec 8.4):

1. Multi-role Registration & Onboarding Checklist
2. Customer 4-step Create Repair Request Wizard (Category → Details/Photos → Address/PIN check → Preferred Window)
3. Technician KYC & Document Upload Flow
4. Technician Weekly Schedule + Holiday Exception Calendar
5. Side-by-Side Quotation Comparison & Acceptance Confirmation Modal
6. Fixed/Quote Booking Confirmation & Reschedule Proposal Flow
7. Live Booking & Job Execution Timeline (with Before/After Evidence + Change Order Approval)
8. Dispute Submission & Evidence Thread
9. Support Ticket Desk
10. Provider Staff Directory & Booking Assignment Board
11. Admin KYC Review & Ops Exception Queue

---

## 9. Security, Privacy & Compliance Engineering Plan (OWASP ASVS L2 + STRIDE)

### 9.1 STRIDE Threat Model Matrix

| Threat Category            | FixLoop Attack Scenario                                                                                                                         | Concrete Technical Control                                                                                                                                                                                                                                                                             | Verification Test                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| **Spoofing**               | Attacker steals refresh token or brute-forces OTP/login; email enumeration via forgot-password.                                                 | Argon2id (`memoryCost: 65536, timeCost: 3`); 15m JWT + rotating opaque refresh token in `HttpOnly; Secure; SameSite=Lax` cookie; **Token Family Reuse Detection** revoking entire session family on replay; uniform 200 response on forgot-password; rate limit 10/15m.                                | Auth integration tests (#5, #6, #22)                                           |
| **Tampering**              | Client alters quotation price/totals, mutates accepted quote, or bypasses state machine (`DRAFT -> COMPLETED`).                                 | Server recalculates all totals via `decimal.js`; explicit state-machine transition map rejecting invalid jumps (`409`); immutable check on `ACCEPTED` quotes; Zod strict stripping of unknown fields.                                                                                                  | Quotation immutability & state transition tests (#11, #12, #13)                |
| **Repudiation**            | Technician denies accepting/cancelling job, or Admin silently modifies review/verification status.                                              | Append-only `booking_events`, `dispute_events`, and `audit_logs` capturing `actor_id`, `role`, `request_id`, `ip_hash`, `reason`, `old_value`, `new_value` inside the same ACID transaction.                                                                                                           | Audit trail assertion in all privileged/state tests                            |
| **Information Disclosure** | **IDOR/BOLA:** Customer A reads Customer B's request; Technician sees exact home address before confirmation; Public downloads private KYC doc. | Every repository method accepts `ActorContext { userId, role, orgIds }` and injects `WHERE owner_id = ...` or `organization_id = ANY(...)`; residential street address omitted from opportunity DTO until `CONFIRMED`; KYC files stored outside webroot + authorized download handler; Pino redaction. | Dedicated cross-user & cross-tenant IDOR/BOLA suite (#1, #2, #3, #4, #17, #23) |
| **Denial of Service**      | Giant file uploads, regex DoS, unbounded pagination (`?limit=100000`), booking race storms.                                                     | `multer` strict byte limit (`5MB` image / `10MB` PDF), `limit` capped at `100`, Valkey rate limiters per IP + user, Node statement/query timeouts (`10s`), `btree_gist` fast conflict rejection.                                                                                                       | Upload limit tests (#18) + k6 load spike tests                                 |
| **Elevation of Privilege** | Independent tech accesses Provider Manager APIs, or Support Agent approves KYC / creates Super Admin role.                                      | Deny-by-default middleware requiring exact permission string (`technician:verify`, `role:assign`); `Super Admin` role mutations blocked from standard `Admin` role; tenant isolation tests.                                                                                                            | RBAC permission matrix negative test suite (#4)                                |

### 9.2 Secure File Upload & Delivery Standard

- **Allowlist:** Images (`image/jpeg`, `image/png`, `image/webp`, max `5 MB`); KYC PDFs (`application/pdf`, `image/jpeg`, `image/png`, max `10 MB`).
- **Validation:** Verify BOTH file extension, `Content-Type`, and **binary magic bytes** via `file-type` in memory/stream buffer before writing to disk. Re-encode or strip EXIF metadata on uploaded customer/job photos using `sharp` (removes GPS coordinates and embedded payloads!).
- **Storage & Access:** Save as `/var/lib/fixloop/uploads/<domain>/<uuidv4>.<ext>` (never executable, never statically served by Express or Nginx). Download route `GET /api/v1/files/:fileId/download` validates authorization policy, sets `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: private, no-store`.

### 9.3 RBAC Permission Taxonomy & Ownership Scoping (Sec 2.2)

| Permission Key          | Guest | Customer | Technician   | Provider Manager | Moderator | Support Agent | Admin          | Super Admin | Ownership / Tenant Scope Predicate                           |
| ----------------------- | ----- | -------- | ------------ | ---------------- | --------- | ------------- | -------------- | ----------- | ------------------------------------------------------------ |
| `catalogue:read:public` | Yes   | Yes      | Yes          | Yes              | Yes       | Yes           | Yes            | Yes         | Public active services & approved public tech summaries only |
| `repair_request:create` | No    | Yes      | No           | Policy           | No        | Audited       | Audited        | Audited     | `actor.userId === record.customerId`                         |
| `repair_request:read`   | No    | Own      | Matched      | Org Scope        | Case      | Ticket        | Yes            | Yes         | Own OR matched opportunity OR org offering                   |
| `quotation:create`      | No    | No       | Approved     | Org Approved     | No        | No            | No             | No          | Tech verified & matched to request                           |
| `quotation:respond`     | No    | Own Req  | No           | No               | No        | No            | No             | No          | `actor.userId === repairRequest.customerId`                  |
| `booking:accept`        | No    | No       | Assigned     | Org Manager      | No        | No            | No             | No          | Tech verified + belongs to org if `providerOrgId != null`    |
| `booking:execute`       | No    | No       | Assigned     | No               | No        | No            | No             | No          | `actor.technicianId === booking.assignedTechnicianId`        |
| `booking:cancel`        | No    | Own      | Assigned     | Org Scope        | No        | No            | Override       | Override    | Policy cutoff checked; Admin requires reason                 |
| `organization:manage`   | No    | No       | No           | Own Org          | No        | No            | Restricted     | Governance  | `actor.orgMemberships` includes `orgId` w/ Manager role      |
| `technician:verify`     | No    | No       | No           | No               | Delegated | No            | Yes            | Yes         | Writes `technician_verification_reviews` + `audit_logs`      |
| `dispute:resolve`       | No    | No       | No           | No               | Escalated | Assigned      | Yes            | Yes         | Internal notes stripped for non-staff                        |
| `audit_log:read`        | No    | No       | Own Activity | Own Org          | Case      | Ticket        | Scoped         | Full        | Restricted PII masked unless explicit privilege              |
| `role:assign`           | No    | No       | No           | No               | No        | No            | Non-Privileged | Full        | Only `Super Admin` can grant `Admin`/`Super Admin`           |

### 9.4 12-Factor Secrets, Least-Privilege DB Roles, KYC Rules & Anti-Abuse Controls

- **Least-Privilege PostgreSQL Roles:** Separate `fixloop_migrator` (DDL schema owner used strictly by `db:migrate`) from `fixloop_app` (`SELECT, INSERT, UPDATE, DELETE` only — no `DROP`/`ALTER` privileges in runtime API/Worker).
- **JWT Key Rotation:** Sign access tokens with `EdDSA` (or `RS256`) key pairs supporting `kid` header lookup via `.env` so keys can rotate seamlessly without invalidating active short-lived tokens.
- **Permitted Indian KYC Documents (Sec 9.5):** Accept PAN / Driving License / Trade License / Shop & Establishment Certificate / Electrical License. **Do NOT collect Aadhaar by default.** Mask document identifiers in Admin list views (`XXXX1234`), revealing unmasked documents only via audited `GET /files/:fileId/download`.
- **Deterministic Trust & Fraud Rules (Sec 3.18 — R1 Baseline):**
  1. `> 5` failed logins in 15m -> progressive lockout + `login_events` alert.
  2. `> 3` identical open repair requests from same user/address in 1h -> auto-flag duplicate spam queue.
  3. `>= 3` late cancellations or `>= 2` verified no-shows in 30d -> auto-flag account in Admin Trust & Safety Queue (`technicians` or `customers`) for manual review (never silent automated permanent ban without appeal).
- **Required `.env.example` Inventory:** `NODE_ENV`, `PORT`, `WEB_ORIGIN`, `DATABASE_URL` (`fixloop_app`), `MIGRATION_DATABASE_URL` (`fixloop_migrator`), `VALKEY_URL`, `JWT_PRIVATE_KEY_PEM`, `JWT_PUBLIC_KEY_PEM`, `JWT_KEY_ID`, `REFRESH_TOKEN_HMAC_SECRET`, `STORAGE_ROOT_DIR`, `SMTP_HOST`, `SMTP_PORT`, `LOG_LEVEL`.

---

## 10. Quality Assurance, Testing & Performance Engineering Plan

### 10.1 Testing Pyramid & Tooling

| Level                     | Tooling                                                             | Scope & Execution Frequency                                                                                                                                         | DB / Services                               |
| ------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **Static Analysis**       | TypeScript (`tsc --noEmit`), ESLint (`boundaries` plugin), Prettier | Every PR & pre-commit                                                                                                                                               | None                                        |
| **Unit Tests**            | Vitest                                                              | Pure domain rules, `decimal.js` money math, slot generation, state machine transition matrices, Zod schemas                                                         | Mocked/none (fast <5s)                      |
| **Integration Tests**     | Vitest + real PostgreSQL + Valkey                                   | Transaction atomicity, `btree_gist` double-booking races (`Promise.all`), tenant scoping, outbox relay, BullMQ idempotency                                          | Ephemeral Test Postgres & Valkey containers |
| **API Contract Tests**    | Supertest + OpenAPI validator                                       | HTTP middleware order, headers, cookies, CSRF, rate limits, DTO shape vs `openapi.yaml`                                                                             | Ephemeral Test Postgres & Valkey            |
| **E2E Tests**             | Playwright + `@axe-core/playwright`                                 | Full MVP 14-step Release Acceptance Journey (Sec 18.2) + WCAG 2.2 AA accessibility scans                                                                            | Full Docker Compose stack                   |
| **Load & Concurrency**    | k6                                                                  | Target baseline: `p95 < 500ms` for read endpoints at 50 VUs; 50 concurrent booking confirmations on 1 slot (1 succeeds, 49 fail cleanly with `409`, 0 `500` errors) | Local Docker Compose (hardware documented)  |
| **Security & Dependency** | `pnpm audit`, Trivy (Docker images), OWASP ZAP baseline scan        | PR (`pnpm audit`) + Release/Gate D (ZAP + Trivy)                                                                                                                    | Running local stack                         |

### 10.2 Traceability of All 24 Mandatory Test Scenarios (Sec 13.2)

| #   | Mandatory Scenario (from Spec Sec 13.2)                          | Test Level                           | Target Module / Phase               |
| --- | ---------------------------------------------------------------- | ------------------------------------ | ----------------------------------- |
| 1   | Customer cannot access another customer's request                | Integration / Supertest              | `repair-requests` (Ph 6)            |
| 2   | Technician cannot access another technician's private data       | Integration / Supertest              | `technicians` (Ph 3)                |
| 3   | Provider manager cannot access another organization's records    | Integration / Supertest              | `organizations` (Ph 3)              |
| 4   | Unauthorized role cannot perform privileged actions              | Supertest                            | `iam` / `admin` (Ph 2, 11)          |
| 5   | Refresh-token reuse is detected (revokes entire token family)    | Integration                          | `iam` (Ph 2)                        |
| 6   | Password reset token cannot be reused                            | Integration                          | `iam` (Ph 2)                        |
| 7   | Two technicians cannot accept the same exclusive booking         | Integration (parallel `Promise.all`) | `bookings` (Ph 8)                   |
| 8   | Concurrent booking attempts cannot overbook a technician's slot  | Integration (`btree_gist` race test) | `scheduling` / `bookings` (Ph 5, 8) |
| 9   | Duplicate `Idempotency-Key` does not duplicate a booking         | Supertest / Integration              | `shared/idempotency` (Ph 8)         |
| 10  | Expired quotation cannot be accepted                             | Integration                          | `quotations` (Ph 7)                 |
| 11  | Accepted quotation cannot be silently edited                     | Integration + DB guard               | `quotations` (Ph 7)                 |
| 12  | Additional work requires customer approval (change order)        | Integration                          | `quotations` / `bookings` (Ph 7, 8) |
| 13  | Completed booking cannot be ordinarily cancelled                 | Unit + Integration                   | `bookings` (Ph 8)                   |
| 14  | Ineligible booking cannot be reviewed                            | Integration                          | `reviews` (Ph 10)                   |
| 15  | Duplicate review is rejected (unique constraint)                 | Integration                          | `reviews` (Ph 10)                   |
| 16  | Dispute remains independent of booking state                     | Integration                          | `disputes` (Ph 10)                  |
| 17  | Unauthorized users cannot download verification documents        | Supertest                            | `technicians` / `files` (Ph 3)      |
| 18  | Upload type/size/magic-byte restrictions are enforced            | Supertest                            | `shared/uploads` (Ph 3, 6)          |
| 19  | Queue retry does not send duplicate business effects             | Integration                          | `notifications` / `worker` (Ph 9)   |
| 20  | Outbox event is eventually published after committed transaction | Integration                          | `outbox` (Ph 9)                     |
| 21  | Failed transaction leaves no partial assignment                  | Integration (injected failure)       | `bookings` (Ph 8)                   |
| 22  | API rate limits work on sensitive endpoints                      | Supertest                            | `iam` middleware (Ph 2)             |
| 23  | Error responses do not leak secrets or stack traces              | Supertest (`NODE_ENV=production`)    | `globalErrorHandler` (Ph 1, 2)      |
| 24  | Account deletion follows retention/anonymization policy          | Integration                          | `users` / `worker` (Ph 3, 9)        |

### 10.3 Risk-Based Coverage Thresholds (CI-Enforced)

- **90% Branch & Line Minimum:** `iam`, `quotations`, `bookings`, `scheduling`, `organizations` (authorization), `shared/idempotency`, `outbox`.
- **80% Line Minimum:** All remaining backend modules and `packages/shared-kernel`.
- **100% E2E Gate:** The 14-step Release Acceptance Journey (Sec 18.2) + negative auth tests must pass in Playwright cleanly from a freshly seeded database.

### 10.4 14-Step MVP Release Acceptance E2E Spec (Sec 18.2) & NFR Targets (Sec 10 & 28.4)

Playwright E2E test `tests/e2e/release-acceptance.spec.ts` must execute cleanly end-to-end before Gate D:

1. Customer registers & verifies email via Mailpit (`STEP 1`).
2. Technician registers, completes onboarding & uploads KYC doc (`STEP 2`).
3. Admin logs in, reviews KYC doc (verifying unauthorized user receives 403) & approves Technician (`STEP 3`).
4. Technician sets skills, PIN coverage & weekly schedule (`STEP 4`).
5. Customer creates & submits Repair Request with photo (`STEP 5`).
6. Deterministic matching delivers Opportunity; Technician sees masked locality (`STEP 6`).
7. Technician submits itemized Quotation (`STEP 7`).
8. Customer compares & accepts Quotation (`STEP 8`).
9. Booking created atomically with `Idempotency-Key` + `booking_warranty_snapshots` (`STEP 9`).
10. Technician starts job, uploads after-service evidence & submits completion (`STEP 10`).
11. Customer confirms completion (and negative test opens independent dispute on separate booking) (`STEP 11`).
12. Verify in-app notifications & immutable `audit_logs` records (`STEP 12`).
13. Verify cross-user & cross-org BOLA requests return `403`/`404` (`STEP 13`).
14. Execute full clean-env `pnpm test:all` + `axe-core` WCAG 2.2 AA scan (`STEP 14`).

| NFR Dimension (Sec 10) | Measurable Target (R1 Baseline)                                      | Verification Tool              |
| ---------------------- | -------------------------------------------------------------------- | ------------------------------ |
| API Read Performance   | `p95 < 500 ms` at 50 VUs on documented local hardware                | k6                             |
| Concurrency Integrity  | 50 simultaneous slot-booking calls -> 1 `201/200`, 49 `409`, 0 `500` | Vitest `Promise.all` + k6      |
| Outbox Relay Latency   | `p95 < 5 s` from DB commit to BullMQ enqueue                         | Integration timer + `/metrics` |
| Accessibility          | 0 Critical/Serious WCAG 2.2 AA violations on core flows              | `@axe-core/playwright`         |
| Security Posture       | 0 High/Critical CVEs (`pnpm audit` / Trivy); 0 ZAP High alerts       | CI Audit + OWASP ZAP           |

---

## 11. Infrastructure, DevOps, CI/CD & SRE Operations Plan

### 11.1 Zero-Cost Local-First Stack (`docker-compose.yml`)

- **Core Services (Always On — optimized for 8GB–16GB developer laptops):**
  - `postgres`: `postgres:16-alpine` (memory limit `512M`, named volume `fixloop_pgdata`, healthcheck via `pg_isready`, `btree_gist` enabled in init SQL).
  - `valkey`: `valkey/valkey:8-alpine` (memory limit `128M`, `--maxmemory-policy noeviction` for BullMQ safety, password-protected via `.env`, `appendonly yes`, bound strictly to `127.0.0.1` locally).
  - `mailpit`: `axllent/mailpit:v1.21` (SMTP port `1025`, Web UI `8025` — zero-cost dev email verification/notification viewer).
- **Optional Profiles:**
  - `--profile security`: `clamav/clamav` (virus scan adapter when sufficient RAM available).
  - `--profile app`: Containerized `api`, `worker`, and `web` for full production-parity smoke testing.
- **One-Command DX Scripts (Root `package.json`):**
  - `pnpm infra:up` / `pnpm infra:down`
  - `pnpm db:migrate` / `pnpm db:seed` / `pnpm db:reset`
  - `pnpm dev` (starts `web`, `api`, `worker` concurrently with hot reload)
  - `pnpm test:all` (unit + integration against isolated test DB + OpenAPI contract check)

### 11.2 Docker Hardening & GitHub Actions CI/CD (Free-Tier Budgeted)

- **Dockerfiles (`infra/docker/`):** Multi-stage (`base -> deps -> build -> runner`), pinned Node 22 Alpine digest, `pnpm deploy --prod`, running strictly as non-root `USER node`, no `.env` copied into layers, `HEALTHCHECK` configured.
- **GitHub Actions PR Pipeline (`.github/workflows/ci.yml`):**
  - Trigger: Pull Requests to `main` + pushes to `main` (with `concurrency: cancel-in-progress: true` to conserve free GitHub Actions minutes).
  - **Job 1 (`quality-and-unit` ~2m):** `pnpm install --frozen-lockfile`, `prettier --check`, `eslint` (incl. module boundary rules), `tsc --noEmit`, OpenAPI drift check (`contracts:verify`), `vitest` unit tests.
  - **Job 2 (`integration-and-migrations` ~3m):** Spins up GitHub service containers (`postgres:16-alpine`, `valkey:8-alpine`), runs `drizzle-kit migrate` from clean DB, executes Vitest + Supertest integration suite (all 24 critical scenarios).
  - **Job 3 (`build-and-audit` ~2m):** Builds `apps/api` and `apps/web`, runs `pnpm audit --audit-level=high`.
  - **Nightly / Release Job (`e2e-and-container-scan`):** Builds Docker images, runs Trivy vulnerability scan, executes Playwright 14-step Release Acceptance E2E suite.

### 11.3 Observability, MVP Ops Queues, Incidents & Backup/Restore Plan

- **Structured Logging & Metrics:** Pino JSON logs (`requestId`, `correlationId`, `actorId`, `orgId`, `durationMs`, `statusCode`) with strict PII redaction (`*.password`, `*.token`, `*.refreshToken`, `req.headers.authorization`, `req.headers.cookie`, `*.addressLine1`, `*.phone`, `*.email`). Expose Prometheus-format `/metrics` (HTTP latency histogram, DB pool active/waiting, `outbox_pending_count`, `bullmq_dlq_count`).
- **Health Endpoints:** `/health/live` (process alive) and `/health/ready` (verifies Postgres query + Valkey ping + Outbox lag `< 60s`).
- **MVP Basic Operational Queues (Sec 27.1 & 34.1):** R1 Admin surface includes actionable queues for: (1) Pending KYC Verifications by age, (2) Unassigned/Expiring `PENDING_ACCEPTANCE` Bookings, (3) Verified No-Show & Overdue `COMPLETION_PENDING` Jobs, (4) Open Disputes & Support Tickets, and (5) BullMQ Failed/Dead-Letter Jobs with safe manual retry.
- **Incident Severity & Runbooks (`docs/operations/`):**
  - `SEV-1` (Data leak, double-booking defect, auth bypass, DB down) — Immediate feature freeze, hotfix/rollback, postmortem.
  - `SEV-2` (Worker/outbox stalled > 5m, email/notification pipeline down) — Replay from `outbox_events` / restart worker.
  - `SEV-3` (Single endpoint degraded or high latency) — Triage slow queries (`> 200ms` logs) & cache hit rate.
- **Backup RPO / RTO & Valkey Failure Drill:** Daily automated `pg_dump --format=custom` + compressed upload dir archive (`RPO <= 24h`; `RTO <= 1h` verified via monthly `infra/scripts/db-restore.sh` drill into clean container). Verified chaos test proving `VALKEY FLUSHALL` drops zero bookings, zero quotes, and zero notifications (all re-hydrated cleanly from PostgreSQL + `outbox_events`).

---

## 12. Work Breakdown Structure (WBS), Roadmap, Effort Estimates & Stage Gates

### 12.1 Delivery Philosophy: Vertical Slices

Per Section 16, each phase delivers a **working vertical slice** (Schema + Migration + Service/Policy + API Contract + Next.js UI + Tests + Docs)—never horizontal layers without end-to-end verification.

### 12.2 Master WBS & Roadmap (Phases 0–16)

_(Effort estimates are in **Ideal Engineering Days (ED)** assuming AI-assisted modern TypeScript tooling: 1 ED ≈ 6 focused engineering hours. Add a 20% buffer for solo developer context switching.)_

| Phase            | Epic ID & Name                                           | Key Vertical Slice Deliverables                                                                                                                                                                | Dependencies        | Release Tier | Est. Effort (ED) | Mandatory Exit Gate                                                                |
| ---------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------ | ---------------- | ---------------------------------------------------------------------------------- |
| **Ph 0**         | **EPIC-00:** Discovery, ADRs & Domain Spec               | Freeze MVP scope, ratify Model A+C, complete ADRs 001–019, ERD, state transition tables, Threat Model, Pilot assumption register                                                               | None                | R0           | 5 ED             | **Gate A & Gate B:** Zero ambiguity in request-to-completion workflow              |
| **Ph 1**         | **EPIC-01:** Monorepo, DX & CI Foundation                | `pnpm` + Turborepo, TS strict, ESLint boundaries, `@fixloop/config`, `@fixloop/logger`, `@fixloop/contracts` pipeline, Docker Compose (PG+Valkey+Mailpit), `/health/*`, GitHub Actions CI      | Ph 0                | R0           | 4 ED             | **Gate C (Infra):** Fresh clone starts stack, migrates & passes CI in <5m          |
| **Ph 2**         | **EPIC-02:** DB Core, IAM & RBAC                         | Core IAM migrations, Register/Login/Email Verify/Reset, Argon2id, Rotating Refresh Cookie + Reuse Detection, RBAC + Audit Logs, Rate Limits, Auth UI                                           | Ph 1                | R1           | 7 ED             | Auth & session revocation tests (#4, #5, #6, #22, #23) pass 100%                   |
| **Ph 3**         | **EPIC-03:** Users, Orgs & Technician KYC                | Customer profiles/addresses, Org creation/members/invitations, Tech onboarding/skills, `StoragePort` private uploads + magic-byte checks, Admin KYC queue & UI                                 | Ph 2                | R1           | 8 ED             | Cross-org isolation (#2, #3) & unauthorized doc download (#17, #18) tests pass     |
| **Ph 4**         | **EPIC-04:** Service Catalogue, Areas & Public Discovery | Categories, services, org/tech offerings, decimal pricing rules, PIN/city coverage, Valkey catalogue cache, Next.js SSR Public Discovery pages                                                 | Ph 3                | R1           | 5 ED             | Server-side catalogue/coverage validation & zero PII leakage on public SSR         |
| **Ph 5**         | **EPIC-05:** Availability & Scheduling Engine            | Weekly schedules, breaks, holidays, exceptions, `Asia/Kolkata` slot calculation, technician availability UI, `btree_gist` schema prep                                                          | Ph 3, 4             | R1           | 5 ED             | Schedule boundary & timezone edge tests pass                                       |
| **Ph 6**         | **EPIC-06:** Repair Requests & Deterministic Matching    | 4-step request wizard, photo upload (EXIF stripped), request lifecycle, deterministic matching engine (skill+KYC+PIN+slot), Tech Opportunity Inbox (masked address)                            | Ph 4, 5             | R1           | 7 ED             | Ownership isolation (#1) & masked address verification pass                        |
| **Ph 7**         | **EPIC-07:** Quotations, Versioning & Change Orders      | Itemized quote builder, `decimal.js` totals, revisions, expiration worker, customer quote comparison UI, immutable acceptance snapshot, Change Order workflow                                  | Ph 6                | R1           | 6 ED             | Expiry (#10), immutability (#11), and extra-work approval (#12) tests pass         |
| **Ph 8**         | **EPIC-08:** Bookings & Job Execution                    | Unified booking creation (Quote & Fixed), `Idempotency-Key` middleware, `FOR UPDATE` + `btree_gist` atomic assignment, reschedule/cancel/no-show, start/evidence/completion, Warranty snapshot | Ph 5, 7             | R1           | 9 ED             | Parallel concurrency races (#7, #8), idempotency (#9), rollback (#21) pass 100%    |
| **Ph 9**         | **EPIC-09:** Outbox, Workers & Notifications             | `outbox_events` relay (`SKIP LOCKED`), BullMQ workers (email via Mailpit, expiry sweeps, DPDPA anonymization), in-app notification center & preferences                                        | Ph 2, 8             | R1           | 5 ED             | Outbox durability (#20), retry idempotency (#19), DPDPA deletion (#24) pass        |
| **Ph 10**        | **EPIC-10:** Reviews, Disputes & Support (R1 Core)       | Completed-booking eligibility reviews, duplicate guard, basic dispute lifecycle + evidence + independent status, support ticket flow + internal notes isolation                                | Ph 8, 9             | R1           | 6 ED             | Review eligibility (#14, #15) & dispute independence (#16) pass                    |
| **Ph 11**        | **EPIC-11:** Trust, Safety & Admin Governance            | User reports/blocks, deterministic fraud flags (spam/auth spikes), Admin oversight dashboard, reason-required overrides, Audit log search UI                                                   | Ph 3, 10            | R1           | 5 ED             | Reason-required privileged audit trails & least-privilege tests pass               |
| **Ph 13**        | **EPIC-12:** Security, Quality & Performance Hardening   | k6 load tests (`p95 < 500ms` & slot race spike), Playwright 14-step Release Acceptance + `axe-core` WCAG 2.2 AA audit, OWASP ZAP baseline, backup/restore drill, runbooks                      | Ph 11               | R1           | 6 ED             | **Gate D (MVP Release Readiness):** Zero release blockers; backup restore verified |
| **Ph 14**        | **EPIC-13:** Packaging & Deployment Readiness            | Hardened non-root production Dockerfiles, Compose prod override, migration/rollback runbook, release tag & smoke tests                                                                         | Ph 13               | R1           | 3 ED             | Clean-machine reproducible deployment & rollback verified                          |
| **—**            | **MVP TOTAL (R0 + R1)**                                  | **Complete Verified MVP Marketplace**                                                                                                                                                          | —                   | **R1**       | **~81 ED**       | **MVP Release Acceptance (Sec 18.2)**                                              |
| **Ph 9b/10b/12** | **EPIC-14 to 17:** R2 Operational Maturity               | Socket.IO real-time messaging, Full Warranty Claims & Rework jobs, Parts/Materials usage, Ops Control Center SLA queues & Funnel Analytics, Org branches, Radius match                         | R1                  | R2           | ~28 ED           | R2 Operational SLA & Socket auth test suites pass                                  |
| **Ph 15–16**     | **EPIC-18 to 19:** R3 Expansion (Post-Validation)        | Payment gateway + Double-Entry Financial Ledger, Resource/Equipment Sharing bounded context, PWA/Regional i18n                                                                                 | R2 + Biz Validation | R3           | ~35+ ED          | Separate feasibility & legal compliance gate passed                                |

### 12.3 Critical Path & Timeline Projection

_(Note on Phase Ordering: **Phase 12 Analytics & Reporting** is P1 and ships in **R2** post-MVP, whereas **Phases 13–14 Hardening & Packaging** run immediately after Phase 11 to satisfy Gate D for **R1 MVP**.)_

```mermaid
flowchart LR
    P0["Ph 0: Spec, ADRs & Gates A/B (5 ED)"] --> P1["Ph 1: Monorepo, Docker & CI (4 ED)"]
    P1 --> P2["Ph 2: IAM, Auth & RBAC (7 ED)"]
    P2 --> P3["Ph 3: Profiles, Orgs & KYC (8 ED)"]
    P2 --> P9["Ph 9: Outbox & Notifications (5 ED)"]
    P3 --> P4["Ph 4: Catalogue & PIN Areas (5 ED)"]
    P3 --> P5["Ph 5: Availability & Slots (5 ED)"]
    P4 & P5 --> P6["Ph 6: Requests & Matching - Crit Path (7 ED)"]
    P6 --> P7["Ph 7: Quotations & Change Orders - Crit Path (6 ED)"]
    P7 --> P8["Ph 8: Bookings & Execution - Crit Path (9 ED)"]
    P8 & P9 --> P10["Ph 10: Reviews, Disputes & Support (6 ED)"]
    P10 --> P11["Ph 11: Trust, Safety & Admin (5 ED)"]
    P11 --> P13["Ph 13: Hardening, k6, ZAP & E2E (6 ED)"]
    P13 --> P14["Ph 14: Docker Packaging & Gate D (3 ED)"]
    P14 --> R2["R2 Maturity: Ph 12 Analytics, Chat, Warranty Claims (~28 ED)"]
    R2 --> R3["R3 Expansion: Ph 15-16 Ledger, Payments, Resource Sharing (~35+ ED)"]
```

| Delivery Track                                                        | Parallelism                                             | Calendar Target to Gate D (MVP) | Recommended Sprint Cadence     |
| --------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------- | ------------------------------ |
| **Solo Full-Stack Engineer**                                          | Sequential + 20% context-switch buffer                  | **~20–22 Weeks (~5 Months)**    | 2-week sprints (10–11 sprints) |
| **Small Squad (3 Engineers: Backend/DB, Frontend/UX, Full-Stack/QA)** | Parallelized after Ph 2 (`Ph 4/5/9` and UI/API overlap) | **~11–13 Weeks (~3 Months)**    | 2-week sprints (6 sprints)     |

### 12.4 Stage-Gate Sign-Off Protocol (Sec 34.2)

| Gate       | Timing                 | Mandatory Evidence Required to Pass                                                                                                                                                                                        |
| ---------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Gate A** | End of Ph 0 (Business) | Operating Model (Hybrid A+C) signed; pilot city + 4 categories selected; operating policies (`system_policies`) approved; MVP scope frozen; Business Assumptions Register initialized.                                     |
| **Gate B** | End of Ph 0 (Tech)     | ADRs 001–019 committed; all 5 state machines + transition tables verified; RBAC matrix approved; R1 64-table ERD reviewed; `packages/contracts` initial structure & STRIDE Threat Model signed off.                        |
| **Gate C** | Pre-Ph 2 / Ph 1 Exit   | 11 core UX wireframes reviewed; WCAG 2.2 AA checklist active; local Docker Compose (`infra:up` -> `migrate` -> `seed` -> `test`) passes on clean environment; GitHub Actions CI green.                                     |
| **Gate D** | End of Ph 14 (Release) | All 24 mandatory security/concurrency/integrity test scenarios pass; Playwright 14-step Release Acceptance passes; k6 report documented; backup/restore drill log signed; runbooks ready; zero Critical/High open defects. |

### 12.5 Sprint Allocation & Documentation Deliverables Matrix (Sec 15 & Sec 35)

| 2-Week Sprint (Squad / Solo)         | Phases Covered         | Demoable Increment & Created `docs/` Artifacts (Only created when populated — Sec 35)                                                                                                                                         |
| ------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sprint 0** (Squad S0 / Solo S0)    | Ph 0 + Ph 1            | Gates A/B/C passed; `docs/business/*`, `docs/architecture/adr/*`, `docs/security/threat-model.md`, `docs/design/*`, `docs/operations/local-development.md`; CI & Docker Compose live                                          |
| **Sprint 1** (Squad S1 / Solo S1–S2) | Ph 2 (+ Ph 9 skeleton) | End-to-end Auth, Session Rotation, RBAC, Outbox skeleton; `docs/api/authentication.md`, `docs/security/permissions-matrix.md`                                                                                                 |
| **Sprint 2** (Squad S2 / Solo S3–S4) | Ph 3 + Ph 4 + Ph 5     | Org invites, Technician KYC upload & Admin approval, Service Catalogue SSR discovery, Availability slots; `docs/security/secure-upload-policy.md`, `docs/database/erd.md`                                                     |
| **Sprint 3** (Squad S3 / Solo S5–S6) | Ph 6 + Ph 7            | Customer 4-step Repair Request wizard, Deterministic Matching, Technician Opportunity Inbox, Itemized Quotes & Revisions; `docs/product/business-rules.md`                                                                    |
| **Sprint 4** (Squad S4 / Solo S7–S8) | Ph 8 + Ph 9 (full)     | Atomic Booking confirmation (`btree_gist`), Change Orders, Job Evidence & Warranty Snapshots, Outbox/BullMQ In-App & Mailpit notifications; `docs/architecture/event-catalogue.md`                                            |
| **Sprint 5** (Squad S5 / Solo S9)    | Ph 10 + Ph 11          | Post-completion Reviews, Independent Disputes, Support Tickets, Trust flags, Admin Ops Queues & Audit Log UI; `docs/security/privacy-and-retention.md`                                                                        |
| **Sprint 6** (Squad S6 / Solo S10)   | Ph 13 + Ph 14          | Playwright 14-step Release Acceptance, k6 load report, OWASP ZAP scan, Docker prod build, Backup/Restore drill; `docs/testing/*`, `docs/operations/backup-restore.md`, `docs/operations/incident-management.md` -> **Gate D** |

---

## 13. Engineering Governance, Risk Register, RACI & Immediate Action Plan

### 13.1 Git, PR & Release Management

- **Branching Model:** Trunk-based (`main` protected, zero direct pushes once Ph 1 CI is live). Short-lived branches: `feat/<epic>-<slug>`, `fix/<scope>-<slug>`, `chore/<slug>`, `docs/<slug>`.
- **Commit Standard:** Conventional Commits (`feat(bookings): enforce btree_gist overlap constraint`) enforced via `commitlint` + `husky`.
- **Definition of Ready (DoR):** Story has Actor/Permissions, State Transitions, OpenAPI contract diff, Data model impact, Error codes, Security/Privacy note, and Test scenarios before coding starts.
- **Definition of Done (DoD):** Code + Migration + RBAC enforcement + Zod/OpenAPI sync + Unit & Real-PG Integration tests + UI loading/error/empty/a11y states + Redacted logging + Zero lint/type errors + Updated `docs/` + Green CI.

### 13.2 Quantified Risk Register

| ID       | Risk                                                                 | L (1–5) | I (1–5) | Score         | Early Trigger                                                | Mitigation & Contingency                                                                                     |
| -------- | -------------------------------------------------------------------- | ------- | ------- | ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| **R-01** | Scope explosion across 37 spec sections prevents MVP completion      | 4       | 5       | **20 (Crit)** | Adding R2/R3 tables/screens before Ph 8 completes            | Freeze R1 strictly to 64 tables; enforce Gate A; move all P1/P2 items to backlog milestones.                 |
| **R-02** | Concurrent double-booking or slot race condition                     | 3       | 5       | **15 (High)** | Booking failures or overlapping tech appointments in testing | PostgreSQL `btree_gist` exclusion constraint + `FOR UPDATE` locking order + parallel `Promise.all` CI tests. |
| **R-03** | Cross-tenant / IDOR data leakage (Org B views Org A or private KYC)  | 3       | 5       | **15 (High)** | Any repository query missing `organization_id` or `owner_id` | Mandatory `ActorContext` parameter on repository methods + negative BOLA tests on every route.               |
| **R-04** | Supply chicken-and-egg (zero technicians responding to requests)     | 4       | 4       | **16 (High)** | Opportunity response rate < 40% in pilot                     | Recruit & verify 20–50 pilot supply technicians manually before demand launch (Sec 33.2).                    |
| **R-05** | Local dev machine resource starvation (Docker + Next + API + ClamAV) | 3       | 3       | **9 (Med)**   | Builds OOM or swap thrashing on 8–16GB RAM                   | Keep ClamAV optional under `--profile security`; cap PG (`512M`) & Valkey (`128M`) memory in Compose.        |
| **R-06** | OpenAPI / Frontend / Backend schema drift                            | 3       | 4       | **12 (Med)**  | Frontend runtime 400/500 payload mismatches                  | Single-source Zod schemas in `packages/contracts` + CI OpenAPI drift failure check.                          |
| **R-07** | Redis/Valkey loss drops queued notifications or expiries             | 2       | 4       | **8 (Low)**   | Queue worker crash or Valkey restart                         | Transactional `outbox_events` in PostgreSQL guarantees full replay recovery even after `FLUSHALL`.           |
| **R-08** | Upload malware or EXIF privacy leak (customer home GPS in photos)    | 2       | 5       | **10 (Med)**  | Suspicious uploads or unstripped image metadata              | Magic-byte check + `sharp` image re-encoding (strips EXIF) + non-webroot authorized downloads.               |

### 13.3 RACI Governance Matrix

_(Adaptable: in Solo mode, the Lead Engineer fulfills Technical Architect, Backend/Frontend, and DevOps; Product Owner signs off Gate A & business rules.)_

| Deliverable / Gate                            | Product Owner      | Tech Lead / Architect | Backend / DB Eng | Frontend / UX Eng | QA / Security Reviewer |
| --------------------------------------------- | ------------------ | --------------------- | ---------------- | ----------------- | ---------------------- |
| Gate A (Operating Model & MVP Freeze)         | **A / R**          | **C**                 | I                | C                 | I                      |
| Gate B (ADRs, ERD, State Machines, Contracts) | **C**              | **A / R**             | **R**            | **C**             | **C**                  |
| Threat Model & RBAC Matrix                    | I                  | **A**                 | **R**            | I                 | **R**                  |
| UX Wireframes & Accessibility Spec            | **C**              | I                     | I                | **A / R**         | **C**                  |
| Vertical Feature Slices (Ph 2–11)             | **C** (Acceptance) | **A**                 | **R**            | **R**             | **C**                  |
| Gate D Release & Restore Drill                | **A**              | **R**                 | **R**            | **R**             | **R**                  |

---

### 13.4 Immediate Next 14-Day Action Plan (Kickoff Sprint 0)

Do **not** write feature code until Days 1–7 (Phase 0 / Gate A & B) are committed:

1. **Days 1–2 (Gate A Business Ratification):**
   - Finalize Controlled Hybrid (A+C) operating model rules, select the 1 Indian pilot city + PIN codes + 4 service categories, populate `docs/business/operating-policies.md` (TTLs, cancellation window, warranty days) and `docs/business/business-assumptions.md`.
2. **Days 3–5 (Gate B Architecture & Data Freeze):**
   - Initialize `git` repo in `/home/prasanta/Documents/projects/FixLoop`.
   - Author MADR files for ADRs 001–019 in `docs/architecture/adr/`.
   - Finalize the R1 64-table ERD, exact state transition tables, RBAC permission matrix, and STRIDE Threat Model in `docs/`.
3. **Days 6–7 (Gate C UX Wireframes):**
   - Create low-fidelity flows/wireframes for the 11 core journeys (`docs/design/`) and lock the Next.js App Router route map + Tailwind/shadcn token definitions.
4. **Days 8–12 (Phase 1 Repository & Infrastructure Bootstrap):**
   - Scaffold `pnpm` + Turborepo workspace (`apps/web`, `apps/api`, `packages/contracts`, `packages/config`, `packages/logger`, `packages/shared-kernel`, `packages/ui`).
   - Provision `docker-compose.yml` (`postgres:16-alpine` with `btree_gist`, `valkey:8-alpine`, `mailpit`), Drizzle migration toolchain, Pino logger with redaction, `/health/live` & `/health/ready`, and GitHub Actions CI.
5. **Days 13–14 (Gate A/B/C Sign-Off & Phase 2 Launch):**
   - Run clean-clone verification check (`pnpm infra:up && pnpm db:migrate && pnpm db:seed && pnpm test:all`).
   - Formally sign off Gates A, B, and C, and begin **Phase 2 (IAM, Auth & RBAC vertical slice)**.

### 13.5 Compliance Verification Against All 15 Execution Rules (Sec 21)

- Rules 1–4 (Gate discipline, anti-bloat, honest metrics/local scope): Enforced via Gate A/D sign-offs and explicit local-first docs.
- Rules 5–8 (No microservices, no client-trusted auth, no Redis SoR, no silent quote/booking mutation): Enforced via ESLint boundaries, `ActorContext` repositories, PostgreSQL `btree_gist` + DB immutability triggers, and `outbox_events`.
- Rules 9–15 (Concurrency tests, PII log redaction, zero mandatory paid SaaS, phase exit gates, aligned docs, ADRs, small & tested > large & broken): Enforced via CI 90% critical-module coverage thresholds, Pino redaction rules, Valkey+Mailpit+LocalStorage stack, and Sprint-by-Sprint `docs/` matrix.
