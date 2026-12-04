import type { Readable } from 'node:stream';

export interface PutObjectInput {
  key: string;
  buffer: Buffer;
}

export interface StoragePort {
  putObject(input: PutObjectInput): Promise<void>;
  getObjectStream(key: string): Promise<Readable>;
  deleteObject(key: string): Promise<void>;
}
