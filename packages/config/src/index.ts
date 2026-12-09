import { z } from 'zod';

const nodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
const logLevelSchema = z
  .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  .default('info');

const apiEnvSchema = z.object({
  NODE_ENV: nodeEnvSchema,
  LOG_LEVEL: logLevelSchema,
  APP_NAME: z.string().min(1).default('fixloop'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  MIGRATION_DATABASE_URL: z.string().min(1).optional(),
  VALKEY_URL: z.string().min(1),
  JWT_ISSUER: z.string().min(1).default('fixloop-api'),
  JWT_AUDIENCE: z.string().min(1).default('fixloop-web'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  JWT_KEY_ID: z.string().min(1).default('dev-key-1'),
  JWT_SIGNING_SECRET: z.string().min(32),
  REFRESH_TOKEN_HMAC_SECRET: z.string().min(32),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  STORAGE_ROOT_DIR: z.string().min(1).default('./var/uploads'),
  MAX_IMAGE_UPLOAD_BYTES: z.coerce.number().int().positive().default(5_242_880),
  MAX_DOC_UPLOAD_BYTES: z.coerce.number().int().positive().default(10_485_760),
  EMAIL_ADAPTER: z.enum(['smtp', 'console']).default('smtp'),
  SMTP_HOST: z.string().min(1).default('127.0.0.1'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_FROM: z.email().default('noreply@fixloop.local'),
  SMS_ADAPTER: z.enum(['dev_logger']).default('dev_logger'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(5).max(5000).optional(),
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function loadApiEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  const parsed = apiEnvSchema.safeParse(source);
  if (!parsed.success) {
    const formattedIssues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API environment configuration: ${formattedIssues}`);
  }
  return parsed.data;
}
