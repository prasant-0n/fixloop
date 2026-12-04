# FixLoop --- Product Requirements & Engineering Specification

**Document type:** Product Requirements Document (PRD) + Software
Requirements Specification (SRS) + Technical Architecture Baseline\
**Product:** FixLoop\
**Version:** 2.0\
**Status:** Proposed baseline --- requires validation before
implementation\
**Initial market:** India\
**Architecture:** Modular monolith\
**Target delivery:** Zero-cost development and local-first deployment\
**Primary stack:** React/Next.js, TypeScript, Node.js, Express,
PostgreSQL, Drizzle ORM, Redis, BullMQ\
**Last updated:** 4 December 2026

------------------------------------------------------------------------

## 0. How to use this document

This document is the single source of truth for product scope, business
rules, architecture, implementation standards and delivery criteria for
FixLoop.

Follow it in this order:

1.  Review and approve the product scope and explicit assumptions.
2.  Convert the requirements into epics, user stories and acceptance
    criteria.
3.  Complete domain modelling, ERD, permissions matrix and
    state-transition specifications.
4.  Agree API contracts before implementing dependent frontend
    workflows.
5.  Implement one vertical business capability at a time.
6.  Add automated tests and security controls with each capability---not
    at the end.
7.  Update this document when a decision changes. Record material
    decisions in Architecture Decision Records (ADRs).
8.  Do not mark a phase complete until its Definition of Done is
    satisfied.

### Requirement labels

-   **P0 --- MVP / mandatory:** Required for a coherent, safe core
    marketplace.
-   **P1 --- Mature marketplace:** Important for operational maturity;
    implement after core workflows.
-   **P2 --- Later release:** Valuable expansion; not a dependency for
    the initial MVP.
-   **NFR --- Non-functional requirement:** Quality, security,
    reliability or operational requirement.

The labels are planning priorities, not permission to ignore security or
correctness. Security, privacy, authorization, data integrity and
testing apply to every release.

------------------------------------------------------------------------

# 1. Product overview

## 1.1 Product vision

FixLoop is a local repair-services marketplace that connects customers
who need repair or maintenance work with verified technicians and
service-provider businesses. Customers can describe a problem, receive
quotations, schedule work, track job progress, communicate with
providers and submit feedback.

A later product release may extend FixLoop into a community
resource-sharing platform where users and organizations can list, lend,
borrow and return equipment.

## 1.2 Problem statement

Customers can struggle to identify trustworthy local professionals,
compare service estimates, coordinate appointments and resolve
service-quality disputes. Independent technicians may lack a structured
channel for acquiring and managing jobs. Small service businesses may
lack centralized tools for staff, bookings and service performance.

FixLoop aims to provide a consistent workflow and an auditable record
from service request through completion.

## 1.3 Product positioning

-   **Category:** Local services marketplace / service operations
    platform.
-   **Initial platform:** Responsive web application, with PWA/mobile
    support considered later.
-   **Initial geography:** India; launch coverage should be configured
    rather than hardcoded.
-   **Initial language:** English. Internationalization and Indian
    regional languages are future capabilities.
-   **Initial business model:** Marketplace. Commission, subscriptions
    and payment collection are future commercial decisions.
-   **Initial payment scope:** No live payment processing in the MVP.
    Store no card or bank credentials.

## 1.4 Product goals

1.  Allow a customer to create and track a repair request.
2.  Allow eligible technicians to discover and respond to suitable work.
3.  Prevent double assignment and conflicting appointments.
4.  Support estimates/quotations and customer approval.
5.  Track a booking and job through explicit, auditable state
    transitions.
6.  Provide customer and technician communication and notifications.
7.  Give administrators tools for verification, moderation, support and
    disputes.
8.  Protect personal data and prevent cross-user and cross-organization
    access.
9.  Keep development reproducible and free of mandatory paid services.
10. Demonstrate professional software engineering practices.

## 1.5 Non-goals for the MVP

-   Live payment gateway, escrow, payouts or refunds.
-   Native Android/iOS applications.
-   Microservices, Kubernetes, Kafka or service mesh.
-   AI-based matching or AI customer support.
-   Guaranteed background checks or identity verification through paid
    third-party APIs.
-   Full equipment lending/resource-sharing workflow.
-   Public launch or production hosting as a prerequisite for portfolio
    demonstration.

------------------------------------------------------------------------

# 2. Users, actors and role model

## 2.1 Primary actors

  -----------------------------------------------------------------------
  Actor                   Description             Core needs
  ----------------------- ----------------------- -----------------------
  Guest                   Unauthenticated visitor Discover services and
                                                  understand the platform

  Customer                Person requesting a     Create requests,
                          service                 compare estimates, book
                                                  and track jobs

  Technician              Independent service     Maintain profile,
                          professional            availability and accept
                                                  jobs

  Service Provider        Business supplying      Manage organization,
                          services                staff, services and
                                                  bookings

  Provider Manager        Authorized organization Manage assigned
                          operator                organization operations

  Moderator               Trust and content       Review reports,
                          reviewer                profiles and
                                                  inappropriate content

  Support Agent           Customer-support        Manage tickets and
                          operator                escalate cases

  Admin                   Platform operator       Manage platform users,
                                                  catalog, verification
                                                  and operations

  Super Admin             Platform governance     Manage privileged
                          operator                administration and
                                                  system configuration
  -----------------------------------------------------------------------

A person may have more than one role if the product policy allows it. Do
not assume one account equals one role. Model role assignments
explicitly and authorize each action using permissions and resource
ownership.

## 2.2 Suggested permissions model

Use RBAC plus resource-level authorization and organization scoping.

Core entities:

-   `users`
-   `roles`
-   `permissions`
-   `role_permissions`
-   `user_role_assignments`
-   `organization_members`
-   `organization_invitations`

A permission should represent an action on a resource, for example:

-   `repair_request:create`
-   `repair_request:read:own`
-   `repair_request:read:assigned`
-   `booking:accept:assigned`
-   `booking:cancel:own`
-   `technician:verify`
-   `organization:manage:own`
-   `support_ticket:assign`
-   `audit_log:read`

The backend must enforce permissions. Hiding a button in the frontend is
not authorization.

### Role responsibility matrix

  ------------------------------------------------------------------------------------------------------------
  Capability            Customer   Technician       Provider   Moderator    Support         Admin  Super Admin
                                                     Manager                  Agent               
  ------------------- ---------- ------------ -------------- ----------- ---------- ------------- ------------
  Manage own profile         Yes          Yes            Yes         Yes        Yes           Yes          Yes

  Create repair              Yes           No    Optional by          No On behalf,    On behalf,   On behalf,
  request                                             policy                audited       audited      audited

  View own                   Yes     Assigned   Organization     Limited     Ticket   Operational   Privileged
  requests/bookings                      only          scope  case scope      scope         scope 

  Manage technician           No          Own   Organization          No         No        Policy       Policy
  availability                                   technicians                             override     override

  Accept assigned             No          Yes   Only through          No         No            No           No
  work                                        assigned staff                                      

  Manage organization         No           No            Own          No         No Limited admin   Governance
                                                organization                               action 

  Review verification         No           No             No    Optional         No           Yes          Yes
                                                               delegated                          
                                                                  review                          

  Moderate reports            No           No             No         Yes   Escalate           Yes          Yes

  Manage support             Own  Own tickets   Organization    Escalate        Yes           Yes          Yes
  tickets                tickets                     tickets                                      

  Manage platform             No           No             No          No         No    Restricted          Yes
  roles                                                                                           

  Read audit logs             No Own relevant            Own  Case scope Case scope    Authorized   Authorized
                                     activity   organization                                scope        scope
                                         only       scope if                                      
                                                   permitted                                      
  ------------------------------------------------------------------------------------------------------------

This matrix is an initial policy. Final permissions must be specified at
action and resource level before implementation.

## 2.3 Organization and tenant isolation

Service-provider businesses are organizations. Organization-owned
records must carry an `organization_id` where applicable.

Requirements:

-   A provider manager can access only organizations to which they are
    assigned.
-   A provider manager can manage only technicians and bookings within
    the authorized organization.
-   Organization membership must be revocable.
-   Invitations must expire and be single-use.
-   Staff permissions must be scoped to an organization.
-   A technician may be independent, belong to one provider, or work
    with multiple providers only if explicitly supported by the business
    model.
-   Cross-organization access must be denied by default.
-   Tenant scope must be enforced in service/repository queries and
    tested. Do not rely on frontend filtering.

For the MVP, use logical tenant isolation in a shared PostgreSQL
database with `organization_id` scoping. Do not introduce
schema-per-tenant or database-per-tenant complexity without a
demonstrated requirement.

------------------------------------------------------------------------

# 3. Product domains and feature catalogue

The system is organized into logical business domains. These are modules
inside one deployable modular monolith, not separate microservices.

## 3.1 Identity and Access Management --- P0

Features:

-   Customer, technician and provider account registration.
-   Login and logout.
-   Email verification.
-   Phone verification using a development adapter initially; no paid
    SMS dependency.
-   Password hashing using Argon2id or appropriately configured bcrypt.
-   Short-lived access tokens.
-   Rotating refresh tokens with reuse detection.
-   Session and device listing.
-   Revoke one session or all sessions.
-   Forgot-password and secure reset flow.
-   Login history and security events.
-   Rate limits on authentication and OTP-like flows.
-   Account suspension, reactivation and deactivation.
-   Account deletion request and policy-driven deletion/anonymization.
-   Role and permission assignments.
-   Privileged action audit trail.

Acceptance criteria:

-   Passwords and tokens are never stored in plaintext.
-   Refresh tokens are rotated and invalidated on logout/reuse
    detection.
-   A user cannot access another user's session or account settings.
-   Sensitive authentication endpoints are rate-limited.
-   Password reset tokens are single-use, short-lived and stored safely.
-   Privileged role changes are audited.

## 3.2 User and Profile Management --- P0

Features:

-   Profile name and contact details.
-   Profile image (optional).
-   Customer addresses and address labels.
-   Preferred language and notification preferences.
-   Profile completion indicator.
-   Account status.
-   Consent and privacy preference records.
-   User data export/deletion request workflow, subject to applicable
    policy.
-   Address selection for a service request.
-   Avoid exposing exact residential addresses to technicians before the
    business workflow requires it.

## 3.3 Organization Management --- P0 for provider accounts; advanced features P1

Features:

-   Business registration.
-   Organization profile and contact details.
-   Business verification submission.
-   Organization status.
-   Branch/location management (P1).
-   Member invitations and membership management.
-   Provider Manager role.
-   Staff and technician directory.
-   Organization-level service offerings.
-   Organization-level booking view.
-   Organization settings.
-   Organization audit history.
-   Staff removal and permission changes.

## 3.4 Technician Management and Verification --- P0

Features:

-   Technician onboarding.
-   Skills and service categories.
-   Experience description.
-   Work portfolio (optional).
-   Service area and travel radius/configuration.
-   Availability and working schedule.
-   Independent or organization affiliation.
-   Verification document submission.
-   Verification review queue.
-   Approval, rejection and resubmission.
-   Verification expiry tracking where relevant.
-   Suspension and reactivation.
-   Performance history.
-   Technician public profile with controlled disclosure.
-   Technician status: onboarding, pending verification, approved,
    rejected, suspended, inactive.

Do not claim that a document upload is equivalent to a legally valid
background check. Verification scope and evidence must be described
accurately.

## 3.5 Service Catalogue and Pricing --- P0

Features:

-   Service categories and subcategories.
-   Service descriptions and eligibility.
-   Skills mapped to services.
-   Active/inactive catalogue status.
-   Provider-specific service offerings.
-   Pricing model:
    -   Fixed price.
    -   Hourly price.
    -   Inspection/visit charge.
    -   Quote required.
-   Labour and material estimate line items.
-   Currency (initially INR; use explicit currency fields).
-   Tax configuration only when legally and operationally defined.
-   Pricing validity and version history.
-   Service duration estimate.
-   Optional customer-facing service guidance.

The catalogue must not imply that an estimate is a guaranteed final
price unless the pricing policy explicitly says so.

## 3.6 Service Area and Location --- P0 basic, P1 advanced

Features:

-   Country, state, city and PIN/postal code.
-   Customer service addresses.
-   Technician service coverage.
-   Provider service coverage.
-   Optional radius-based coverage.
-   Location-based search filters.
-   Service-area validation before request submission.
-   Approximate location display before assignment where possible.
-   Exact address disclosure only to authorized parties at the
    appropriate workflow stage.

MVP can use city/PIN-code matching. Maps/geocoding APIs are not
required. Do not make paid map services a dependency.

## 3.7 Availability and Scheduling --- P0

Features:

