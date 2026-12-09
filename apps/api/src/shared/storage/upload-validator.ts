import crypto from 'node:crypto';
import path from 'node:path';
import { AppError, ValidationError } from '@fixloop/shared-kernel';

export type SupportedUploadKind = 'PDF' | 'PNG' | 'JPEG' | 'WEBP';

interface MagicRule {
  kind: SupportedUploadKind;
  mimeType: string;
  extension: string;
  match: (buf: Buffer) => boolean;
}

const MAGIC_RULES: ReadonlyArray<MagicRule> = [
  {
    kind: 'PDF',
    mimeType: 'application/pdf',
    extension: 'pdf',
    // %PDF-
    match: (buf) => buf.length >= 5 && buf.subarray(0, 5).equals(Buffer.from('%PDF-', 'ascii')),
  },
  {
    kind: 'PNG',
    mimeType: 'image/png',
    extension: 'png',
    // 89 50 4E 47 0D 0A 1A 0A
    match: (buf) =>
      buf.length >= 8 &&
      buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    kind: 'JPEG',
    mimeType: 'image/jpeg',
    extension: 'jpg',
    // FF D8 FF
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    kind: 'WEBP',
    mimeType: 'image/webp',
    extension: 'webp',
    // RIFF....WEBP
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).equals(Buffer.from('RIFF', 'ascii')) &&
      buf.subarray(8, 12).equals(Buffer.from('WEBP', 'ascii')),
  },
];

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
};

export interface ValidatedUploadFile {
  kind: SupportedUploadKind;
  mimeType: string;
  extension: string;
  sanitizedFilename: string;
  sha256: string;
  byteSize: number;
  storageKey: string;
}

export function normalizeClaimedMime(mimeType: string): string {
  const lower = mimeType.toLowerCase().trim();
  return MIME_ALIASES[lower] ?? lower;
}

export function sanitizeFilename(rawName: string, fallbackExt: string): string {
  const base = path.basename(rawName || `document.${fallbackExt}`);
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '');
  return (cleaned || `document.${fallbackExt}`).slice(0, 120);
}

export function validateUploadedBinary(params: {
  buffer: Buffer;
  originalFilename: string;
  claimedMimeType: string;
  allowedKinds: ReadonlyArray<SupportedUploadKind>;
  maxBytes: number;
  keyPrefix?: string;
}): ValidatedUploadFile {
  const { buffer, originalFilename, claimedMimeType, allowedKinds, maxBytes } = params;

  if (!buffer || buffer.length === 0) {
    throw new ValidationError('Uploaded file cannot be empty');
  }

  if (buffer.length > maxBytes) {
    throw new AppError({
      code: 'VALIDATION_ERROR',
      message: `Uploaded file exceeds maximum allowed limit of ${maxBytes} bytes`,
      httpStatus: 413,
    });
  }

  const detected = MAGIC_RULES.find((rule) => rule.match(buffer));
  if (!detected) {
    throw new AppError({
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Unsupported or invalid binary signature. Allowed formats: PDF, PNG, JPEG, WebP.',
      httpStatus: 415,
    });
  }

  if (!allowedKinds.includes(detected.kind)) {
    throw new AppError({
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: `File format ${detected.kind} is not permitted for this endpoint`,
      httpStatus: 415,
    });
  }

  const normalizedClaimed = normalizeClaimedMime(claimedMimeType);
  if (normalizedClaimed && normalizedClaimed !== detected.mimeType) {
    throw new AppError({
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: `Declared MIME type (${claimedMimeType}) does not match file magic bytes (${detected.mimeType})`,
      httpStatus: 415,
    });
  }

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const prefix = (params.keyPrefix ?? 'kyc').replace(/[^a-zA-Z0-9/_-]/g, '');
  const storageKey = `${prefix}/${year}/${month}/${crypto.randomUUID()}.${detected.extension}`;

  return {
    kind: detected.kind,
    mimeType: detected.mimeType,
    extension: detected.extension,
    sanitizedFilename: sanitizeFilename(originalFilename, detected.extension),
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    byteSize: buffer.length,
    storageKey,
  };
}
