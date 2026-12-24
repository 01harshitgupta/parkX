import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(5).max(3600).default(60),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(60).default(7),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  CSRF_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(10).default(180),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(5).default(25),
  ENABLE_BACKGROUND_WORKERS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  EXPIRY_WORKER_INTERVAL_MS: z.coerce.number().int().min(5000).default(30_000),
  IOT_SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(5000).default(25_000),
  PENDING_BOOKING_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  EXPOSE_DEV_RESET_TOKEN: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

const isTest = process.env.NODE_ENV === 'test';

const rawEnv = {
  ...process.env,
  DATABASE_URL:
    process.env.DATABASE_URL ??
    (isTest ? 'postgresql://postgres:postgres@localhost:5432/parkx_test?schema=public' : undefined),
  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET ??
    (isTest ? 'test_access_secret_key_minimum_32_characters' : undefined),
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET ??
    (isTest ? 'test_refresh_secret_key_minimum_32_characters' : undefined),
};

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const corsOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
