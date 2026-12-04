# FixLoop RBAC & Resource-Scoping Permissions Matrix (Sec 2.2)

Authorization is evaluated server-side in two layers:

1. **RBAC Capability Check:** Does the actor hold the required permission string via `user_role_assignments -> role_permissions`?
2. **Resource / Tenant Policy (`*.policy.ts`):** Does the actor own the record, hold active assignment, or belong to the owning `organization_id`?

| Permission Key          | Guest | Customer | Technician   | Provider Manager | Moderator | Support Agent | Admin          | Super Admin | Resource / Tenant Predicate                                      |
| ----------------------- | ----- | -------- | ------------ | ---------------- | --------- | ------------- | -------------- | ----------- | ---------------------------------------------------------------- |
| `catalogue:read:public` | Yes   | Yes      | Yes          | Yes              | Yes       | Yes           | Yes            | Yes         | Active categories/services & approved public profiles only       |
| `repair_request:create` | No    | Yes      | No           | Policy           | No        | Audited       | Audited        | Audited     | `actor.userId === customerId`; address ownership verified        |
| `repair_request:read`   | No    | Own      | Matched      | Org Scope        | Case      | Ticket        | Yes            | Yes         | Own OR matched candidate OR org service scope                    |
| `quotation:create`      | No    | No       | Approved     | Org Approved     | No        | No            | No             | No          | Verified status + active matching opportunity                    |
| `quotation:respond`     | No    | Own Req  | No           | No               | No        | No            | No             | No          | `actor.userId === repairRequest.customerId`                      |
| `booking:accept`        | No    | No       | Assigned     | Org Manager      | No        | No            | No             | No          | Approved tech + active org membership if `providerOrgId != null` |
| `booking:execute`       | No    | No       | Assigned     | No               | No        | No            | No             | No          | `actor.technicianId === booking.assignedTechnicianId`            |
| `booking:cancel`        | No    | Own      | Assigned     | Org Scope        | No        | No            | Override       | Override    | Cancellation policy cutoff checked; Admin requires reason        |
| `organization:manage`   | No    | No       | No           | Own Org          | No        | No            | Restricted     | Governance  | Active `organization_members` row for target `organizationId`    |
| `technician:verify`     | No    | No       | No           | No               | Delegated | No            | Yes            | Yes         | Mandatory decision reason + `audit_logs`                         |
| `dispute:resolve`       | No    | No       | No           | No               | Escalated | Assigned      | Yes            | Yes         | Internal staff notes stripped from non-staff DTOs                |
| `audit_log:read`        | No    | No       | Own Activity | Own Org          | Case      | Ticket        | Scoped         | Full        | Restricted PII fields masked unless explicit privilege           |
| `role:assign`           | No    | No       | No           | No               | No        | No            | Non-Privileged | Full        | Only `Super Admin` can assign `Admin` / `Super Admin`            |
