import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  ApiErrorResponseSchema,
  HealthLiveResponseSchema,
  HealthReadyResponseSchema,
} from './schemas.js';

export interface OpenApiDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  servers?: Array<{ url: string; description?: string }>;
  paths?: Record<string, unknown>;
  components?: Record<string, unknown>;
}

export function buildOpenApiDocument(): OpenApiDocument {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/health/live',
    tags: ['Health'],
    summary: 'Liveness probe',
    responses: {
      200: {
        description: 'Service process is alive',
        content: { 'application/json': { schema: HealthLiveResponseSchema } },
      },
    },
  });

  registry.registerPath({
    method: 'get',
    path: '/api/v1/health/ready',
    tags: ['Health'],
    summary: 'Readiness probe checking PostgreSQL and Valkey',
    responses: {
      200: {
        description: 'All core dependencies are healthy',
        content: { 'application/json': { schema: HealthReadyResponseSchema } },
      },
      503: {
        description: 'One or more required dependencies are unavailable',
        content: { 'application/json': { schema: ApiErrorResponseSchema } },
      },
    },
  });

  const generator = new OpenApiGeneratorV31(registry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'FixLoop API',
      version: '1.0.0',
      description: 'Versioned REST API for FixLoop local repair-services marketplace.',
    },
    servers: [{ url: 'http://localhost:4000', description: 'Local development API' }],
  }) as unknown as OpenApiDocument;
}
