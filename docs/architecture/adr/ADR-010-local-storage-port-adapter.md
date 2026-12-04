# ADR-010: StoragePort with Local Private Disk Adapter

- **Date:** 2026-12-04
- **Status:** Accepted (Phase 0 — Resolves Gap G-09)

## Context

Users upload repair photos, service evidence, and sensitive technician/org KYC documents under a zero-cost local-first constraint.

## Options Considered

1. **Direct Multer calls to `public/` folder:** Insecure webroot exposure.
2. **Mandatory AWS S3 / R2:** Violates zero-cost offline/local-first requirement.
3. **`StoragePort` Interface + `LocalDiskStorageAdapter`:** Domain modules depend on an abstract port; MVP stores UUID-keyed files outside webroots (`./var/uploads`) with `file_objects` metadata in PostgreSQL.

## Decision

Implement **`StoragePort`** with `LocalDiskStorageAdapter` for MVP, magic-byte validation (`file-type`), EXIF stripping (`sharp`), and authorized streaming downloads (`GET /api/v1/files/:fileId/download`).

## Consequences & Security Impact

- Local disk is single-node only (documented limitation for future HA scaling via S3-compatible adapter swap).
- Restricted KYC document downloads are permission-checked and audit-logged.
