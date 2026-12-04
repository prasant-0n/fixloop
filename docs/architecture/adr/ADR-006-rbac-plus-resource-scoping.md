# ADR-006: Hybrid RBAC + Resource Ownership & Tenant Authorization

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

Actors can hold multiple roles (Sec 2.1) and access must be constrained both by capability and resource ownership/organization membership.

## Options Considered

1. **Role-only checks:** Vulnerable to horizontal BOLA/IDOR (Customer A reads Customer B).
2. **RBAC + Policy Layer (`*.policy.ts`) + Repository `ActorContext`:** Checks role capability at middleware and injects ownership/tenant scoping into persistence queries.

## Decision

Adopt **RBAC + Explicit Resource/Organization Policy Enforcement** backed by `roles`, `permissions`, `role_permissions`, and `user_role_assignments`.

## Consequences & Security Impact

- Deny-by-default authorization; eliminates BOLA/IDOR when tested with dedicated cross-user and cross-org negative tests.
