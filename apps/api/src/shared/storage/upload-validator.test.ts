import { describe, expect, it } from 'vitest';
import { AppError, ValidationError } from '@fixloop/shared-kernel';
import { validateUploadedBinary } from './upload-validator.js';

const PDF_BYTES = Buffer.concat([
  Buffer.from('%PDF-1.7\n1 0 obj\n', 'ascii'),
  Buffer.alloc(64, 0x20),
]);
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32, 0x01),
]);
const JPEG_BYTES = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 0x02)]);
const WEBP_BYTES = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.alloc(24, 0x03),
]);

describe('validateUploadedBinary (Scenario #18)', () => {
  it('accepts valid PDF, PNG, JPEG, and WebP signatures matching MIME type', () => {
    const pdf = validateUploadedBinary({
      buffer: PDF_BYTES,
      originalFilename: '../../aadhaar card (1).pdf',
      claimedMimeType: 'application/pdf',
      allowedKinds: ['PDF', 'PNG', 'JPEG', 'WEBP'],
      maxBytes: 1024 * 1024,
    });
    expect(pdf.kind).toBe('PDF');
    expect(pdf.sanitizedFilename).toBe('aadhaar_card_1_.pdf');
    expect(pdf.storageKey).toMatch(/^kyc\/\d{4}\/\d{2}\/[0-9a-f-]+\.pdf$/);

    const png = validateUploadedBinary({
      buffer: PNG_BYTES,
      originalFilename: 'cert.png',
      claimedMimeType: 'image/png',
      allowedKinds: ['PNG'],
      maxBytes: 1024 * 1024,
    });
    expect(png.mimeType).toBe('image/png');

    const jpg = validateUploadedBinary({
      buffer: JPEG_BYTES,
      originalFilename: 'photo.jpg',
      claimedMimeType: 'image/jpg',
      allowedKinds: ['JPEG'],
      maxBytes: 1024 * 1024,
    });
    expect(jpg.mimeType).toBe('image/jpeg');

    const webp = validateUploadedBinary({
      buffer: WEBP_BYTES,
      originalFilename: 'photo.webp',
      claimedMimeType: 'image/webp',
      allowedKinds: ['WEBP'],
      maxBytes: 1024 * 1024,
    });
    expect(webp.kind).toBe('WEBP');
  });

  it('rejects spoofed SVG/HTML and executable binaries renamed as PDF/PNG', () => {
    const fakeSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    expect(() =>
      validateUploadedBinary({
        buffer: fakeSvg,
        originalFilename: 'xss.png',
        claimedMimeType: 'image/png',
        allowedKinds: ['PNG'],
        maxBytes: 1024 * 1024,
      }),
    ).toThrowError(AppError);

    const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-pe-executable');
    expect(() =>
      validateUploadedBinary({
        buffer: fakeExe,
        originalFilename: 'payload.pdf',
        claimedMimeType: 'application/pdf',
        allowedKinds: ['PDF'],
        maxBytes: 1024 * 1024,
      }),
    ).toThrowError(AppError);
  });

  it('rejects claimed MIME mismatch against magic bytes', () => {
    expect(() =>
      validateUploadedBinary({
        buffer: PNG_BYTES,
        originalFilename: 'cert.pdf',
        claimedMimeType: 'application/pdf',
        allowedKinds: ['PDF', 'PNG'],
        maxBytes: 1024 * 1024,
      }),
    ).toThrowError(AppError);
  });

  it('rejects empty and oversize payloads', () => {
    expect(() =>
      validateUploadedBinary({
        buffer: Buffer.alloc(0),
        originalFilename: 'empty.pdf',
        claimedMimeType: 'application/pdf',
        allowedKinds: ['PDF'],
        maxBytes: 1024,
      }),
    ).toThrowError(ValidationError);

    expect(() =>
      validateUploadedBinary({
        buffer: PDF_BYTES,
        originalFilename: 'big.pdf',
        claimedMimeType: 'application/pdf',
        allowedKinds: ['PDF'],
        maxBytes: 10,
      }),
    ).toThrowError(AppError);
  });
});
