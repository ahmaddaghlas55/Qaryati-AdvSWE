import { randomUUID } from 'node:crypto';

import { envSchema } from './env';

describe('production environment validation', () => {
  const password = randomUUID();
  const env = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://qaryati:' + password + '@127.0.0.1:5434/qaryati',
    JWT_SECRET: randomUUID() + randomUUID(),
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '7d',
    CORS_ORIGINS: 'https://qaryati.example.test, http://localhost:3000',
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: '100',
    AUTH_RATE_LIMIT_MAX: '10',
    LOG_LEVEL: 'info',
    GEOCODING_PROVIDER: 'nominatim',
    GEOCODING_BASE_URL: 'http://127.0.0.1:1',
    GEOCODING_USER_AGENT: 'qaryati-test',
    GEOCODING_TIMEOUT_MS: '4000',
    CACHE_TTL_SECONDS: '300',
    ADMIN_BOOTSTRAP_EMAIL: 'admin@example.test',
    ADMIN_BOOTSTRAP_PASSWORD: randomUUID(),
    DB_PASSWORD: password,
  };

  it('accepts configured production credentials and explicit origins', () => {
    expect(envSchema.safeParse(env).success).toBeTrue();
  });

  for (const [name, value] of Object.entries({
    DATABASE_URL: 'https://example.test',
    JWT_SECRET: 'change_me_to_a_long_random_string_at_least_32_chars',
    JWT_ACCESS_TTL: '900',
    JWT_REFRESH_TTL: '0d',
    CORS_ORIGINS: 'https://example.test/path,*',
    RATE_LIMIT_MAX: '0',
    ADMIN_BOOTSTRAP_PASSWORD: 'change_me',
    DB_PASSWORD: 'change_me',
  })) {
    it('rejects invalid production ' + name, () => {
      const result = envSchema.safeParse({ ...env, [name]: value });
      expect(result.error?.issues.map((issue) => issue.path[0])).toContain(name);
    });
  }

  it('rejects absent secrets and the URL-encoded example password', () => {
    const result = envSchema.safeParse({
      ...env,
      JWT_SECRET: undefined,
      DATABASE_URL: 'postgresql://qaryati:change%5Fme@db/qaryati',
    });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(
      jasmine.arrayContaining(['JWT_SECRET']),
    );
    expect(envSchema.safeParse({ ...env, DATABASE_URL: 'postgresql://qaryati:change%5Fme@db/qaryati' }).success)
      .toBeFalse();
  });
});
