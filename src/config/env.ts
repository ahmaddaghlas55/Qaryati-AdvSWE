import { z } from 'zod';

import { parseTokenTtlMs } from './token-ttl';

const tokenTtl = z.string().refine((value) => {
  try {
    parseTokenTtlMs(value);
    return true;
  } catch {
    return false;
  }
});

function isHttpOrigin(origin: string): boolean {
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  return ['http:', 'https:'].includes(url.protocol) && url.origin === origin;
}

function isPostgresUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return ['postgres:', 'postgresql:'].includes(url.protocol) && Boolean(url.hostname);
}

function isPlaceholder(value: string): boolean {
  return /^(?:change[_ -]?me|replace[_ -]?me|placeholder)(?:$|[_ -])/i.test(value.trim())
    || /^(.)\1+$/.test(value.trim());
}


export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().refine(isPostgresUrl),
  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: tokenTtl,
  JWT_REFRESH_TTL: tokenTtl,
  CORS_ORIGINS: z.string().refine((value) => value.split(',').every((origin) => isHttpOrigin(origin.trim()))),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive(),
  RATE_LIMIT_MAX: z.coerce.number().int().positive(),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
  GEOCODING_PROVIDER: z.string().min(1),
  GEOCODING_BASE_URL: z.string().url(),
  GEOCODING_USER_AGENT: z.string().min(1),
  GEOCODING_TIMEOUT_MS: z.coerce.number().int().positive(),
  CACHE_TTL_SECONDS: z.coerce.number().int().positive(),
  ADMIN_BOOTSTRAP_EMAIL: z.string().email(),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(1).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
  DB_PASSWORD: z.string().min(1),
}).superRefine((env, context) => {
  if (env.NODE_ENV !== 'production') return;
  for (const key of ['JWT_SECRET', 'ADMIN_BOOTSTRAP_PASSWORD', 'DB_PASSWORD'] as const) {
    if (!env[key].trim() || isPlaceholder(env[key])) {
      context.addIssue({ code: 'custom', path: [key], message: 'Replace the example credential' });
    }
  }
  // Decode URL credentials to catch escaped copies of the documented placeholder.
  if (!isPostgresUrl(env.DATABASE_URL)) return;
  const password = new URL(env.DATABASE_URL).password;
  try {
    const decoded = decodeURIComponent(password);
    if (!decoded.trim() || isPlaceholder(decoded)) {
      context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Supply a database credential' });
    }
  } catch {
    context.addIssue({ code: 'custom', path: ['DATABASE_URL'], message: 'Invalid database credential encoding' });
  }
});

export type Environment = z.infer<typeof envSchema>;
