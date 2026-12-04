# FixLoop Secure Upload & Private Document Delivery Policy (Sec 9.3, 11.3, 23.4)

## 1. Storage Architecture

- **Abstraction:** `StoragePort` interface in `apps/api/src/shared/storage/` (`putObject`, `getObjectStream`, `deleteObject`).
- **MVP Implementation:** `LocalDiskStorageAdapter` storing files under `STORAGE_ROOT_DIR` (`./var/uploads/<domain>/<uuidv4>.<ext>`), strictly **outside** Express static roots and Next.js `public/`.

## 2. Upload Validation Pipeline

1. **Size Caps:** `<= 5 MB` for images (request/job evidence); `<= 10 MB` for KYC documents.
2. **Allowlist & Magic Bytes:** Validate extension, MIME header, and **binary magic bytes** (`file-type`) — reject mismatched extensions (e.g., `.exe` renamed `.jpg`).
   - Allowed images: `image/jpeg`, `image/png`, `image/webp`.
   - Allowed KYC docs: `application/pdf`, `image/jpeg`, `image/png`.
3. **EXIF Stripping & Re-encoding:** Re-encode customer/job images via `sharp` to strip GPS EXIF coordinates and embedded polyglot payloads.
4. **Metadata Integrity:** Store `sha256`, `byte_size`, `mime_type`, `uploaded_by`, and `access_scope` (`PRIVATE_OWNER | KYC_RESTRICTED | BOOKING_PARTICIPANTS`) in `file_objects`.
5. **Optional Malware Scanning:** Docker Compose `--profile security` enables ClamAV stream scanning hook prior to persistence.

## 3. Authorized Download Rules

- Never expose direct disk paths. Serve exclusively via `GET /api/v1/files/:fileId/download`.
- Verify `ActorContext` access scope (owner, assigned booking participant, or authorized KYC reviewer/admin).
- Emit `audit_logs` entry on every `KYC_RESTRICTED` download.
- Set headers: `Content-Disposition: attachment; filename="<safe-name>"`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
