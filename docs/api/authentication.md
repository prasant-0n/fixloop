# FixLoop Authentication & RBAC Architecture (Phase 2)

## 1. Token & Cookie Model

- **Access Token:** Short-lived JWT (`15m`, configurable `JWT_ACCESS_TTL_SECONDS`) signed with `HS256` (`kid` header for rotation readiness) held strictly in browser memory (Zustand), never `localStorage`.
- **Refresh Token:** Cryptographically random 48-byte opaque token stored HMAC-SHA256 hashed in PostgreSQL `user_sessions` and delivered to browsers in cookie `fixloop_refresh` (`HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/api/v1/auth`).
- **Same-Origin Cookie Proxy:** `apps/web` rewrites `/api/v1/*` to `apps/api` so `SameSite=Lax` cookies work seamlessly across web and API origins.

## 2. Security Controls

- **Password Hashing:** Argon2id (`@node-rs/argon2`, `memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`).
- **Token-Family Reuse Detection:** Every login starts a `token_family_id`. Refreshing atomically locks `user_sessions` (`FOR UPDATE`), marks the prior row rotated, and issues a successor row in the same family. Replaying any rotated/revoked token revokes the entire `token_family_id`, sets Valkey user revocation, writes `login_events` + `audit_logs` + `outbox_events` (`AccountSecurityAlert`), and returns `401 TOKEN_REUSE_DETECTED`.
- **CSRF Protection:** Cookie routes (`/auth/refresh`, `/auth/logout`) enforce matching `Origin`/`Referer` or custom `X-Requested-With: FixLoopWeb` header.
- **Brute-Force & Rate Limits:** Endpoint rate limits (`express-rate-limit` + Valkey) plus 15-minute account lockout after 5 failed password attempts.
- **RBAC Privilege Boundaries:** Public registration allows only `CUSTOMER`, `TECHNICIAN`, or `PROVIDER_MANAGER`. Assigning `ADMIN` or `SUPER_ADMIN` requires `SUPER_ADMIN` role and mandatory `>= 10`-character audit reason.
