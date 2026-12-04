# ADR-011: Short-Lived JWT Access + Rotating Refresh Cookies

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0)

## Context

FixLoop requires browser session security, multi-device session listing/revocation, refresh token theft detection, and CSRF safety.

## Options Considered

1. **Long-lived JWT in `localStorage`:** Vulnerable to XSS theft and hard to revoke immediately.
2. **15m JWT in memory + Rotating Opaque Refresh Token in `HttpOnly; Secure; SameSite=Lax` Cookie:** Limits XSS exposure and enables immediate token-family reuse detection.

## Decision

Use **Argon2id** password hashing, **15-minute `EdDSA/RS256` (or HS256 dev) JWT** access tokens with `kid`, and **rotating opaque refresh tokens** stored hashed in `user_sessions` with `token_family_id` reuse detection.

## Consequences & Security Impact

- Replaying a previously rotated refresh token revokes the entire `token_family_id` and records a security event.
- Cookie endpoints (`/auth/refresh`, `/auth/logout`) enforce Origin/CSRF validation.
