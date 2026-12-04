import { Redis } from 'ioredis';

export function createValkeyClient(valkeyUrl: string): Redis {
  return new Redis(valkeyUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
  });
}
