import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument, HealthLiveResponseSchema, RegisterRequestSchema } from './index.js';

describe('contracts & OpenAPI generation', () => {
  it('generates a valid OpenAPI 3.1 document with health and auth paths', () => {
    const doc = buildOpenApiDocument();
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths?.['/api/v1/health/live']).toBeDefined();
    expect(doc.paths?.['/api/v1/health/ready']).toBeDefined();
    expect(doc.paths?.['/api/v1/auth/register']).toBeDefined();
    expect(doc.paths?.['/api/v1/auth/login']).toBeDefined();
    expect(doc.paths?.['/api/v1/auth/refresh']).toBeDefined();
  });

  it('validates standard response envelope shape', () => {
    const parsed = HealthLiveResponseSchema.parse({
      success: true,
      message: 'Service alive',
      data: {
        status: 'ok',
        service: 'fixloop-api',
        timestamp: new Date().toISOString(),
      },
      meta: { requestId: 'req-1' },
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects self-registration for privileged roles and normalizes Indian phone numbers', () => {
    expect(() =>
      RegisterRequestSchema.parse({
        email: 'admin@example.com',
        password: 'StrongPassword1',
        fullName: 'Test Admin',
        role: 'ADMIN',
        acceptedPrivacyNotice: true,
        acceptedTerms: true,
      }),
    ).toThrow();

    const ok = RegisterRequestSchema.parse({
      email: ' Customer@Example.com ',
      password: 'StrongPassword1',
      fullName: 'Asha Rao',
      phone: '9876543210',
      role: 'CUSTOMER',
      acceptedPrivacyNotice: true,
      acceptedTerms: true,
    });
    expect(ok.email).toBe('customer@example.com');
    expect(ok.phone).toBe('+919876543210');
  });
});