-   Weekly working hours.
-   Break periods.
-   Holidays.
-   One-off blocked periods.
-   Time zone handling.
-   Service duration and travel buffer.
-   Maximum daily workload (optional policy).
-   Existing booking conflict checks.
-   Appointment slot selection.
-   Rescheduling request and approval.
-   No-show tracking.
-   Availability exceptions.
-   Booking expiration.

Rules:

-   Store timestamps consistently (UTC in persistence where practical)
    and render in the relevant local time zone.
-   Use database-level constraints/transactional checks where needed to
    prevent overlapping assignments.
-   Do not trust a slot merely because it appeared available in a prior
    frontend response.
-   Revalidate availability at booking confirmation.

## 3.8 Repair Request Management --- P0

Features:

-   Create draft and submit request.
-   Service category.
-   Problem title and description.
-   Photos/attachments.
-   Customer-selected service address.
-   Preferred time windows.
-   Urgency classification with clear definitions.
-   Request history.
-   Edit/cancel rules before matching/booking.
-   Request status and timeline.
-   Duplicate request safeguards.
-   Customer-visible status and next action.
-   Admin review/flagging where necessary.

## 3.9 Matching and Discovery --- P0 basic, P1 advanced

MVP matching inputs:

-   Service skill/category.
-   Technician approval/status.
-   Service area compatibility.
-   Availability.
-   Organization eligibility.
-   Technician workload.
-   Customer-selected preferences, if supported.

Matching should be explainable and deterministic initially. Do not claim
AI matching. Store matching outcomes and reasons where operationally
useful.

P1 enhancements:

-   Distance weighting.
-   Response and completion history.
-   Customer rating with safeguards against unfair feedback loops.
-   Provider capacity.
-   Matching experiments and configurable weights.

## 3.10 Quotation and Estimate Management --- P0

Features:

-   Technician/provider reviews request.
-   Create estimate.
-   Labour, material, visit and other line items.
-   Notes and exclusions.
-   Estimate total and currency.
-   Estimate validity/expiry.
-   Submit to customer.
-   Customer accepts or rejects.
-   Request revision.
-   Version history.
-   Accepted estimate snapshot linked to booking.
-   Additional-work/change-order request after work begins.

Rules:

-   Accepted quotations must be immutable snapshots; revisions create a
    new version.
-   A customer must explicitly approve a changed price before chargeable
    additional work.
-   No live payment is implied in MVP.
-   Estimate and invoice are distinct records.

## 3.11 Booking Management --- P0

Features:

-   Create booking from an accepted quotation or defined fixed-price
    workflow.
-   Technician assignment.
-   Provider assignment where applicable.
-   Acceptance/confirmation.
-   Appointment date/time.
-   Rescheduling.
-   Cancellation and reasons.
-   Expiration.
-   No-show handling.
-   Booking history.
-   Idempotent booking creation.
-   Concurrency-safe assignment.
-   Booking event timeline.

Critical rule: two technicians must never be assigned the same exclusive
booking. Use database transactions, appropriate row locking/constraints
and idempotency. The application must re-check authorization and
availability inside the transaction.

## 3.12 Job Execution and Completion --- P0

Features:

-   Technician marks work started.
-   Status updates.
-   Work notes.
-   Before/after evidence (optional policy).
-   Material/extra-work notes.
-   Completion submission.
-   Customer confirmation or dispute.
-   Completion timestamp.
-   Job history.
-   Completion evidence access control.

## 3.13 Communication and Messaging --- P1 (basic notifications remain P0)

Features:

-   Customer-technician conversation linked to a booking/request.
-   Message history.
-   Read state.
-   Attachment support subject to security validation.
-   Report/block functionality.
-   Message retention policy.
-   Real-time updates using Socket.IO if justified.
-   Access limited to participants and authorized support staff.

Do not expose personal contact information unnecessarily. Messaging is
not a substitute for an auditable booking record.

## 3.14 Notification Management --- P0 in-app, P1 email/realtime

Features:

-   In-app notifications.
-   Notification templates.
-   Read/unread state.
-   User preferences.
-   Notification history.
-   Delivery attempts and outcomes.
-   Retry with bounded backoff.
-   Failed-delivery monitoring.
-   Event-triggered notifications.
-   Email adapter, with local development logging when no provider is
    configured.

Important events:

-   Email/phone verification.
-   Technician verification status.
-   Repair request submitted.
-   Matching opportunity.
-   Quotation submitted/accepted/rejected/revised.
-   Booking confirmed/rescheduled/cancelled.
-   Job started/completed.
-   Dispute opened/updated/resolved.
-   Support ticket update.
-   Account security event.

Use an outbox pattern for important events: persist the domain change
and outbox event in the same database transaction, then publish
asynchronously. Consumers must be idempotent.

## 3.15 Reviews and Reputation --- P1

Features:

-   Review only after eligible completed booking.
-   Rating and written feedback.
-   One review per eligible booking, subject to policy.
-   Edit window/policy.
-   Report review.
-   Moderation workflow.
-   Provider/technician rating aggregation.
-   Review response (optional).
-   Abuse and suspicious-pattern monitoring.

Do not allow administrators to silently alter customer reviews. All
moderation actions must be auditable.

## 3.16 Disputes and Resolution --- P0 basic, P1 mature

Features:

-   Open dispute against eligible booking.
-   Dispute reason/category.
-   Description and evidence.
-   Case owner/assignment.
-   Status and timeline.
-   Internal notes separated from customer-visible messages.
-   Request additional information.
-   Resolution outcome and reason.
-   Escalation.
-   Audit trail.

Dispute lifecycle is separate from booking lifecycle. A booking can be
completed while a dispute remains open.

## 3.17 Customer Support --- P0 basic

Features:

-   Create support ticket.
-   Ticket category and priority.
-   Ticket status.
-   Assignment to support agent.
-   Customer-visible messages.
-   Internal notes.
-   Escalation.
-   SLA timestamps and breach indicators.
-   Ticket history.
-   Link ticket to user, request, booking or dispute.

## 3.18 Trust, Safety and Fraud Prevention --- P0 baseline, P1 enhanced

Features:

-   User reporting.
-   Block users.
-   Report content/messages.
-   Verification review.
-   Suspicious activity rules.
-   Repeated failed booking detection.
-   Excessive authentication/OTP attempt detection.
-   Duplicate or spam request flags.
-   Suspicious review pattern flags.
-   Account takeover indicators.
-   Admin investigation records.
-   Suspension/restriction workflows.
-   Verification expiry alerts.

Use deterministic rules initially. AI-based fraud detection is not an
MVP dependency.

## 3.19 Payments, Billing and Invoices --- P2

Future capabilities:

-   Payment intent and transaction records.
-   Payment provider integration.
-   Refund workflow.
-   Provider payouts.
-   Platform commission.
-   Invoice generation.
-   Tax information and applicable compliance.
-   Reconciliation.
-   Payment webhook signature verification.
-   Idempotent payment processing.
-   Failed/partial/refunded states.

Do not store card numbers, CVV, banking passwords or other payment
credentials. Use a compliant payment provider if this domain is
introduced.

## 3.20 Resource Sharing --- P2

Separate bounded domain, introduced after the core service marketplace:

-   Equipment/resource listings.
-   Owner/provider profile.
-   Availability calendar.
-   Borrow request.
-   Approval/rejection.
-   Reservation period.
-   Pickup/return workflow.
-   Condition tracking.
-   Damage/loss report.
-   Borrowing history.
-   Dispute handling.
-   Optional deposit/payment integration later.

## 3.21 Analytics and Reporting --- P1

Customer metrics:

-   Requests created.
-   Bookings completed/cancelled.
-   Service history.
-   Rating history.
-   Spending only after payment records exist.

Technician metrics:

-   Opportunities received.
-   Acceptance/rejection rate.
-   Completion rate.
-   Cancellation/no-show rate.
-   Response time.
-   Average rating.
-   Earnings records only when the financial model exists.

Provider metrics:

-   Active technicians.
-   Booking volume.
-   Completion/cancellation rate.
-   Service category performance.
-   Workload and capacity.

Platform metrics:

-   Registered and active users.
-   Verified technicians.
-   Active providers.
-   Requests and bookings.
-   Completion rate.
-   Dispute rate.
-   Support volume and SLA.
-   Demand by service and geography.

Clearly distinguish bookings, quoted value, collected payments, refunds
and recognized revenue. A completed booking is not proof of payment or
revenue.

## 3.22 Administration and Governance --- P0

Features:

-   Admin dashboard.
-   User search and account status management.
-   Technician/provider verification queue.
-   Service category management.
-   Booking/request oversight.
-   Reports and moderation.
-   Support and dispute queues.
-   Configurable policies.
-   Role/permission administration.
-   Audit-log search with access control.
-   Operational reporting.
-   Reason-required privileged actions.

Super Admin should be tightly restricted. Sensitive user data must not
be visible merely because a user has an admin role; use least privilege
and audited access.

## 3.23 Audit, Compliance and System Operations --- P0 baseline

Features:

-   Audit important security and business actions.
-   Record actor, action, target, timestamp, request/correlation ID and
    relevant metadata.
-   Do not log passwords, access tokens, refresh tokens, OTPs or
    unnecessary sensitive PII.
-   Data retention and deletion policy.
-   Privacy notice and consent records.
-   Health/readiness endpoints.
-   Queue failure visibility.
-   Database and Redis health checks.
-   Backup and restore procedure.
-   Error and performance monitoring.

------------------------------------------------------------------------

# 4. Core end-to-end workflows

## 4.1 Customer repair request

1.  Customer registers/logs in.
2.  Customer selects a service category.
3.  Customer enters problem details.
4.  Customer adds optional images.
5.  Customer selects an address and preferred time window.
6.  Backend validates service coverage and request data.
7.  Request is persisted with an initial state and audit event.
8.  Matching process identifies eligible technicians/providers.
9.  Eligible parties receive an opportunity notification.
10. Customer can view progress without seeing unauthorized technician
    data.

Acceptance criteria:

-   Invalid/inactive service categories are rejected.
-   Address ownership is verified.
-   Uploads are validated and stored safely.
-   Duplicate submissions are handled idempotently where appropriate.
-   Customer can read only their own requests.
-   Request state changes are validated by the backend.

## 4.2 Matching and quotation

1.  Eligible technician/provider reviews request.
2.  They submit an estimate with itemized costs and validity.
3.  Customer receives notification.
4.  Customer accepts, rejects or requests revision.
5.  Accepted quotation is snapshotted.
6.  Booking workflow begins.

Acceptance criteria:

-   Only eligible, approved technicians/providers can quote.
-   A quotation cannot be modified after acceptance; create a new
    revision.
-   Customer approval is explicit.
-   Expired quotations cannot be accepted.
-   All price changes are auditable.

## 4.3 Booking acceptance and assignment

1.  System creates a pending booking or assignment offer according to
    the selected marketplace policy.
2.  Technician/provider accepts within the allowed time.
3.  Backend opens a database transaction.
4.  Backend revalidates booking state, technician eligibility and
    availability.
5.  Backend atomically assigns the technician.
6.  Booking state and outbox event are committed.
7.  Notifications are delivered asynchronously.

Acceptance criteria:

-   Concurrent acceptance cannot create duplicate exclusive assignments.
-   Repeated requests do not create duplicate bookings.
-   A technician cannot accept work outside their
    organization/eligibility scope.
-   Failed transactions leave no partial assignment.
-   Customer and technician see consistent booking state.

## 4.4 Job execution and completion

1.  Assigned technician starts the job.
2.  Backend validates the transition.
3.  Technician records work progress.
4.  Additional work/price changes require a change order and customer
    approval.
5.  Technician submits completion.
6.  Customer confirms or opens a dispute within policy.
7.  Booking becomes completed when the defined completion rule is
    satisfied.

## 4.5 Cancellation and rescheduling

Support cancellation by customer and technician subject to policy.

Capture:

-   Actor.
-   Reason code and optional description.
-   Timestamp.
-   Booking state at cancellation.
-   Policy applied.
-   Any penalty/fee calculation (future, not charged in MVP).

Rescheduling must create a proposed time change and revalidate
availability. Do not silently overwrite historical appointment data.

## 4.6 Verification

1.  Technician/provider submits required information and documents.
2.  System records submission and status.
3.  Authorized reviewer checks the submission.
4.  Reviewer approves, rejects or requests resubmission with reason.
5.  System records reviewer and decision.
6.  User is notified.
7.  Expiry/reverification is handled according to policy.

Private documents must be stored outside public web roots and delivered
only through authorized access.

## 4.7 Support and dispute

-   A customer or technician creates a ticket/dispute.
-   The system validates eligibility and evidence.
-   A support agent receives the case.
-   Internal notes remain private.
-   Customer-visible updates are separated.
-   Escalation and resolution are recorded.
-   Every privileged decision is audited.

