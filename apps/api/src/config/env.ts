import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  REQUEST_BODY_LIMIT: z.string().default('1mb'),
  MONGODB_URI: z.string().default(''),
  MONGODB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(4000),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  JWT_ACCESS_SECRET: z.string().optional().default(''),
  JWT_REFRESH_SECRET: z.string().optional().default(''),
  JWT_ACCESS_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(3600),
  JWT_REFRESH_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(30 * 24 * 3600),
  ADMIN_EMAILS: z.string().optional().default(''),
  ANALYTICS_SERVICE_URL: z.string().default('http://127.0.0.1:8000'),
  ANALYTICS_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  GMP_MODULE_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  GMP_ACCESS_CODE: z.string().optional().default(''),
  ENABLE_DEV_FIXTURES: z.string().optional(),
  AI_PROVIDER: z.enum(['none', 'openai', 'gemini']).default('none'),
  AI_MODEL: z.string().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(12000),
  MAX_PDF_UPLOAD_BYTES: z.coerce.number().int().positive().default(15 * 1024 * 1024),
  UPLOAD_DIR: z.string().default('./.ipovista_uploads'),
  REDIS_URL: z.string().optional().default(''),
  UPSTOX_API_KEY: z.string().optional().default(''),
  UPSTOX_API_SECRET: z.string().optional().default(''),
  UPSTOX_ACCESS_TOKEN: z.string().optional().default(''),
  UPSTOX_BASE_URL: z.string().default('https://api.upstox.com/v2'),
});

const parsed = rawEnvSchema.parse(process.env);

if (parsed.NODE_ENV === 'production') {
  if (parsed.CORS_ORIGIN.split(',').map((s) => s.trim()).includes('*')) {
    throw new Error('Production startup aborted: CORS_ORIGIN must not contain wildcard "*".');
  }
}

// Development research fixtures are strictly disabled in production by default.
const devFixturesEnabled =
  parsed.NODE_ENV === 'production'
    ? false
    : parsed.ENABLE_DEV_FIXTURES === undefined
      ? true
      : parsed.ENABLE_DEV_FIXTURES === 'true';

export const env = {
  ...parsed,
  DEV_FIXTURES_ENABLED: devFixturesEnabled,
};
