import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { PutObjectInput, StoragePort } from './storage.port.js';

export class LocalDiskStorageAdapter implements StoragePort {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    const resolved = path.resolve(this.rootDir, cleanKey);
    if (!resolved.startsWith(this.rootDir + path.sep)) {
      throw new Error('Unsafe storage object key traversal detected');
    }
    return resolved;
  }

  async putObject(input: PutObjectInput): Promise<void> {
    const fullPath = this.resolveSafePath(input.key);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    await fsp.writeFile(fullPath, input.buffer, { flag: 'wx' });
  }

  async getObjectStream(key: string): Promise<Readable> {
    const fullPath = this.resolveSafePath(key);
    await fsp.access(fullPath, fs.constants.R_OK);
    return fs.createReadStream(fullPath);
  }

  async deleteObject(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fsp.rm(fullPath, { force: true });
  }
}
