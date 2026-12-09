import { describe, expect, it } from 'vitest';
import { stripImageMetadata } from './exif-stripper.js';

function buildPngChunk(type: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  header.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4); // dummy CRC for structure test
  return Buffer.concat([header, data, crc]);
}

describe('stripImageMetadata (EXIF / GPS / XMP scrubbing)', () => {
  it('strips APP1 EXIF/GPS and COM segments from JPEG buffers while preserving image scan', () => {
    const soi = Buffer.from([0xff, 0xd8]);
    const jfif = Buffer.from([0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]);
    const secretPayload = Buffer.from('Exif\0\0GPS_LAT_12.9352_LON_77.6245', 'ascii');
    const app1Header = Buffer.alloc(4);
    app1Header.writeUInt8(0xff, 0);
    app1Header.writeUInt8(0xe1, 1);
    app1Header.writeUInt16BE(2 + secretPayload.length, 2);
    const app1 = Buffer.concat([app1Header, secretPayload]);
    const scan = Buffer.from([
      0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x3f, 0x00, 0x11, 0xff, 0xd9,
    ]);

    const dirtyJpeg = Buffer.concat([soi, jfif, app1, scan]);
    const cleanJpeg = stripImageMetadata(dirtyJpeg, 'JPEG');

    expect(cleanJpeg[0]).toBe(0xff);
    expect(cleanJpeg[1]).toBe(0xd8);
    expect(cleanJpeg.toString('latin1')).not.toContain('GPS_LAT_12.9352');
    expect(cleanJpeg.includes(Buffer.from([0xff, 0xda]))).toBe(true);
  });

  it('strips eXIf and tEXt chunks from PNG buffers while keeping signature, IHDR, IDAT, IEND', () => {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdr = buildPngChunk('IHDR', Buffer.alloc(13, 0x01));
    const exif = buildPngChunk('eXIf', Buffer.from('CameraSerialSecret123', 'ascii'));
    const text = buildPngChunk('tEXt', Buffer.from('Location\0Koramangala', 'ascii'));
    const idat = buildPngChunk('IDAT', Buffer.from([0x78, 0x9c, 0x01, 0x02]));
    const iend = buildPngChunk('IEND', Buffer.alloc(0));

    const dirtyPng = Buffer.concat([sig, ihdr, exif, text, idat, iend]);
    const cleanPng = stripImageMetadata(dirtyPng, 'PNG');

    expect(cleanPng.subarray(0, 8).equals(sig)).toBe(true);
    expect(cleanPng.toString('ascii')).toContain('IHDR');
    expect(cleanPng.toString('ascii')).toContain('IDAT');
    expect(cleanPng.toString('ascii')).toContain('IEND');
    expect(cleanPng.toString('ascii')).not.toContain('CameraSerialSecret123');
    expect(cleanPng.toString('ascii')).not.toContain('Koramangala');
  });

  it('strips EXIF chunk from WebP buffers cleanly', () => {
    const vp8 = Buffer.concat([
      Buffer.from('VP8 ', 'ascii'),
      Buffer.from([0x04, 0x00, 0x00, 0x00]),
      Buffer.from([0x11, 0x22, 0x33, 0x44]),
    ]);
    const exifPayload = Buffer.from('PrivateGeoTag', 'ascii'); // odd 13 bytes -> padded
    const exifHeader = Buffer.alloc(8);
    exifHeader.write('EXIF', 0, 'ascii');
    exifHeader.writeUInt32LE(exifPayload.length, 4);
    const exifChunk = Buffer.concat([exifHeader, exifPayload, Buffer.from([0x00])]);

    const body = Buffer.concat([vp8, exifChunk]);
    const riffHeader = Buffer.alloc(12);
    riffHeader.write('RIFF', 0, 'ascii');
    riffHeader.writeUInt32LE(4 + body.length, 4);
    riffHeader.write('WEBP', 8, 'ascii');

    const dirtyWebp = Buffer.concat([riffHeader, body]);
    const cleanWebp = stripImageMetadata(dirtyWebp, 'WEBP');

    expect(cleanWebp.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(cleanWebp.subarray(8, 12).toString('ascii')).toBe('WEBP');
    expect(cleanWebp.toString('ascii')).not.toContain('PrivateGeoTag');
    expect(cleanWebp.readUInt32LE(4)).toBe(cleanWebp.length - 8);
  });
});
