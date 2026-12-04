# FixLoop Threat Model (STRIDE + OWASP ASVS L2 Baseline)

## 1. Security Boundaries

1. **Browser <-> Next.js / Express Edge:** Untrusted client input; HTTPS/TLS in prod; same-origin cookie proxy; Helmet + strict CSP + CORS allowlist.
2. **Application Layer <-> PostgreSQL:** Parameterized Drizzle queries; runtime app role `fixloop_app` restricted to `SELECT/INSERT/UPDATE/DELETE` (no `DROP`/`ALTER`).
3. **Tenant & Ownership Boundary:** Every repository read/write takes explicit `ActorContext { userId, role, orgIds }` and enforces ownership or `organization_id`.

## 2. STRIDE Control Matrix

| STRIDE Threat              | FixLoop Attack Vector                                                                                   | Control                                                                                                                                                                                   | Automated Verification         |
| -------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **Spoofing**               | Refresh token theft, OTP/login brute-force, account enumeration                                         | Argon2id (`m=65536, t=3`); 15m `EdDSA/RS256` JWT + rotating `HttpOnly; SameSite=Lax` refresh cookie with **Token Family Reuse Detection**; uniform 200 forgot-password; rate limit 10/15m | Scenarios #5, #6, #22          |
| **Tampering**              | Client alters quote price, mutates `ACCEPTED` quote, skips workflow states                              | Server recomputes totals via `decimal.js`; state transition allowlist; PostgreSQL `BEFORE UPDATE` immutability trigger on accepted quotes; Zod `.strict()`                                | Scenarios #11, #12, #13        |
| **Repudiation**            | Disputed booking acceptance or silent admin moderation override                                         | Append-only `booking_events`, `dispute_events`, `audit_logs` written inside the same ACID transaction with `actor_id`, `request_id`, `reason`, `old_value`, `new_value`                   | All state & admin tests        |
| **Information Disclosure** | IDOR/BOLA across customers/orgs; residential address leak before booking; unauthenticated KYC doc fetch | Mandatory `ActorContext` filtering; exact street address hidden in `/opportunities`; non-webroot `StoragePort` + authorized download; Pino PII redaction; prod error sanitizer            | Scenarios #1, #2, #3, #17, #23 |
| **Denial of Service**      | Oversized file upload, pagination OOM, concurrent booking lock storms                                   | `5MB` image / `10MB` PDF cap; max `limit=100`; Valkey sliding-window rate limits; `10s` PG `statement_timeout`; `btree_gist` conflict rejection                                           | Scenario #18 + k6 load tests   |
| **Elevation of Privilege** | Tech calls org manager endpoints; Admin grants `Super Admin`                                            | Deny-by-default RBAC middleware; `Super Admin` assignment restricted exclusively to `Super Admin`; tenant membership verified in DB                                                       | Scenario #4                    |