------------------------------------------------------------------------

# 5. State machines and business rules

Do not combine request, quotation, booking, job and dispute state into
one status column. Each has its own lifecycle.

## 5.1 Repair request lifecycle

Suggested states:

``` text
DRAFT
  -> SUBMITTED
  -> MATCHING
  -> QUOTATION_PENDING
  -> QUOTATION_ACCEPTED
  -> BOOKING_CREATED

Possible terminal/exception states:
CANCELLED
EXPIRED
CLOSED
```

The exact transition graph must be approved before implementation. A
request may support multiple quotations, so quotation state should not
be inferred solely from request state.

## 5.2 Quotation lifecycle

``` text
DRAFT
  -> SUBMITTED
  -> ACCEPTED
  -> REJECTED
  -> EXPIRED
  -> SUPERSEDED
```

Revision creates a new quotation version or record linked to the
previous version.

## 5.3 Booking lifecycle

Suggested states:

``` text
PENDING_ACCEPTANCE
  -> CONFIRMED
  -> IN_PROGRESS
  -> COMPLETION_PENDING
  -> COMPLETED

Exception states:
CANCELLED
EXPIRED
NO_SHOW
```

Additional transitions such as reschedule pending should be represented
explicitly, either as a booking state where necessary or as a separate
rescheduling request entity. Do not overload status values with
unrelated concerns.

## 5.4 Dispute lifecycle

``` text
OPENED
  -> UNDER_REVIEW
  -> INVESTIGATION
  -> AWAITING_INFORMATION
  -> RESOLVED

Other possible outcomes:
REJECTED
CLOSED
ESCALATED
```

## 5.5 Account and verification states

Keep account status separate from verification status.

Account status examples:

``` text
PENDING_VERIFICATION
ACTIVE
SUSPENDED
DEACTIVATED
DELETION_PENDING
DELETED_OR_ANONYMIZED
```

Verification status examples:

``` text
NOT_SUBMITTED
PENDING
UNDER_REVIEW
APPROVED
REJECTED
REQUIRES_RESUBMISSION
EXPIRED
```

## 5.6 Business invariants

These invariants must be enforced in backend logic and, where possible,
database constraints:

1.  A user can access only resources they own or are explicitly
    authorized to access.
2.  Organization data is scoped to authorized memberships.
3.  Only eligible and approved technicians can accept work.
4.  An exclusive booking has at most one active assigned technician.
5.  Appointment availability is revalidated at confirmation.
6.  A completed booking cannot be cancelled through the ordinary
    cancellation workflow.
7.  An accepted quotation is immutable.
8.  Additional chargeable work requires customer approval.
9.  Only eligible completed bookings can receive reviews.
10. A user cannot review the same eligible booking multiple times.
11. Dispute status is independent of booking status.
12. Sensitive verification documents are not publicly accessible.
13. Important state changes create audit/history records.
14. Queue/event processing is idempotent.
15. Financial records, when introduced, must be immutable or corrected
    through explicit adjustment records---not silently overwritten.

------------------------------------------------------------------------

# 6. Data architecture

## 6.1 Database choice

Use PostgreSQL as the authoritative system of record.

Use Drizzle ORM for schema definitions, typed queries and migrations.
Use explicit SQL where it improves clarity or is required for
constraints, locking or advanced queries.

Redis is for ephemeral/cache/queue coordination use cases. It is not the
source of truth for users, bookings, quotations or financial records.

## 6.2 Proposed entity catalogue

This is a domain-level inventory, not a final ERD. Define columns,
types, constraints, indexes, retention and relationships during the
database design phase.

### Identity and access

-   `users`
-   `user_profiles`
-   `user_sessions`
-   `roles`
-   `permissions`
-   `role_permissions`
-   `user_role_assignments`
-   `email_verification_tokens`
-   `password_reset_tokens`
-   `login_events`
-   `consent_records`

### Customer and address

-   `customer_profiles`
-   `user_addresses`

### Organizations

-   `organizations`
-   `organization_branches`
-   `organization_members`
-   `organization_invitations`
-   `organization_verification_documents`

### Technician

-   `technician_profiles`
-   `technician_skills`
-   `technician_documents`
-   `technician_verification_reviews`
-   `technician_service_areas`
-   `technician_working_schedules`
-   `technician_availability_exceptions`

### Service catalogue and pricing

-   `service_categories`
-   `services`
-   `service_skills`
-   `provider_services`
-   `service_pricing_rules`
-   `service_pricing_versions`

### Requests, matching and quotations

-   `repair_requests`
-   `repair_request_attachments`
-   `matching_runs`
-   `matching_candidates`
-   `quotations`
-   `quotation_versions` or versioned quotation records
-   `quotation_items`
-   `change_orders`
-   `change_order_items`

### Booking and job execution

-   `bookings`
-   `booking_assignments`
-   `booking_events`
-   `booking_reschedule_requests`
-   `booking_cancellation_records`
-   `job_updates`
-   `job_attachments`
-   `no_show_records`

### Communication and notifications

-   `conversations`
-   `conversation_participants`
-   `messages`
-   `message_attachments`
-   `notifications`
-   `notification_preferences`
-   `notification_deliveries`
-   `notification_templates`
-   `outbox_events`

### Reviews, support and disputes

-   `reviews`
-   `review_reports`
-   `support_tickets`
-   `support_ticket_messages`
-   `support_ticket_assignments`
-   `disputes`
-   `dispute_evidence`
-   `dispute_events`
-   `user_reports`
-   `user_blocks`

### Platform operations

-   `audit_logs`
-   `idempotency_keys`
-   `system_settings`
-   `feature_flags`
-   `resource_listings` (future)
-   `resource_reservations` (future)
-   `resource_condition_reports` (future)

### Future financial domain

-   `payment_intents`
-   `payment_transactions`
-   `refunds`
-   `provider_payouts`
-   `platform_commissions`
-   `invoices`
-   `invoice_items`
-   `financial_adjustments`
-   `payment_webhook_events`

## 6.3 Database engineering standards

-   Use UUID or another consistent non-guessable identifier strategy.
-   Define primary keys, foreign keys, unique constraints and check
    constraints.
-   Use `NOT NULL` and sensible defaults intentionally.
-   Use `numeric/decimal` for money, never floating-point types.
-   Store currency explicitly (for example, `INR`).
-   Store timestamps consistently; use `timestamptz` for instants.
-   Use database transactions for multi-record business operations.
-   Add indexes based on query patterns, not guesswork.
-   Use composite indexes for common scoped queries, such as
    organization plus status plus creation time.
-   Use unique constraints for idempotency and one-review-per-booking
    rules.
-   Use soft deletion only where justified; define how it interacts with
    uniqueness and foreign keys.
-   Prefer explicit status/history records for auditable business
    workflows.
-   Use migrations committed to version control.
-   Never edit production schema manually without a migration.
-   Define retention, archival and deletion/anonymization rules.
-   Define backup and restore procedures.

## 6.4 Money and time rules

-   Money is represented using fixed-precision decimal values or integer
    minor units, with currency recorded.
-   Do not calculate totals using JavaScript floating-point arithmetic
    without a decimal-safe strategy.
-   Define rounding and tax rules explicitly before enabling billing.
-   Store timestamps as absolute instants and preserve the relevant time
    zone for appointment interpretation.
-   Validate daylight-saving/time-zone edge cases if supporting multiple
    regions.
-   Do not store a local date/time without enough context to interpret
    it.

------------------------------------------------------------------------

# 7. Backend architecture and engineering standards

## 7.1 Architecture choice

Use a **modular monolith** for the initial product.

Reasons:

-   Lower operational cost.
-   Easier local development.
-   Strong transactional consistency.
-   Fewer deployment and observability concerns.
-   Clear domain boundaries can be preserved.
-   Modules can be extracted later if real scaling/team boundaries
    justify it.

Do not split modules into microservices merely to appear
enterprise-grade.

## 7.2 Suggested repository layout

A pnpm monorepo is suitable:

``` text
fixloop/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   ├── config/
│   ├── contracts/
│   ├── validation/
│   ├── logger/
│   └── ui/                 # optional shared UI package
├── infra/
│   ├── docker/
│   └── scripts/
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── api/
│   ├── database/
│   ├── security/
│   ├── operations/
│   └── adr/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── .env.example
├── .gitignore
├── README.md
└── package.json
```

## 7.3 Backend module layout

Example for `repair-requests`:

``` text
modules/
  repair-requests/
    repair-request.routes.ts
    repair-request.controller.ts
    repair-request.service.ts
    repair-request.repository.ts
    repair-request.schema.ts
    repair-request.types.ts
    repair-request.policy.ts
    repair-request.events.ts
    repair-request.test.ts
```

Guidelines:

-   Routes define HTTP mapping and middleware.
-   Controllers translate HTTP input/output; keep business logic out.
-   Services enforce business use cases and transaction boundaries.
-   Repositories encapsulate persistence queries.
-   Schemas validate external input.
-   Policies centralize resource-level authorization where useful.
-   Events describe committed domain changes.
-   Tests cover module behavior and failure paths.

Avoid unnecessary abstraction. A repository interface for every trivial
query is not automatically better architecture. Keep dependencies
explicit and testable.

## 7.4 Request lifecycle

Recommended request pipeline:

``` text
HTTP Request
  -> Request ID / Correlation ID
  -> Security Headers
  -> CORS
  -> Rate Limiting
  -> Authentication
  -> Authorization
  -> Validation
  -> Controller
  -> Application Service
  -> Database / External Adapter
  -> Standard Response
  -> Structured Logging
```

The exact middleware order must account for proxy configuration,
preflight requests and public endpoints.

## 7.5 API standards

-   Prefix: `/api/v1`.
-   OpenAPI 3.x specification.
-   Consistent success/error response format.
-   Stable machine-readable error codes.
-   Request validation using Zod.
-   Explicit DTOs; do not expose database rows directly.
-   Pagination and bounded page sizes.
-   Whitelisted sorting and filtering.
-   Endpoint-specific rate limits.
-   Idempotency for critical create/accept operations.
-   Request/correlation ID in logs and error responses.
-   Consistent HTTP status semantics.
-   API deprecation/versioning policy.
-   No stack traces or internal database details in production
    responses.

Example success response:

