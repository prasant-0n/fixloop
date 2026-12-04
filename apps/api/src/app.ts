import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import type { Logger } from '@fixloop/logger';
import type { ApiEnv } from '@fixloop/config';
import type { Pool } from 'pg';
import type { Redis } from 'ioredis';
import { requestContextMiddleware } from './shared/http/request-context.js';
import { createGlobalErrorHandler, notFoundHandler } from './shared/http/error-handler.js';
import { HealthService } from './modules/health/health.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { createHealthRouter } from './modules/health/health.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface AppDependencies {
  env: ApiEnv;
  logger: Logger;
  pool: Pick<Pool, 'query'>;
  valkey: Pick<Redis, 'ping'>;
  extraRoutes?: (app: Express) => void;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.set('trust proxy', 1);

  // 1. Request ID & Correlation Context
  app.use(requestContextMiddleware);

  // 2. Security Headers
  app.use(helmet());

  // 3. Explicit CORS Allowlist
  app.use(
    cors({
      origin: deps.env.WEB_ORIGIN,
      credentials: true,
    }),
  );

  // 4. Structured HTTP Request Logging (never logs cookies/auth headers)
  app.use(
    pinoHttp({
      logger: deps.logger,
      customProps: (_req, res) => ({ requestId: res.locals.requestId }),
    }),
  );

  // 5. Bounded Body & Cookie Parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // 6. Baseline API Rate Limiter
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path.startsWith('/v1/health'),
    }),
  );

  // Sensitive Cache-Control default
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
  });

  // Development Swagger UI
  if (deps.env.NODE_ENV === 'development') {
    const openApiFile = path.resolve(__dirname, '../../../docs/api/openapi.yaml');
    if (fs.existsSync(openApiFile)) {
      const openApiDoc = YAML.parse(fs.readFileSync(openApiFile, 'utf8')) as Record<
        string,
        unknown
      >;
      app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDoc));
    }
  }

  // Domain Routers (/api/v1)
  const v1 = express.Router();
  const healthService = new HealthService(deps.pool, deps.valkey);
  const healthController = new HealthController(healthService);
  v1.use('/health', createHealthRouter(healthController));

  app.use('/api/v1', v1);

  if (deps.extraRoutes) {
    deps.extraRoutes(app);
  }

  // 404 & Centralized Error Handling
  app.use(notFoundHandler);
  app.use(createGlobalErrorHandler(deps.logger, deps.env.NODE_ENV));

  return app;
}
