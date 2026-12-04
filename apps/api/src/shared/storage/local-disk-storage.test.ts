import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LocalDiskStorageAdapter } from './local-disk-storage.adapter.js';

describe('LocalDiskStorageAdapter', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    for (const dir of createdDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    createdDirs.length = 0;
  });

  it('stores and reads files safely inside rootDir and blocks path traversal', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fixloop-storage-'));
    createdDirs.push(tmpDir);

    const adapter = new LocalDiskStorageAdapter(tmpDir);
    await adapter.putObject({ key: 'kyc/doc-1.txt', buffer: Buffer.from('verified') });

    const stream = await adapter.getObjectStream('kyc/doc-1.txt');
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString('utf8')).toBe('verified');

    await expect(
      adapter.putObject({ key: '../../etc/passwd', buffer: Buffer.from('nope') }),
    ).rejects.toThrow(/traversal/i);
  });
});
