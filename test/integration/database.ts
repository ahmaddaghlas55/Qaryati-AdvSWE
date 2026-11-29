import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

export function configureTestEnvironment(): void {
  const connectionString = process.env.TEST_DATABASE_URL ?? '';
  const url = URL.canParse(connectionString)
    ? new URL(connectionString)
    : undefined;
  if (
    !url ||
    url.protocol !== 'postgresql:' ||
    url.hostname !== '127.0.0.1' ||
    url.port !== '55434' ||
    url.username !== 'qaryati_test' ||
    !url.password ||
    url.pathname !== '/qaryati_test' ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Set TEST_DATABASE_URL to the dedicated qaryati_test PostgreSQL service on 127.0.0.1:55434.',
    );
  }

  Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '53000',
    DATABASE_URL: connectionString,
    JWT_SECRET: 'integration-test-placeholder-signing-key',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '7d',
    CORS_ORIGINS: 'http://127.0.0.1:53000',
    LOG_LEVEL: 'silent',
    GEOCODING_PROVIDER: 'nominatim',
    GEOCODING_BASE_URL: 'http://127.0.0.1:1',
    GEOCODING_USER_AGENT: 'qaryati-test',
    GEOCODING_TIMEOUT_MS: '4000',
    CACHE_TTL_SECONDS: '300',
    ADMIN_BOOTSTRAP_EMAIL: 'admin@example.test',
    ADMIN_BOOTSTRAP_PASSWORD: 'integration-test-placeholder',
    DB_PASSWORD: 'qaryati_test_only',
    RATE_LIMIT_WINDOW_MS: '60000',
    RATE_LIMIT_MAX: '100',
    AUTH_RATE_LIMIT_MAX: '10',
  });
}

export async function assertTestDatabase(): Promise<void> {
  const { prisma } = await import('../../src/shared/db/prisma');
  const [target] = await prisma.$queryRaw<
    { database: string; role: string; schema: string }[]
  >`
    SELECT current_database()::text AS database, current_user::text AS role, current_schema()::text AS schema
  `;
  if (
    target?.database !== 'qaryati_test' ||
    target.role !== 'qaryati_test' ||
    target.schema !== 'public'
  ) {
    throw new Error(
      'Connected PostgreSQL database, role or schema does not match the integration service.',
    );
  }
}

async function runMigrationCommand(command: string | undefined): Promise<void> {
  if (command !== 'deploy' && command !== 'status') {
    throw new Error('Expected a Prisma migration command: deploy or status.');
  }

  configureTestEnvironment();
  const { disconnectPrisma } = await import('../../src/shared/db/prisma');
  try {
    await assertTestDatabase();
  } finally {
    await disconnectPrisma();
  }

  const prismaCli = join(
    dirname(require.resolve('prisma/package.json')),
    'build',
    'index.js',
  );
  const result = spawnSync(process.execPath, [prismaCli, 'migrate', command], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (require.main === module) {
  void runMigrationCommand(process.argv[2]).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