``` json
{
  "success": true,
  "message": "Booking retrieved successfully",
  "data": {
    "id": "booking-id",
    "status": "CONFIRMED"
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

Example error response:

``` json
{
  "success": false,
  "error": {
    "code": "BOOKING_NOT_ACCESSIBLE",
    "message": "The requested booking is unavailable."
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

Do not leak whether another user's private record exists if that would
enable enumeration.

## 7.6 Error handling

Define typed application errors, for example:

-   Validation error.
-   Authentication required.
-   Permission denied.
-   Resource not found.
-   Conflict/state transition invalid.
-   Rate limit exceeded.
-   Dependency unavailable.
-   Internal unexpected error.

Map these centrally to HTTP responses. Log internal diagnostic context
with redaction; return safe messages to clients.

## 7.7 Background processing

Use BullMQ with Redis for asynchronous, retryable work such as:

-   Email delivery.
-   Notification fan-out.
-   Verification expiry reminders.
-   Scheduled booking expiration.
-   Report aggregation.
-   File processing where needed.

Requirements:

-   Bounded retries with exponential backoff and jitter.
-   Idempotent job handlers.
-   Dead-letter/failure visibility.
-   Job timeout and concurrency limits.
-   Graceful worker shutdown.
-   Queue health monitoring.
-   No critical business state exists only inside a queue.
-   Use a transactional outbox for events that must not be lost.

## 7.8 Real-time communication

Use Socket.IO only where real-time behavior materially improves the
product.

Requirements:

-   Authenticate socket connections.
-   Authorize room membership server-side.
-   Scope rooms to conversation/booking participants.
-   Do not trust client-supplied room IDs.
-   Persist messages before broadcasting.
-   Handle reconnects and missed events.
-   Apply message rate limits and attachment controls.

------------------------------------------------------------------------

# 8. Frontend architecture and UX standards

## 8.1 Application surfaces

1.  Public website: landing page, service discovery and information.
2.  Customer workspace: requests, quotations, bookings, messages and
    support.
3.  Technician workspace: profile, verification, opportunities, schedule
    and jobs.
4.  Provider workspace: organization, staff, service and booking
    management.
5.  Administration workspace: verification, moderation, support,
    disputes and reporting.

These can be route groups within one web application. Separate
deployments are not required.

## 8.2 Suggested frontend stack

-   React with TypeScript; Next.js if server rendering/routing
    requirements justify it.
-   Tailwind CSS.
-   shadcn/ui or an equivalent accessible component foundation.
-   TanStack Query for server state.
-   React Hook Form and Zod for forms.
-   Zustand only for genuinely shared client state.
-   A centralized typed API client.
-   Playwright for end-to-end testing.

## 8.3 Frontend quality requirements

-   Consistent design tokens and component variants.
-   Responsive layouts.
-   Keyboard accessibility.
-   Semantic HTML and accessible labels.
-   Visible focus states.
-   Loading, empty, error and success states.
-   Form validation with useful messages.
-   Error boundaries.
-   Protected route UX backed by server authorization.
-   No sensitive business rules enforced only in the browser.
-   No secrets embedded in frontend bundles.
-   Avoid unnecessary global state.
-   Avoid optimistic updates for high-risk state transitions unless
    rollback and conflict handling are correct.

## 8.4 UX workflows to design before implementation

-   Registration and onboarding.
-   Customer create-request flow.
-   Technician verification flow.
-   Technician availability editor.
-   Quotation comparison and approval.
-   Booking and rescheduling.
-   Job progress timeline.
-   Dispute submission.
-   Support ticket handling.
-   Provider staff management.
-   Admin verification and moderation queues.

------------------------------------------------------------------------

# 9. Security, privacy and compliance baseline

Security must be built into each feature.

## 9.1 Authentication and session security

-   Use Argon2id or bcrypt with an appropriate work factor.
-   Prefer secure, HttpOnly, SameSite cookies for browser
    refresh-token/session handling where architecture supports it.
-   If access tokens are used, keep them short-lived.
-   Rotate refresh tokens and detect reuse.
-   Revoke sessions on logout, password reset and relevant account
    security events.
-   Protect cookie-authenticated state-changing requests against CSRF.
-   Rate-limit login, password reset and verification endpoints.
-   Avoid revealing whether an email/phone is registered.
-   Support secure account recovery.

## 9.2 Authorization

-   Enforce RBAC and ownership/organization scope on the backend.
-   Deny by default.
-   Validate authorization on every sensitive object access.
-   Test IDOR/BOLA cases.
-   Separate customer, technician, provider, support and administrator
    capabilities.
-   Use least privilege for support and administration.
-   Audit privileged access and changes.

## 9.3 Input, output and upload security

-   Validate all untrusted input.
-   Use parameterized queries.
-   Escape/render user content safely.
-   Sanitize rich text if rich text is permitted.
-   Validate upload size, MIME type and file signature where feasible.
-   Generate server-side file names.
-   Store uploads outside public web roots.
-   Restrict file access by authorization.
-   Do not execute uploaded files.
-   Consider malware scanning when an appropriate free/local option is
    available.
-   Limit attachment types and sizes.

## 9.4 Application and infrastructure security

-   Helmet/security headers.
-   Explicit CORS allowlist.
-   TLS/HTTPS in production.
-   Secrets only in environment/secret management.
-   Non-root containers.
-   Minimal container images.
-   Dependency and image vulnerability scanning.
-   No committed `.env` files or credentials.
-   Safe logging and redaction.
-   Database least-privilege credentials.
-   Redis protected and not exposed publicly.
-   Rate limiting and request size limits.
-   Timeouts and graceful shutdown.
-   Keep dependencies maintained.

## 9.5 Privacy and India-specific considerations

Design for applicable Indian data-protection obligations, including the
Digital Personal Data Protection Act and rules/regulatory requirements
in force at the time of launch. This document is an engineering
baseline, not legal advice.

Define:

-   Clear privacy notice.
-   Purpose limitation.
-   Data minimization.
-   Consent/notice records where required.
-   User rights request handling.
-   Data retention schedule.
-   Deletion/anonymization workflow.
-   Processor/vendor inventory.
-   Breach response process.
-   Access controls for identity documents and residential addresses.
-   Policy for minors and prohibited use, if relevant.

Do not collect Aadhaar or other highly sensitive identity data by
default. Only collect documents that are necessary, lawful and supported
by a defined verification policy.

------------------------------------------------------------------------

# 10. Non-functional requirements

These targets are initial engineering objectives and must be validated
against the actual hardware and deployment environment.

  -----------------------------------------------------------------------
  Area                                Requirement / target
  ----------------------------------- -----------------------------------
  Security                            OWASP-aligned secure development;
                                      no known critical vulnerabilities
                                      at release

  Authorization                       No cross-user or cross-organization
                                      data access

  Data integrity                      Transaction-safe critical workflows

  API performance                     Establish baseline; target p95
                                      under 500 ms for ordinary local API
                                      reads, excluding external work

  Reliability                         Health checks and graceful shutdown

  Observability                       Structured logs, request IDs,
                                      queue/database health

  Maintainability                     Domain modules, typed contracts,
                                      documented decisions

  Testability                         Automated unit, integration and E2E
                                      coverage of critical flows

  Accessibility                       Aim for WCAG 2.2 AA for core user
                                      journeys

  Portability                         Reproducible Docker Compose local
                                      environment

  Cost                                No mandatory paid service for local
                                      development or MVP demonstration

  Backup                              Documented backup and tested
                                      restore procedure before production
                                      use
  -----------------------------------------------------------------------

Do not claim a performance target has been met without measurement. Load
testing should be performed on documented hardware and test data.

------------------------------------------------------------------------

# 11. Zero-cost development and infrastructure plan

## 11.1 Local-first stack

  -----------------------------------------------------------------------
  Need                    Technology              Cost approach
  ----------------------- ----------------------- -----------------------
  Runtime                 Node.js LTS             Free

  Frontend                React / Next.js         Free

  Backend                 Express + TypeScript    Free

  Database                PostgreSQL              Local Docker

  ORM                     Drizzle                 Free/open source

  Cache/queue backend     Redis-compatible local  Local Docker; verify
                          service                 license and selected
                                                  distribution

  Job queue               BullMQ                  Free/open source

  Realtime                Socket.IO               Free/open source

  Validation              Zod                     Free/open source

  Logging                 Pino                    Free/open source

  Testing                 Vitest, Supertest,      Free/open source
                          Playwright              

  Load testing            k6                      Free local use

  Containers              Docker Engine / Compose Free for this local use
                                                  subject to applicable
                                                  terms

  Version control         Git                     Free

  Remote repository       GitHub free tier        Respect plan limits

  CI                      GitHub Actions          Use free allowance;
                                                  avoid relying on
                                                  unlimited minutes

  API docs                OpenAPI / Swagger UI    Free

  AI assistance           Optional local Ollama   Depends on local
                                                  RAM/CPU; not required
  -----------------------------------------------------------------------

Check current licenses and terms for each dependency before selecting a
distribution for commercial use. Redis licensing/distribution has
changed over time; choose and document a compatible option rather than
assuming every Redis-branded distribution has identical terms.

## 11.2 Local environment

Use Docker Compose for PostgreSQL, Redis-compatible cache and optional
supporting services. Keep application source running locally during
development for faster feedback, or containerize it where useful.

Required local capabilities:

-   One-command infrastructure startup.
-   Health checks.
-   Persistent development volumes.
-   Seed data.
-   Migration commands.
-   Test database reset command.
-   Environment validation at startup.
-   No production secrets in development files.

## 11.3 Storage

MVP can use a local storage adapter behind an interface.

-   Store files outside the public web root.
-   Use generated object identifiers.
-   Store metadata in PostgreSQL.
-   Authorize every download.
-   Define a maximum upload size and allowlist.
-   Add a future object-storage adapter without changing domain logic.

Local storage is not a production high-availability solution. Document
this limitation.

## 11.4 Deployment

A local Docker deployment is sufficient for development and
demonstration. Public deployment is optional and must not be represented
as free indefinitely without checking current provider quotas, terms and
limits.

Do not make paid domains, cloud databases, SMS, email, maps, storage or
AI APIs mandatory.

------------------------------------------------------------------------

# 12. API design and contract plan

The following is a domain-level API inventory. Exact request/response
schemas and authorization rules must be written in OpenAPI before
implementation.

Base path: `/api/v1`

## 12.1 Authentication

``` text
POST   /auth/register
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout
POST   /auth/logout-all
POST   /auth/forgot-password
POST   /auth/reset-password
POST   /auth/verify-email
GET    /auth/sessions
DELETE /auth/sessions/:sessionId
```

## 12.2 Users and addresses

``` text
GET    /users/me
PATCH  /users/me
GET    /users/me/addresses
POST   /users/me/addresses
PATCH  /users/me/addresses/:addressId
DELETE /users/me/addresses/:addressId
POST   /users/me/data-export-requests
POST   /users/me/deletion-requests
```

## 12.3 Organizations

``` text
POST   /organizations
GET    /organizations/:organizationId
PATCH  /organizations/:organizationId
GET    /organizations/:organizationId/members
POST   /organizations/:organizationId/invitations
POST   /organizations/invitations/:token/accept
PATCH  /organizations/:organizationId/members/:memberId
DELETE /organizations/:organizationId/members/:memberId
```

## 12.4 Technicians and verification

``` text
POST   /technicians/onboarding
GET    /technicians/me
PATCH  /technicians/me
PUT    /technicians/me/skills
PUT    /technicians/me/service-areas
POST   /technicians/me/documents
GET    /technicians/:technicianId/public-profile
POST   /admin/technicians/:technicianId/verification-decisions
```

## 12.5 Service catalogue

``` text
GET    /service-categories
GET    /services
GET    /services/:serviceId
POST   /admin/service-categories
PATCH  /admin/service-categories/:categoryId
POST   /organizations/:organizationId/services
PATCH  /organizations/:organizationId/services/:serviceId
```

## 12.6 Repair requests and matching

``` text
POST   /repair-requests
GET    /repair-requests
GET    /repair-requests/:requestId
PATCH  /repair-requests/:requestId
POST   /repair-requests/:requestId/submit
POST   /repair-requests/:requestId/cancel
GET    /technicians/me/opportunities
POST   /repair-requests/:requestId/quotes
```

## 12.7 Quotations

``` text
GET    /repair-requests/:requestId/quotations
GET    /quotations/:quotationId
POST   /quotations/:quotationId/submit
POST   /quotations/:quotationId/accept
POST   /quotations/:quotationId/reject
POST   /quotations/:quotationId/request-revision
```

## 12.8 Availability and bookings

``` text
GET    /technicians/:technicianId/availability
PUT    /technicians/me/working-schedule
POST   /technicians/me/availability-exceptions
POST   /bookings
GET    /bookings
GET    /bookings/:bookingId
POST   /bookings/:bookingId/accept
POST   /bookings/:bookingId/reschedule-requests
POST   /bookings/:bookingId/cancel
POST   /bookings/:bookingId/start
POST   /bookings/:bookingId/submit-completion
POST   /bookings/:bookingId/confirm-completion
```

## 12.9 Messaging and notifications

``` text
GET    /conversations
POST   /conversations
GET    /conversations/:conversationId/messages
POST   /conversations/:conversationId/messages
GET    /notifications
PATCH  /notifications/:notificationId/read
POST   /notifications/read-all
GET    /users/me/notification-preferences
PATCH  /users/me/notification-preferences
```

## 12.10 Reviews, disputes and support

``` text
POST   /bookings/:bookingId/reviews
GET    /technicians/:technicianId/reviews
POST   /reviews/:reviewId/reports
POST   /bookings/:bookingId/disputes
GET    /disputes/:disputeId
POST   /disputes/:disputeId/evidence
POST   /support/tickets
GET    /support/tickets
GET    /support/tickets/:ticketId
POST   /support/tickets/:ticketId/messages
```

## 12.11 Administration and operations

``` text
GET    /admin/dashboard
GET    /admin/users
PATCH  /admin/users/:userId/status
GET    /admin/verifications
GET    /admin/reports
GET    /admin/disputes
GET    /admin/support/tickets
GET    /admin/audit-logs
GET    /health/live
GET    /health/ready
```

API names are illustrative. Before implementation, define exact
semantics, permissions, status codes, validation, pagination and
idempotency behavior. Never implement an endpoint merely because it
appears in this list without its contract and acceptance criteria.

------------------------------------------------------------------------

# 13. Testing and quality strategy

## 13.1 Test levels

  -----------------------------------------------------------------------
  Test type               Tool                    Purpose
  ----------------------- ----------------------- -----------------------
  Unit                    Vitest                  Business rules and pure
                                                  logic

  Integration             Vitest + real test      Persistence and module
                          PostgreSQL              workflows

  API                     Supertest               HTTP behavior and
                                                  middleware

  E2E                     Playwright              Critical user journeys

  Load                    k6                      Throughput and latency
                                                  under documented load

  Security                OWASP ZAP and manual    Common web
                          tests                   vulnerabilities

  Static quality          ESLint, TypeScript      Code quality and type
                                                  safety

  Dependency audit        Package                 Vulnerable dependencies
                          manager/security        
                          tooling                 
  -----------------------------------------------------------------------

Use real PostgreSQL for tests involving transactions, locking,
constraints and SQL behavior. Mocking the database cannot prove
concurrency correctness.

## 13.2 Mandatory test scenarios

1.  Customer cannot access another customer's request.
2.  Technician cannot access another technician's private data.
3.  Provider manager cannot access another organization's records.
4.  Unauthorized role cannot perform privileged actions.
5.  Refresh-token reuse is detected.
6.  Password reset token cannot be reused.
7.  Two technicians cannot accept the same exclusive booking.
8.  Concurrent booking attempts cannot overbook a technician's slot.
9.  Duplicate idempotency key does not duplicate a booking.
10. Expired quotation cannot be accepted.
11. Accepted quotation cannot be silently edited.
12. Additional work requires customer approval.
13. Completed booking cannot be ordinarily cancelled.
14. Ineligible booking cannot be reviewed.
15. Duplicate review is rejected.
16. Dispute remains independent of booking state.
17. Unauthorized users cannot download verification documents.
18. Upload type/size restrictions are enforced.
19. Queue retry does not send duplicate business effects.
20. Outbox event is eventually published after a committed transaction.
21. Failed transaction leaves no partial assignment.
22. API rate limits work on sensitive endpoints.
23. Error responses do not leak secrets or stack traces.
24. Account deletion follows the defined retention/anonymization policy.

## 13.3 Coverage policy

Do not optimize for a single global coverage percentage. Prioritize
meaningful coverage of:

-   Authorization and tenant boundaries.
-   State transitions.
-   Money/quotation calculations.
-   Booking concurrency.
-   Authentication/session lifecycle.
-   Data retention and deletion.
-   Queue idempotency and retries.

Set and enforce module-level coverage thresholds after a reliable
baseline exists.

------------------------------------------------------------------------

# 14. DevOps, CI/CD and operations

## 14.1 Docker standards

-   Use pinned base image versions.
-   Use multi-stage builds where appropriate.
-   Run as non-root.
-   Keep images minimal.
-   Add health checks.
-   Persist database data in named volumes.
-   Do not bake secrets into images.
-   Use separate development and production configuration.
-   Keep containers replaceable; persist only intended data.
-   Document local startup, reset and backup commands.

## 14.2 CI pipeline

On pull request:

1.  Install dependencies with lockfile enforcement.
2.  Run formatting check.
3.  Run lint.
4.  Run TypeScript checks.
5.  Run unit tests.
6.  Start test dependencies and run integration tests.
7.  Validate database migrations.
8.  Build frontend and backend.
9.  Run dependency/security checks.
10. Build container images where appropriate.

On protected branch/release:

-   Repeat required quality gates.
-   Build versioned artifacts.
-   Deploy only after explicit environment approval and configuration.
-   Run smoke tests.
-   Preserve rollback capability.

Use GitHub Actions within the free plan allowance. CI must not depend on
unlimited free minutes.

## 14.3 Observability

-   Structured JSON logs using Pino.
-   Request/correlation ID.
-   Log level by environment.
-   Redaction of credentials and PII.
-   Error classification.
-   Health and readiness endpoints.
-   Database and Redis health.
-   Queue depth/failure visibility.
-   Request latency and error-rate metrics.
-   Slow query visibility where feasible.

Do not log full request bodies by default.

## 14.4 Backup and recovery

Before production use:

-   Define backup frequency and retention.
-   Back up database and required file metadata.
-   Protect backup access.
-   Encrypt backups where practical.
-   Document restore procedure.
-   Test restore periodically.
-   Define acceptable Recovery Point Objective (RPO) and Recovery Time
    Objective (RTO).
-   Document what happens if Redis/queue data is lost; critical state
    must be reconstructible from PostgreSQL/outbox.

------------------------------------------------------------------------

# 15. Documentation deliverables

The repository should contain:

``` text
docs/
├── product/
│   ├── product-overview.md
│   ├── prd.md
│   ├── user-personas.md
│   ├── user-journeys.md
│   ├── business-rules.md
│   └── release-scope.md
├── architecture/
│   ├── system-context.md
│   ├── container-and-component-design.md
│   ├── domain-boundaries.md
│   ├── data-flow.md
│   └── adr/
├── database/
│   ├── erd.md
│   ├── data-dictionary.md
│   ├── indexing-strategy.md
│   └── retention-policy.md
├── api/
│   ├── openapi.yaml
│   ├── authentication.md
│   └── error-catalog.md
├── security/
│   ├── threat-model.md
│   ├── permissions-matrix.md
│   ├── secure-upload-policy.md
│   └── privacy-and-retention.md
├── testing/
│   ├── test-strategy.md
│   └── critical-scenarios.md
└── operations/
    ├── local-development.md
    ├── docker.md
    ├── ci-cd.md
    ├── backup-restore.md
    └── troubleshooting.md
```

Also maintain:

-   Root README.
-   `.env.example`.
-   Contribution guide.
-   Code style/lint configuration.
-   Pull request template.
-   Issue templates.
-   Changelog/release notes.
-   ADRs for material architecture decisions.

------------------------------------------------------------------------

# 16. Development roadmap and phase gates

Build vertical slices: each capability should include database, API,
frontend, authorization, tests, documentation and observability as
applicable. Avoid building the entire database first, then all APIs,
then all UI without validating end-to-end workflows.

## Phase 0 --- Product discovery and specification

Deliverables:

-   Approved product scope.
-   MVP boundary.
-   User journeys.
-   Role/permission matrix.
-   Business rules.
-   State-transition diagrams.
-   Domain glossary.
-   Initial threat model.
-   Acceptance criteria.

Exit gate: no unresolved ambiguity in the core request-to-completion
workflow.

## Phase 1 --- Repository and developer experience

Deliverables:

-   Monorepo and package manager setup.
-   TypeScript configuration.
-   Lint/format configuration.
-   Environment validation.
-   Docker Compose for PostgreSQL and Redis-compatible service.
-   Health checks.
-   Logging foundation.
-   CI workflow.
-   README and setup instructions.

Exit gate: a new developer can clone, configure, start and test the
project using documented commands.

## Phase 2 --- Database foundation and identity

Deliverables:

-   Initial migrations.
-   User/session schema.
-   Registration/login/logout.
-   Refresh-token rotation.
-   Password reset.
-   Email verification adapter.
-   RBAC foundation.
-   Authentication tests.
-   Audit events.

Exit gate: authentication and authorization tests pass, including
session revocation and privilege boundaries.

## Phase 3 --- Users, organizations and technicians

Deliverables:

-   Profiles and addresses.
-   Organization creation and membership.
-   Invitations.
-   Technician onboarding.
-   Skills.
-   Document submission.
-   Verification review.
-   Organization isolation tests.

Exit gate: cross-organization and unauthorized document access tests
pass.

## Phase 4 --- Service catalogue and service areas

Deliverables:

-   Categories/services.
-   Provider offerings.
-   Pricing configuration.
-   Skills mapping.
-   City/PIN coverage.
-   Public discovery API.

Exit gate: service eligibility and catalogue access are validated
server-side.

## Phase 5 --- Availability and scheduling

Deliverables:

-   Weekly schedules.
-   Exceptions and holidays.
-   Slot calculation.
-   Booking conflict checks.
-   Time zone handling.
-   Concurrency tests.

Exit gate: overlapping exclusive bookings cannot be created under
concurrent requests.

## Phase 6 --- Repair requests and matching

Deliverables:

-   Request creation and editing.
-   Attachment handling.
-   Request lifecycle.
-   Matching rules.
-   Opportunity discovery.
-   Matching audit/history.

Exit gate: only eligible technicians/providers receive or access
matching opportunities.

## Phase 7 --- Quotations

Deliverables:

-   Quotation creation.
-   Itemized pricing.
-   Revisions.
-   Expiration.
-   Customer approval.
-   Accepted snapshot.
-   Change-order foundation.

Exit gate: accepted quote is immutable and price changes require
explicit approval.

## Phase 8 --- Booking and job execution

Deliverables:

-   Booking creation and acceptance.
-   Atomic assignment.
-   Cancellation.
-   Rescheduling.
-   Job start/progress/completion.
-   No-show handling.
-   Booking timeline.

Exit gate: all state transitions and concurrency tests pass.

## Phase 9 --- Notifications and communication

Deliverables:

-   Outbox.
-   BullMQ worker.
-   In-app notifications.
-   Email adapter.
-   Delivery retry/failure tracking.
-   Messaging if included in the selected release.
-   Socket authorization tests.

Exit gate: important committed events are not silently lost, and retries
are idempotent.

## Phase 10 --- Reviews, disputes and support

Deliverables:

-   Eligible reviews.
-   Review moderation.
-   Dispute workflow.
-   Evidence handling.
-   Support ticket lifecycle.
-   Assignment and escalation.

Exit gate: case access is restricted and decisions are auditable.

## Phase 11 --- Trust, safety and administration

Deliverables:

-   User reports and blocking.
-   Verification queues.
-   Fraud rules.
-   Admin dashboards.
-   Restricted admin actions.
-   Audit-log access controls.

Exit gate: privileged actions are permission-checked and audited.

## Phase 12 --- Analytics and reporting

Deliverables:

-   Operational metrics.
-   Provider/technician reports.
-   Admin dashboards.
-   Metric definitions.
-   Query performance checks.

Exit gate: metric definitions are documented and do not conflate
bookings with revenue.

## Phase 13 --- Security, quality and performance hardening

Deliverables:

-   Threat-model review.
-   Authorization regression suite.
-   Dependency audit.
-   Upload security tests.
-   Load test report.
-   Accessibility review.
-   Backup/restore validation.
-   Operational runbooks.

Exit gate: no known release-blocking security or data-integrity defects.

## Phase 14 --- Packaging and deployment

Deliverables:

-   Production Dockerfiles.
-   Production Compose/deployment configuration.
-   CI/CD gates.
-   Migration procedure.
-   Smoke tests.
-   Rollback plan.
-   Deployment documentation.

Exit gate: reproducible build and documented deployment/rollback
process.

## Phase 15 --- Resource sharing

Deliverables:

-   Resource listings.
-   Availability.
-   Borrow requests.
-   Reservation and return lifecycle.
-   Condition reporting.
-   Dispute integration.

Exit gate: resource workflows have separate state machines and
authorization rules.

## Phase 16 --- Advanced capabilities

Potential scope:

-   PWA.
-   Regional language support.
-   Referral and loyalty programs.
-   Subscription plans.
-   Payment gateway.
-   Invoice/tax workflows.
-   Mobile app.
-   Advanced recommendations.
-   AI support assistant.
-   Predictive analytics.

Each capability requires a separate scope and feasibility review.

------------------------------------------------------------------------

# 17. Definition of Ready and Definition of Done

## 17.1 Definition of Ready

A story is ready for implementation only when it has:

-   User/business problem.
-   Actor and permission requirements.
-   Preconditions and postconditions.
-   Acceptance criteria.
-   Relevant state transitions.
-   API contract or agreed contract change.
-   Data model impact.
-   Error and edge cases.
-   Security/privacy considerations.
-   Test scenarios.
-   UI states where applicable.

## 17.2 Definition of Done

A story is done only when:

-   Business behavior matches acceptance criteria.
-   Backend authorization is enforced.
-   Validation and safe error handling are present.
-   Database constraints/migrations are included.
-   Tests cover success, failure and relevant edge cases.
-   Logs/metrics are sufficient without exposing sensitive data.
-   API documentation is updated.
-   Frontend loading/error/empty/success states are handled.
-   Accessibility is considered.
-   No secrets or sensitive test data are committed.
-   Code review is completed.
-   CI quality gates pass.
-   Relevant documentation is updated.

A feature that works manually but has no regression tests is not
complete.

------------------------------------------------------------------------

# 18. Delivery and scope management

## 18.1 MVP recommendation

The MVP should include:

-   Identity and access management.
-   Customer, technician and provider profiles.
-   Basic organization membership.
-   Technician verification.
-   Service catalogue.
-   Basic service areas.
-   Technician availability.
-   Repair requests.
-   Deterministic matching.
-   Quotations and approval.
-   Booking and scheduling.
-   Job execution/completion.
-   In-app notifications.
-   Basic admin operations.
-   Basic support/dispute handling.
-   Audit logs.
-   Security, testing and Docker/CI foundations.

Defer:

-   Resource sharing.
-   Live payments.
-   Payouts and commissions.
-   Native mobile app.
-   AI features.
-   Advanced analytics.
-   Subscription and loyalty systems.
-   Paid map/SMS/email dependencies.

## 18.2 Release acceptance

The MVP is acceptable only when a complete test journey succeeds:

1.  Customer registers and verifies account.
2.  Technician registers and submits verification information.
3.  Authorized admin approves technician.
4.  Technician configures skills, service area and availability.
5.  Customer creates a repair request.
6.  Matching identifies the eligible technician.
7.  Technician submits a quotation.
8.  Customer accepts quotation.
9.  Booking is created and assigned safely.
10. Technician starts and completes the job.
11. Customer confirms completion or opens a dispute.
12. Notification and audit histories are available.
13. Unauthorized cross-user/organization access is rejected.
14. Automated tests pass from a clean environment.

------------------------------------------------------------------------

# 19. Architecture decisions to record (ADRs)

Create an ADR for each material decision. Initial proposed decisions:

  -----------------------------------------------------------------------
  ADR                     Decision                Proposed direction
  ----------------------- ----------------------- -----------------------
  ADR-001                 Overall architecture    Modular monolith

  ADR-002                 Primary database        PostgreSQL

  ADR-003                 ORM                     Drizzle

  ADR-004                 Backend framework       Express + TypeScript

  ADR-005                 Frontend framework      React/Next.js +
                                                  TypeScript

  ADR-006                 Authorization           RBAC +
                                                  resource/organization
                                                  scope

  ADR-007                 Tenant model            Shared database with
                                                  organization scoping

  ADR-008                 Background jobs         BullMQ +
                                                  Redis-compatible
                                                  service

  ADR-009                 Reliable event          Transactional outbox
                          publication             

  ADR-010                 File storage            Local adapter for MVP

  ADR-011                 Authentication          Short-lived access +
                                                  rotating
                                                  refresh/session
                                                  strategy

  ADR-012                 Real-time               Socket.IO only for
                                                  justified use cases

  ADR-013                 API contract            Versioned REST +
                                                  OpenAPI

  ADR-014                 Money representation    Decimal-safe values +
                                                  explicit currency

  ADR-015                 Deployment              Docker Compose
                                                  local-first
  -----------------------------------------------------------------------

An ADR must include context, options considered, decision, consequences,
security impact and date. Revisit decisions when new evidence appears.

------------------------------------------------------------------------

# 20. Risks and mitigations

  --------------------------------------------------------------------------
  Risk                    Impact                     Mitigation
  ----------------------- -------------------------- -----------------------
  Scope too large         Project never reaches a    Strict MVP and phased
                          complete release           delivery

  Double booking          Customer and technician    Database transactions,
                          conflict                   constraints and
                                                     concurrency tests

  Cross-tenant data       Severe privacy/security    Organization scoping,
  leakage                 issue                      authorization policies
                                                     and regression tests

  Fake or unsafe          Physical safety and trust  Clearly defined
  providers               risk                       verification and
                                                     reporting process

  Quotation disputes      Customer dissatisfaction   Versioned estimates and
                                                     explicit approval

  Notification loss       Missed booking updates     Transactional outbox
                                                     and retryable workers

  Upload abuse            Malware/storage/security   Allowlist, limits,
                          exposure                   private storage and
                                                     scanning strategy

  Free-tier changes       Unexpected costs           Local-first
                                                     architecture and no
                                                     mandatory hosted
                                                     dependency

  Low-resource            Slow builds and containers Run only required
  development machine                                services; profile
                                                     resource usage

  Unclear legal           Compliance exposure        Data minimization and
  obligations                                        qualified legal review
                                                     before public launch

  Overengineering         Slow delivery and fragile  Modular monolith; add
                          system                     infrastructure only for
                                                     demonstrated needs

  Incomplete backups      Irrecoverable data loss    Documented and tested
                                                     restore process
  --------------------------------------------------------------------------

------------------------------------------------------------------------

# 21. Project execution rules

1.  Do not begin full implementation until Phase 0 artifacts are
    approved.
2.  Do not add features merely to increase the feature count.
3.  Do not create fake metrics, fake production claims or fake user
    adoption.
4.  Do not describe local-only functionality as publicly deployed.
5.  Do not introduce microservices without a measurable reason.
6.  Do not trust frontend authorization or validation.
7.  Do not use Redis as the source of truth.
8.  Do not silently mutate accepted quotations or historical booking
    records.
9.  Do not implement critical workflows without concurrency and
    failure-path tests.
10. Do not store secrets, tokens or sensitive identity data in logs.
11. Do not make paid services mandatory for the MVP.
12. Do not mark a phase complete without its exit gate.
13. Keep the README and architecture documentation aligned with the
    actual implementation.
14. Record scope changes and architecture decisions.
15. Prefer a smaller, fully tested, documented product over a large
    unfinished feature set.

------------------------------------------------------------------------

# 22. Immediate implementation checklist

The first work should be specification and design, not feature coding.

-   [ ] Approve product vision and MVP boundary.
-   [ ] Confirm customer, technician and provider operating model.
-   [ ] Finalize role/permission matrix.
-   [ ] Define organization membership and technician affiliation rules.
-   [ ] Define request, quotation, booking, job and dispute state
    machines.
-   [ ] Define cancellation, rescheduling, no-show and completion
    policies.
-   [ ] Define verification requirements and reviewer authority.
-   [ ] Create user journeys and acceptance criteria.
-   [ ] Create domain glossary.
-   [ ] Draw system context and component diagrams.
-   [ ] Create ERD and data dictionary.
-   [ ] Define API contracts in OpenAPI.
-   [ ] Create initial threat model.
-   [ ] Create ADRs for approved stack decisions.
-   [ ] Define local development and test commands.
-   [ ] Create Phase 1 repository foundation.

## Final engineering principle

FixLoop should be judged by the correctness of its business workflows,
data integrity, authorization boundaries, security, testability,
operational reliability and maintainability---not by the number of
frameworks or modules it uses.

A modular monolith with sound PostgreSQL transactions, explicit domain
state machines, organization-scoped authorization, reliable background
processing, automated tests, reproducible Docker setup and clear
documentation is an appropriate professional architecture for this
product.

**This document is the proposed baseline.** Treat every proposed policy,
API route and schema entity as subject to validation during Phase 0.
Update the specification as decisions are approved and implementation
evidence emerges.


---

# 23. Version 2.0 additions — operational and product completeness

This section incorporates the additional product, operational, business and engineering requirements identified during the specification review. It extends the earlier feature catalogue; it does not mean every capability must be implemented in the MVP.

## 23.1 Marketplace operating model — decision required in Phase 0

FixLoop must explicitly choose how service requests move from customers to service providers. Three models are possible:

### Model A — Open quotation marketplace

- A customer submits a repair request.
- Multiple eligible independent technicians/providers can express interest.
- Eligible technicians/providers submit quotations.
- The customer compares and accepts one quotation.
- The accepted quotation leads to a booking.

Advantages: customer choice and price competition.  
Trade-offs: more quotation complexity, possible low response rates and customer decision fatigue.

### Model B — Managed dispatch

- The platform selects an eligible technician.
- The platform offers the job to that technician.
- The technician accepts or rejects.
- The platform rematches if the offer expires or is rejected.

Advantages: simpler customer experience and more controlled dispatch.  
Trade-offs: requires reliable supply coverage, dispatch policies and operational intervention.

### Model C — Provider-led marketplace

- The customer books or requests a service from a provider business.
- The provider accepts the work.
- The provider assigns an eligible employee/technician.
- The provider remains accountable for its staff and service delivery under the platform's policy.

Advantages: clear business accountability and easier provider-level operations.  
Trade-offs: provider capacity, staff management and assignment visibility become central.

### Proposed direction: controlled hybrid

The proposed initial direction is a hybrid of A and C:

- Independent approved technicians may receive eligible opportunities and submit quotations.
- Verified provider organizations may receive requests and manage their own staff assignments.
- Customers may compare eligible quotations where multiple offers are available.
- The platform owns the booking state machine, authorization rules, cancellation policy and audit history.
- A provider manager can assign only an eligible technician who belongs to that provider and is available.
- The system must distinguish the contracting provider from the individual technician performing the work.

This is a recommendation, not an approved business policy. Record the final choice in an ADR and update the permissions matrix, matching rules, quotation model and booking schema accordingly.

## 23.2 Marketplace operating policies — P0

Before implementation, define explicit policies for:

- Opportunity delivery: broadcast, sequential offer, provider-first or another strategy.
- Opportunity response deadline.
- Maximum active offers per technician/provider.
- Customer quotation count and comparison behavior.
- Booking acceptance deadline.
- Rematching after rejection, timeout or provider withdrawal.
- Customer and technician cancellation windows.
- No-show evidence and review process.
- Rescheduling limits and approval.
- Service failure outcomes.
- Additional-work authorization.
- Customer and technician complaint handling.
- Provider responsibility for assigned staff.
- Platform intervention and manual override authority.
- Service warranty responsibility.
- Customer communication when no provider is available.

Do not leave these as informal assumptions embedded in service code. Store configurable policy values where appropriate, version them, and record which policy version governed a booking.

## 23.3 Service warranty and rework — P0 foundation, P1 full workflow

A completed booking may still generate a warranty claim or rework request.

P0 foundation:

- Store whether a service has a warranty.
- Store warranty duration, start date and end date.
- Store coverage description and exclusions.
- Link warranty terms to the accepted quotation/booking snapshot.
- Preserve the policy version that applied at the time of service.
- Allow a customer to see warranty terms for an eligible completed booking.

P1 full workflow:

- Submit a warranty claim against an eligible booking.
- Capture claim reason, description and evidence.
- Validate claim window and service eligibility.
- Assign claim to the original technician/provider or an authorized reviewer.
- Support request for more information.
- Approve, reject or request inspection.
- Create a rework job linked to the original booking.
- Support reassignment where the original technician/provider is unavailable.
- Record resolution, timestamps and reasons.
- Notify customer and provider.
- Keep warranty claim state separate from original booking state.

Business rules:

- A warranty claim must reference the original service and applicable terms.
- A claim does not automatically imply that the work is covered.
- Warranty exclusions and decisions require a recorded reason.
- Rework must not overwrite the original booking history.
- Any additional charge requires a separate, explicit customer approval.
- Do not advertise a platform-backed guarantee unless the business has approved and can fund the obligation.

Suggested entities:

- `service_warranty_policies`
- `booking_warranty_snapshots`
- `warranty_claims`
- `warranty_claim_evidence`
- `warranty_events`
- `rework_jobs`

## 23.4 Service evidence and work authorization — P0

Support evidence and customer authorization throughout the job lifecycle:

- Before-service photos and notes.
- Diagnosis and inspection notes.
- Proposed work and estimate.
- Customer approval of initial work.
- Additional-work/change-order approval.
- Material usage notes.
- After-service photos and notes.
- Completion summary.
- Customer acknowledgement or dispute.
- Evidence timestamps and actor identity.

Evidence requirements:

- Evidence records must link to a request, quotation, booking, job or claim.
- Store private files outside the public web root.
- Use generated storage identifiers and validated file metadata.
- Enforce participant and support-role authorization on every download.
- Record upload actor, time, file size, media type and checksum where useful.
- Define retention and deletion behavior.
- Do not treat a photo alone as proof that a customer approved a price or scope change. Approval must be a separate explicit event.

## 23.5 Parts and materials management — P1

Add a lightweight materials workflow before considering full inventory management:

- Parts/material catalogue.
- SKU or internal reference where applicable.
- Description and unit of measure.
- Optional supplier reference.
- Technician-supplied versus customer-supplied classification.
- Quantity and unit price in quotation items.
- Material availability note.
- Customer approval for additional materials.
- Actual material usage record.
- Unused/returned material note.
- Replacement-part warranty details where applicable.

Full stock management, procurement, warehouses, purchase orders and inventory valuation are out of MVP scope.

Suggested entities:

- `material_catalogue`
- `material_usage`
- `material_usage_items`
- `replacement_part_warranties`

## 23.6 Failed-service and operational exception handling — P0

Define explicit outcomes and recovery actions for:

| Scenario | Required system behavior |
|---|---|
| Technician does not respond | Expire opportunity, record outcome and rematch |
| Technician rejects opportunity | Record reason where policy requires and rematch |
| Provider withdraws | Return booking to controlled reassignment workflow |
| Technician does not arrive | Record no-show report and evidence; notify affected party |
| Customer is unavailable | Record customer no-show and follow cancellation policy |
| Technician cannot diagnose/repair | Record failed-service outcome and next action |
| Required part unavailable | Offer reschedule, revised estimate or cancellation |
| Customer requests extra work | Create change order and require approval |
| Provider becomes inactive | Block new assignments and review active bookings |
| Technician is suspended | Block new assignments and assess active jobs |
| Customer disputes quality | Open dispute and evaluate warranty eligibility |
| Notification delivery fails | Retry, expose failure operationally and preserve in-app status |
| Worker stops unexpectedly | Recover pending work through durable queue/outbox state |

Use structured reason codes plus optional explanatory text. Do not represent every failure as generic `CANCELLED`.

## 23.7 Emergency and urgent service handling — P1

If urgent services are supported, define:

- What qualifies as urgent.
- Categories excluded from the platform.
- Emergency availability and response expectations.
- Priority matching rules.
- Escalation to support.
- Customer safety instructions.
- Clear statements that FixLoop is not an emergency-response provider.

Do not imply emergency response guarantees unless operational capacity and legal review support them.

---

# 24. Marketplace economics and financial operations

## 24.1 Commercial model decisions

The business model is not yet finalized. Evaluate and document:

- Commission charged to provider/technician.
- Customer service fee, if any.
- Provider subscription plans.
- Lead fee versus completed-booking commission.
- Promotional discounts and coupon funding.
- Referral incentives.
- Cancellation/no-show fees, if legally and operationally appropriate.
- Refund and partial-refund policy.
- Provider settlement schedule.
- Tax and invoice responsibilities.
- Who is the seller/contracting party for each operating model.

Do not hardcode a single commission percentage into booking logic. Use versioned configuration once commercial policy is approved.

## 24.2 Financial domain — P2

When payments are introduced, add:

- Payment intent creation.
- Payment status lifecycle.
- Provider payment account references.
- Commission calculation snapshots.
- Refund and partial-refund workflow.
- Provider settlement/payout workflow.
- Payment reconciliation.
- Invoice and credit-note handling.
- Tax calculation only after requirements are validated.
- Payment webhook signature validation.
- Duplicate webhook protection.
- Failed payment recovery.
- Financial adjustment and reversal records.

Never store card numbers, CVV, banking passwords or payment-provider secrets in application records.

## 24.3 Immutable financial ledger — P2

Introduce a ledger before supporting provider balances, commissions or payouts.

The ledger should support:

- Ledger accounts.
- Debit and credit entries.
- Currency.
- Transaction/reference ID.
- Source domain and source record.
- Posting timestamp.
- Reversal/adjustment linkage.
- Reconciliation status.
- Immutable posted entries.

Rules:

- Posted entries must not be silently edited or deleted.
- Corrections use reversing and replacement entries.
- Every financial event must be traceable to a business transaction.
- Ledger totals must reconcile with payment-provider settlement reports.
- A booking value is not revenue; quoted amount, collected amount, refunded amount, provider payable and platform revenue are separate measures.

Suggested entities:

- `financial_ledger_accounts`
- `financial_ledger_transactions`
- `financial_ledger_entries`
- `financial_adjustments`
- `payment_reconciliations`

---

# 25. Customer, technician and provider lifecycle management

## 25.1 Customer lifecycle

Suggested states:

```text
REGISTERED
  -> ONBOARDING
  -> ACTIVE
  -> SUSPENDED
  -> DEACTIVATED
  -> DELETION_PENDING
  -> DELETED_OR_ANONYMIZED
```

Add:

- First-use onboarding checklist.
- Profile completion.
- Saved addresses and preferences.
- Service history.
- Rebooking from previous service.
- Saved/favourite providers.
- Notification preferences.
- Inactivity policy.
- Account restriction and appeal.
- Data export and deletion request tracking.

Lifecycle state must not replace account security status or consent records.

## 25.2 Technician lifecycle

Suggested states:

```text
REGISTERED
  -> ONBOARDING
  -> VERIFICATION_PENDING
  -> APPROVED
  -> ACTIVE
  -> INACTIVE / SUSPENDED
  -> REACTIVATION_REVIEW
  -> ACTIVE
```

Add:

- Onboarding checklist.
- Skills and service eligibility.
- Training/platform-guideline acknowledgement.
- Availability activation.
- Verification renewal.
- Rejection appeal.
- Inactivity detection.
- Performance review and support intervention.
- Suspension reason and review date.
- Reactivation review.

Do not automatically suspend a technician solely because of a low rating. Define fair review and appeal procedures.

## 25.3 Provider lifecycle

Suggested states:

```text
DRAFT
  -> ONBOARDING
  -> VERIFICATION_PENDING
  -> APPROVED
  -> ACTIVE
  -> SUSPENDED / INACTIVE
  -> CLOSURE_PENDING
  -> CLOSED
```

Add:

- Business onboarding checklist.
- Organization verification.
- Service activation.
- Staff onboarding and removal.
- Branch activation/deactivation.
- Provider policy acknowledgement.
- Provider suspension/reactivation.
- Organization closure.
- Active booking and warranty claim reassignment/continuity process.

Keep organization lifecycle separate from individual member account status.

---

# 26. Marketplace discovery, search and growth

## 26.1 Public discovery — P0

- Public service landing pages.
- Service category and subcategory browsing.
- Search services.
- Search approved providers and technicians.
- City/PIN-code availability filtering.
- Service description and indicative pricing where configured.
- Public profile pages with controlled information disclosure.
- Clear sign-in boundary before creating a request.

## 26.2 Enhanced discovery — P1/P2

- Filters by availability, service category and rating.
- Provider comparison.
- Saved providers.
- Recently viewed services, subject to privacy policy.
- Search relevance tuning.
- SEO-friendly public pages.
- Referral attribution.
- Promotional campaign tracking.
- Recommendation experiments.

Search results must not disclose private customer data, technician documents, internal moderation status or organization-only information.

## 26.3 Growth and acquisition measurement

Track funnel events with privacy-conscious analytics:

- Public service page viewed.
- Search performed.
- Provider profile viewed.
- Registration completed.
- Request submitted.
- Quotation received.
- Quotation accepted.
- Booking completed.
- Repeat booking.

Define event names, properties, retention and consent requirements. Do not collect unnecessary personal data in analytics payloads.

---

# 27. Operations Control Center

Create an operations-focused admin surface for day-to-day marketplace supervision.

## 27.1 Operational queues — P1

- Pending technician/provider verification.
- Unassigned bookings.
- Expiring opportunities.
- Unanswered opportunities.
- Overdue appointments.
- Jobs not started within policy.
- Completion pending.
- No-show reports.
- Open disputes and warranty claims.
- Support SLA breaches.
- Notification delivery failures.
- Failed background jobs.
- Suspicious activity reports.
- Provider/technician suspension cases.

## 27.2 Operational metrics

| Metric | Definition |
|---|---|
| Pending assignments | Eligible bookings awaiting assignment/acceptance |
| Opportunity response rate | Opportunities with a response divided by eligible delivered opportunities |
| Time to first response | Time from opportunity delivery to first response |
| Booking confirmation rate | Eligible requests converted to confirmed bookings |
| Completion rate | Confirmed bookings completed under the defined cohort |
| Cancellation rate | Bookings cancelled under the defined cohort |
| No-show rate | Confirmed appointments with validated no-show outcomes |
| Dispute rate | Eligible bookings with disputes |
| Verification backlog | Pending verification submissions by age |
| Support SLA breach rate | Tickets exceeding configured SLA |
| Notification failure rate | Failed deliveries divided by attempted deliveries |

Every metric needs a written definition, numerator, denominator, time window and exclusion rules. Do not compare metrics with inconsistent cohort definitions.

## 27.3 Manual overrides

Admin actions such as reassignment, cancellation, verification override or account restriction must:

- Require a specific permission.
- Require a reason.
- Record actor and timestamp.
- Record old and new values.
- Preserve the original event history.
- Notify affected users when policy requires it.
- Be reviewable by an authorized auditor.

---

# 28. Resilience, reliability and event governance

## 28.1 Resilience policies — P0

Define and configure:

- Timeouts for database and external operations.
- Retryable versus permanent error classification.
- Bounded retries with exponential backoff and jitter.
- Circuit breakers for unstable external dependencies.
- Graceful degradation for non-critical features.
- Database connection pool limits.
- Worker concurrency limits.
- Graceful process shutdown.
- Queue recovery and dead-letter handling.
- Scheduled-job coordination.
- Cache expiration and invalidation.
- Incident logging and escalation.

Do not retry non-idempotent business operations blindly. Use idempotency keys and transaction-safe logic.

## 28.2 Cache policy

For each cached data type, document:

- Cache key format.
- Value schema/version.
- TTL.
- Invalidation trigger.
- Maximum size/eviction assumptions.
- Behavior when cache is unavailable.
- Whether stale reads are acceptable.

Initial cache candidates: public service categories and low-risk catalogue data.

Do not use cache as the authority for booking availability, authorization, quotation acceptance or other critical business decisions. Revalidate against PostgreSQL.

## 28.3 Event contract standard

Every durable domain event should define:

```text
eventId
eventName
eventVersion
aggregateType
aggregateId
occurredAt
actorId
correlationId
causationId
payload
```

Examples:

```text
UserRegistered
TechnicianVerificationApproved
RepairRequestSubmitted
OpportunityOffered
QuotationSubmitted
QuotationAccepted
BookingConfirmed
BookingReassigned
BookingCancelled
JobStarted
JobCompleted
WarrantyClaimOpened
DisputeOpened
DisputeResolved
```

Also define:

- Owning domain/module.
- Producer transaction boundary.
- Consumer ownership.
- Payload schema and compatibility.
- Idempotency strategy.
- Ordering requirements.
- Retry and dead-letter policy.
- Event retention and privacy constraints.

Use the transactional outbox for business events that must be published after a committed transaction. Do not introduce Kafka for the modular-monolith MVP.

## 28.4 Operational objectives

Before production, define service-level indicators and objectives for:

- API availability.
- API latency.
- Error rate.
- Booking creation success.
- Queue processing delay.
- Notification delivery delay.
- Database availability.
- Backup completion and restore time.

Targets must be based on expected traffic and deployment capacity. Do not claim an SLA without operational evidence.

---

# 29. API, integration and platform governance

## 29.1 API governance

Add:

- OpenAPI contract review.
- Breaking-change policy.
- Deprecation and sunset process.
- API changelog.
- Contract tests.
- Pagination and filtering standards.
- Rate-limit headers and policy.
- Idempotency-key ownership, expiry and response replay behavior.
- Concurrency conflict semantics.
- Request content-type and size limits.
- Query complexity and bounded search behavior.

## 29.2 Integration governance — future-ready

If external integrations are added, support:

- Integration registry.
- Credential references stored securely.
- Webhook endpoint registration.
- Webhook signing and signature verification.
- Delivery attempts and response history.
- Retry and dead-letter behavior.
- Integration health status.
- Secret rotation.
- Integration disable/revoke workflow.

Do not expose secrets in API responses, logs or admin tables.

## 29.3 Security-related HTTP policy

Define and test:

- `Cache-Control` on sensitive responses.
- Request/correlation ID propagation.
- Strict CORS allowlist.
- Content Security Policy for the web application.
- Security headers.
- Request size limits.
- Correct content-type handling.
- Safe redirect policy.
- Cookie attributes and CSRF protection where cookies are used.

---

# 30. Product design system, accessibility and localization

## 30.1 Design deliverables — P0

Before implementing complex workflows, create:

1. Product sitemap.
2. Information architecture.
3. User-flow diagrams.
4. Low-fidelity wireframes.
5. High-fidelity designs for critical journeys.
6. Design tokens.
7. Component library.
8. Responsive behavior specifications.
9. Accessibility review.
10. Usability test notes and decisions.

## 30.2 Additional screens to include

Customer:

- Service discovery and search.
- Technician/provider comparison.
- Quotation comparison.
- Booking timeline.
- Reschedule flow.
- Service history.
- Warranty claim.
- Saved providers.
- Support and dispute detail.

Technician:

- Opportunity inbox.
- Quotation builder.
- Availability calendar.
- Job execution and evidence capture.
- Verification status.
- Service history.
- Performance summary.

Provider:

- Organization onboarding.
- Staff assignment board.
- Technician eligibility and availability.
- Service management.
- Branch management.
- Booking operations.
- Business performance.

Administration:

- Operations control center.
- Verification queue.
- Booking exception queue.
- Dispute and warranty queues.
- Fraud investigation.
- Incident management.
- Policy/configuration management.
- Audit-log review.

## 30.3 Accessibility — P0 baseline

Target WCAG 2.2 AA for core journeys:

- Keyboard-operable controls.
- Semantic HTML.
- Accessible labels and instructions.
- Screen-reader-compatible status changes.
- Visible focus indicators.
- Adequate color contrast.
- Accessible dialogs and menus.
- Error summaries and field-level errors.
- Reduced-motion support.
- Responsive zoom and reflow.
- Accessible tables and dashboards.

## 30.4 Localization and India-specific behavior

- Locale-aware date and time formatting.
- Explicit time-zone handling.
- INR formatting without floating-point errors.
- Unicode throughout the application.
- Translation resource files rather than hardcoded UI strings.
- Localized notification templates.
- Configurable Indian states, cities and PIN codes.
- Phone-number validation with country code.
- Regional language service categories as a future capability.

Legal and operational requirements must be reviewed for the actual launch model, including applicable consumer-protection, e-commerce, tax and data-protection requirements. This specification is not legal advice and does not establish compliance.

---

# 31. Database, privacy and data governance additions

## 31.1 Additional candidate entities

Add these to the domain inventory where the approved workflows require them:

| Entity | Purpose |
|---|---|
| `service_warranty_policies` | Versioned warranty terms |
| `booking_warranty_snapshots` | Terms applicable to a booking |
| `warranty_claims` | Warranty claim lifecycle |
| `warranty_claim_evidence` | Claim evidence |
| `warranty_events` | Claim history |
| `rework_jobs` | Follow-up work linked to original service |
| `service_evidence` | Work photos, notes and evidence metadata |
| `material_catalogue` | Parts/material reference |
| `material_usage` | Materials used in jobs |
| `saved_providers` | Customer favourites |
| `provider_branches` | Provider business locations |
| `provider_service_areas` | Provider coverage |
| `technician_training_records` | Training and policy acknowledgements |
| `booking_sla_records` | Deadline tracking |
| `service_level_policies` | Versioned SLA rules |
| `platform_incidents` | Operational incident records |
| `incident_events` | Incident history |
| `data_export_jobs` | User export processing |
| `financial_ledger_accounts` | Future financial accounts |
| `financial_ledger_transactions` | Future financial transaction grouping |
| `financial_ledger_entries` | Future immutable debit/credit entries |
| `payment_reconciliations` | Future provider reconciliation |
| `webhook_events` | Future external event receipt/delivery |
| `search_events` | Privacy-conscious search funnel analytics |

These are candidate entities, not a mandate to create one table per row. Normalize only after ERD review.

## 31.2 Data classification and handling

Classify data before production:

- Public: service categories and approved public provider information.
- Internal: operational metrics and non-sensitive platform configuration.
- Confidential: booking details, messages and organization records.
- Restricted: authentication secrets, identity documents, sensitive verification evidence and private residential details.

For each class, define:

- Authorized roles.
- Encryption requirements.
- Logging/redaction rules.
- Retention period.
- Export/deletion behavior.
- Backup handling.
- Access audit requirements.

## 31.3 Additional database policies

- Document transaction isolation for booking and assignment operations.
- Define connection pool limits.
- Define query timeout and slow-query monitoring.
- Define migration rollback/forward-fix strategy.
- Define archival and retention policy.
- Validate restore procedures.
- Define PII field protection where justified.
- Define referential integrity and deletion behavior.
- Introduce partitioning only when measured table volume and query patterns justify it.

---

# 32. Engineering governance and delivery management

## 32.1 Git and code review

Recommended solo/small-team workflow:

- Protected `main` branch.
- Short-lived feature branches.
- Pull requests for meaningful changes.
- No direct commits to protected main once CI is established.
- Conventional Commits or another documented commit convention.
- CODEOWNERS when multiple maintainers exist.
- Issue references in pull requests.

Example branch names:

```text
feature/authentication
feature/repair-requests
feature/booking-workflow
fix/booking-concurrency
chore/docker-setup
docs/architecture-decisions
```

Do not require a separate `develop` branch for a solo project unless it solves a real release-management need.

## 32.2 Issue and release management

Track:

- Epics.
- User stories.
- Engineering tasks.
- Bugs.
- Security issues.
- Technical debt.
- Documentation tasks.

Use Semantic Versioning where versioned releases are useful. Maintain a changelog and release notes. Document database migration requirements and rollback/forward-fix expectations for each release.

## 32.3 Pull request checklist

Every meaningful pull request should state:

- What changed.
- Why it changed.
- Related issue/story.
- Acceptance criteria satisfied.
- Tests performed.
- Database migration impact.
- API contract impact.
- Security/privacy impact.
- UI screenshots where useful.
- Documentation changes.
- Known limitations.

## 32.4 Dependency and technical-debt governance

- Review dependency updates regularly.
- Pin and lock dependencies.
- Review license changes and security advisories.
- Track deferred architectural work.
- Avoid adding dependencies for trivial functionality.
- Record exceptions to coding/security standards.
- Revisit technical debt during release planning.

---

# 33. Market validation and business feasibility

Technical implementation should not be treated as proof of marketplace demand.

## 33.1 Market validation — P0 before broad implementation

Research:

- Existing service marketplaces operating in the intended launch geography.
- Service categories and pricing models.
- Customer complaints and trust concerns.
- Technician/provider acquisition channels.
- Provider onboarding friction.
- Service quality and dispute patterns.
- Customer willingness to use a new marketplace.
- Existing alternatives such as local referrals and direct provider contact.

Use interviews, surveys and a small manual pilot where possible. Separate observed evidence from assumptions.

## 33.2 Supply-side validation

Answer:

- How will the first 20–50 technicians/providers be recruited?
- What value does FixLoop provide to them?
- What verification evidence is practical and lawful?
- How will availability be kept current?
- What response rate is needed for reliable matching?
- How will inactive or unresponsive providers be handled?

## 33.3 Demand-side validation

Answer:

- Who is the initial target customer?
- Which repair categories have sufficient demand?
- What makes customers trust the platform?
- What information is needed to compare quotations?
- What happens when no technician is available?
- What service quality expectation can realistically be supported?

## 33.4 Controlled launch recommendation

Start with:

- One city or tightly bounded service area.
- Three to five service categories.
- A small, manually verified provider/technician cohort.
- A limited number of customer journeys.
- Manual operational oversight.
- Measured booking, response, completion and dispute outcomes.

Expand geography and categories only after supply reliability and customer experience are validated.

## 33.5 Business assumptions register

Maintain a table with:

| Assumption | Evidence | Confidence | Validation method | Owner | Decision date |
|---|---|---|---|---|---|
| Customers want quotation comparison | To be researched | Unknown | Customer interviews/pilot | Product owner | TBD |
| Technicians will respond to leads | To be researched | Unknown | Provider pilot | Product owner | TBD |
| Initial categories have local supply | To be researched | Unknown | Supply mapping | Product owner | TBD |
| Commission model is viable | To be researched | Unknown | Provider interviews and financial model | Product owner | TBD |

Never present unvalidated assumptions as established market facts.

---

# 34. Updated MVP boundary and release gates

## 34.1 MVP additions

In addition to the earlier MVP list, include:

- Explicit marketplace operating model.
- Customer, technician and provider lifecycle foundations.
- Public service discovery and basic search.
- Booking and opportunity failure handling.
- Service evidence and customer work authorization.
- Warranty policy snapshot foundation.
- Basic operational queues.
- Event contracts and outbox governance.
- Cache policy for any cached data.
- Design system and accessibility baseline.
- Business assumptions register.
- Market validation before geographic expansion.

Full warranty claims, financial ledger, parts inventory, payment settlement, referral systems, advanced discovery and emergency service operations remain later capabilities unless the validated business model requires them.

## 34.2 Revised phase gates

Add these gates to the roadmap:

**Gate A — Business and operating-model approval**
- Marketplace model selected.
- Initial geography and service categories selected.
- Supply and demand acquisition assumptions documented.
- Cancellation, no-show, warranty and provider accountability policies approved.
- MVP scope frozen.

**Gate B — Domain and architecture approval**
- Domain boundaries approved.
- Request, quotation, booking, job, warranty and dispute state machines reviewed.
- Permission matrix approved.
- ERD and data dictionary reviewed.
- API and event contracts approved.
- Threat model and data classification completed.

**Gate C — Experience and implementation readiness**
- Core user journeys designed.
- Responsive wireframes reviewed.
- Accessibility baseline defined.
- Repository and local environment reproducible.
- CI quality gates active.
- Test data and critical scenarios prepared.

**Gate D — Release readiness**
- Critical authorization and concurrency tests pass.
- Backup and restore validated.
- Operational queues and failure visibility available.
- Security review completed.
- Support and incident runbooks prepared.
- No unresolved release-blocking defects.
- Public launch policies and legal review completed where applicable.

---

# 35. Additional documentation deliverables

Keep the master specification as the entry point. Create focused documents as the design becomes concrete:

```text
docs/
├── business/
│   ├── business-requirements.md
│   ├── marketplace-operating-model.md
│   ├── market-validation.md
│   ├── business-assumptions.md
│   ├── commercial-model.md
│   └── operating-policies.md
├── product/
│   ├── product-overview.md
│   ├── prd.md
│   ├── user-personas.md
│   ├── user-journeys.md
│   ├── business-rules.md
│   ├── release-scope.md
│   └── warranty-and-rework.md
├── architecture/
│   ├── system-architecture.md
│   ├── domain-boundaries.md
│   ├── event-catalogue.md
│   ├── resilience-strategy.md
│   └── adr/
├── database/
│   ├── database-design.md
│   ├── erd.md
│   ├── data-dictionary.md
│   ├── data-classification.md
│   ├── indexing-strategy.md
│   └── retention-policy.md
├── api/
│   ├── api-specification.md
│   ├── openapi.yaml
│   ├── api-governance.md
│   └── error-catalog.md
├── security/
│   ├── security-specification.md
│   ├── threat-model.md
│   ├── permissions-matrix.md
│   ├── secure-upload-policy.md
│   └── privacy-and-retention.md
├── design/
│   ├── information-architecture.md
│   ├── design-system.md
│   ├── accessibility.md
│   └── usability-testing.md
├── testing/
│   ├── test-strategy.md
│   ├── critical-scenarios.md
│   └── release-acceptance.md
├── operations/
│   ├── operations-control-center.md
│   ├── incident-management.md
│   ├── local-development.md
│   ├── docker.md
│   ├── ci-cd.md
│   ├── backup-restore.md
│   └── troubleshooting.md
└── governance/
    ├── git-workflow.md
    ├── pull-request-checklist.md
    ├── release-management.md
    └── technical-debt.md
```

Do not create empty documents just to match this tree. Create each document when its content is ready and link it from the master specification.

---

# 36. Version 2.0 final execution checklist

Before full implementation:

## Product and business
- [ ] Select and document the marketplace operating model.
- [ ] Approve provider and technician accountability rules.
- [ ] Define opportunity, quotation and booking policies.
- [ ] Define cancellation, no-show and rescheduling policies.
- [ ] Define service failure and warranty responsibilities.
- [ ] Select initial geography and service categories.
- [ ] Validate supply and demand assumptions.
- [ ] Document the future commercial model without implementing payments prematurely.

## Domain and data
- [ ] Define customer, technician and provider lifecycle transitions.
- [ ] Define warranty and rework boundaries.
- [ ] Define service evidence and authorization events.
- [ ] Define operational exception reason codes.
- [ ] Review candidate entities and normalize the ERD.
- [ ] Define data classification and retention.
- [ ] Define event schemas and consumer idempotency.

## Architecture and security
- [ ] Approve the modular-monolith boundaries.
- [ ] Define transaction and concurrency policies.
- [ ] Define Redis/cache failure behavior.
- [ ] Define queue recovery and dead-letter handling.
- [ ] Define API compatibility and idempotency policies.
- [ ] Complete threat modelling.
- [ ] Complete resource/organization authorization tests.
- [ ] Define operational objectives and recovery requirements.

## Experience and governance
- [ ] Complete core user journeys and wireframes.
- [ ] Establish design tokens and component standards.
- [ ] Review WCAG 2.2 AA requirements for core journeys.
- [ ] Define localization strategy.
- [ ] Establish Git and pull-request workflow.
- [ ] Establish issue, release and dependency governance.
- [ ] Prepare operational runbooks.

## Release
- [ ] Pass critical end-to-end workflows.
- [ ] Pass booking concurrency tests.
- [ ] Pass cross-user and cross-organization authorization tests.
- [ ] Validate backup and restore.
- [ ] Validate incident and support workflows.
- [ ] Complete security and accessibility review.
- [ ] Approve release scope and known limitations.

---

# 37. Version 2.0 engineering conclusion

FixLoop is intended to be a trustworthy local-services marketplace, not merely a collection of CRUD screens. Its quality depends on the full operating lifecycle: acquiring supply, matching demand, comparing quotations, confirming bookings, executing work, handling exceptions, resolving disputes, honoring approved warranty terms and maintaining an auditable record.

The recommended architecture remains a modular monolith with PostgreSQL as the system of record, organization-scoped authorization, explicit domain state machines, transactional outbox events, bounded background processing, reproducible local infrastructure and automated tests.

The new requirements do not justify adding microservices, Kubernetes, Kafka or paid infrastructure to the MVP. Complexity should be introduced only when validated product needs and measured operational constraints justify it.

**Version 2.0 is an expanded planning baseline, not a claim that every business decision has been settled.** Phase 0 must resolve the marked decisions, validate assumptions and freeze a coherent MVP before implementation begins.
