import crypto from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';
import { SignJWT, jwtVerify } from 'jose';
import type { ApiEnv } from '@fixloop/config';
import type { VerifiedAccessToken } from '../../shared/auth/auth.middleware.js';

export class IamCrypto {
  private readonly jwtSecretBytes: Uint8Array;

  constructor(
    private readonly env: Pick<
      ApiEnv,
      | 'JWT_SIGNING_SECRET'
      | 'JWT_ISSUER'
      | 'JWT_AUDIENCE'
      | 'JWT_ACCESS_TTL_SECONDS'
      | 'JWT_KEY_ID'
      | 'REFRESH_TOKEN_HMAC_SECRET'
    >,
  ) {
    this.jwtSecretBytes = new TextEncoder().encode(env.JWT_SIGNING_SECRET);
  }

  async hashPassword(plain: string): Promise<string> {
    // Algorithm 2 = Argon2id (NAPI-RS const enum safe under isolatedModules)
    return argon2Hash(plain, {
      algorithm: 2,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verifyPassword(hashValue: string, plain: string): Promise<boolean> {
    try {
      return await argon2Verify(hashValue, plain);
    } catch {
      return false;
    }
  }

  generateOpaqueToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('base64url');
  }

  generateNumericOtp(): string {
    return crypto.randomInt(100_000, 1_000_000).toString();
  }

  hashToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', this.env.REFRESH_TOKEN_HMAC_SECRET)
      .update(rawToken)
      .digest('hex');
  }

  hashIdentifier(value: string): string {
    return crypto
      .createHmac('sha256', this.env.REFRESH_TOKEN_HMAC_SECRET)
      .update(value.toLowerCase().trim())
      .digest('hex');
  }

  async signAccessToken(params: {
    userId: string;
    sessionId: string;
    roles: string[];
  }): Promise<string> {
    return new SignJWT({
      sid: params.sessionId,
      roles: params.roles,
    })
      .setProtectedHeader({ alg: 'HS256', kid: this.env.JWT_KEY_ID, typ: 'JWT' })
      .setIssuer(this.env.JWT_ISSUER)
      .setAudience(this.env.JWT_AUDIENCE)
      .setSubject(params.userId)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${this.env.JWT_ACCESS_TTL_SECONDS}s`)
      .sign(this.jwtSecretBytes);
  }

  verifyAccessToken = async (token: string): Promise<VerifiedAccessToken> => {
    const { payload } = await jwtVerify(token, this.jwtSecretBytes, {
      issuer: this.env.JWT_ISSUER,
      audience: this.env.JWT_AUDIENCE,
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      typeof payload.iat !== 'number'
    ) {
      throw new Error('Malformed access token claims');
    }

    return {
      userId: payload.sub,
      sessionId: payload.sid,
      iatSeconds: payload.iat,
    };
  };
}
