import { describe, expect, it } from 'vitest';
import { loadApiEnv } from '@fixloop/config';
import { IamCrypto } from './iam.crypto.js';
import { canAssignRole, canManageUserStatus, canRevokeSession } from './iam.policy.js';

const testEnv = loadApiEnv({
  DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5433/fixloop_test',
  VALKEY_URL: 'redis://127.0.0.1:6379',
  JWT_SIGNING_SECRET: 'unit_test_jwt_signing_secret_32_characters',
  REFRESH_TOKEN_HMAC_SECRET: 'unit_test_refresh_hmac_secret_32_characters',
});

describe('IamCrypto', () => {
  const cryptoSvc = new IamCrypto(testEnv);

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await cryptoSvc.hashPassword('StrongPassword123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await cryptoSvc.verifyPassword(hash, 'StrongPassword123')).toBe(true);
    expect(await cryptoSvc.verifyPassword(hash, 'WrongPassword123')).toBe(false);
  });

  it('signs and verifies short-lived JWT access tokens with sid and sub', async () => {
    const token = await cryptoSvc.signAccessToken({
      userId: '11111111-1111-1111-1111-111111111111',
      sessionId: '22222222-2222-2222-2222-222222222222',
      roles: ['CUSTOMER'],
    });
    const verified = await cryptoSvc.verifyAccessToken(token);
    expect(verified.userId).toBe('11111111-1111-1111-1111-111111111111');
    expect(verified.sessionId).toBe('22222222-2222-2222-2222-222222222222');
  });
});

describe('IAM policy rules', () => {
  it('restricts ADMIN and SUPER_ADMIN role assignments to SUPER_ADMIN', () => {
    expect(canAssignRole(['ADMIN'], 'MODERATOR')).toBe(true);
    expect(canAssignRole(['ADMIN'], 'ADMIN')).toBe(false);
    expect(canAssignRole(['ADMIN'], 'SUPER_ADMIN')).toBe(false);
    expect(canAssignRole(['SUPER_ADMIN'], 'ADMIN')).toBe(true);
    expect(canAssignRole(['CUSTOMER'], 'MODERATOR')).toBe(false);
  });

  it('blocks self-suspension and prevents standard ADMIN from modifying SUPER_ADMIN', () => {
    expect(canManageUserStatus('u1', 'u1', ['SUPER_ADMIN'], ['CUSTOMER'])).toBe(false);
    expect(canManageUserStatus('u1', 'u2', ['ADMIN'], ['SUPER_ADMIN'])).toBe(false);
    expect(canManageUserStatus('u1', 'u2', ['ADMIN'], ['CUSTOMER'])).toBe(true);
    expect(canRevokeSession('u1', 'u2')).toBe(false);
    expect(canRevokeSession('u1', 'u1')).toBe(true);
  });
});
