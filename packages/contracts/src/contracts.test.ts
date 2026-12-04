import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument, HealthLiveResponseSchema } from './index.js';

describe('contracts & OpenAPI generation', () => {
  it('generates a valid OpenAPI 3.1 document with health paths', () => {
    const doc = buildOpenApiDocument();
    expect(doc.openapi).toBe('3.1.0');
    expect(doc.paths?.['/api/v1/health/live']).toBeDefined();
    expect(doc.paths?.['/api/v1/health/ready']).toBeDefined();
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
});
