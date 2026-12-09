import type { SupportedUploadKind } from './upload-validator.js';

/**
 * Deterministically strips EXIF, GPS, XMP, ICC, and text comment chunks
 * from JPEG, PNG, and WebP buffers before writing to private storage.
 */
export function stripImageMetadata(buffer: Buffer, kind: SupportedUploadKind): Buffer {
  if (kind === 'JPEG') return stripJpegMetadata(buffer);
  if (kind === 'PNG') return stripPngMetadata(buffer);
  if (kind === 'WEBP') return stripWebpMetadata(buffer);
  return buffer;
}

function stripJpegMetadata(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return buf;
  }

  const out: Buffer[] = [buf.subarray(0, 2)]; // Keep SOI (FF D8)
  let offset = 2;

  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) break;

    const marker = buf[offset + 1]!;
    // Padding FF bytes
    if (marker === 0xff) {
      offset += 1;
      continue;
    }

    // Start of Scan (FF DA) -> remainder is scan image data until EOI
    if (marker === 0xda) {
      out.push(buf.subarray(offset));
      return Buffer.concat(out);
    }

    // Standalone markers without length (RST0..RST7, SOI, EOI, TEM)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      out.push(buf.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    if (offset + 4 > buf.length) break;
    const segmentLen = buf.readUInt16BE(offset + 2);
    if (segmentLen < 2 || offset + 2 + segmentLen > buf.length) break;

    // Strip APP1..APP15 (0xE1..0xEF, containing EXIF/GPS/XMP/IPTC) and COM (0xFE)
    const isMetadataSegment = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadataSegment) {
      out.push(buf.subarray(offset, offset + 2 + segmentLen));
    }

    offset += 2 + segmentLen;
  }

  return Buffer.concat(out);
}

const PNG_STRIPPED_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'iCCP']);

function stripPngMetadata(buf: Buffer): Buffer {
  if (buf.length < 8) return buf;
  const out: Buffer[] = [buf.subarray(0, 8)]; // 8-byte PNG signature
  let offset = 8;

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const totalChunkSize = 12 + length;
    if (offset + totalChunkSize > buf.length) break;

    const chunkType = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (!PNG_STRIPPED_CHUNKS.has(chunkType)) {
      out.push(buf.subarray(offset, offset + totalChunkSize));
    }
    offset += totalChunkSize;
    if (chunkType === 'IEND') break;
  }

  return Buffer.concat(out);
}

const WEBP_STRIPPED_CHUNKS = new Set(['EXIF', 'XMP ', 'ICCP']);

function stripWebpMetadata(buf: Buffer): Buffer {
  if (buf.length < 12) return buf;
  const chunks: Buffer[] = [];
  let offset = 12;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const paddedSize = chunkSize + (chunkSize % 2);
    const totalSize = 8 + paddedSize;
    if (offset + 8 + chunkSize > buf.length) break;

    if (!WEBP_STRIPPED_CHUNKS.has(chunkId)) {
      chunks.push(buf.subarray(offset, Math.min(buf.length, offset + totalSize)));
    }
    offset += totalSize;
  }

  const payload = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + payload.length, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, payload]);
}
