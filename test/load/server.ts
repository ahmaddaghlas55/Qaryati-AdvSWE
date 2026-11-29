import { configureTestEnvironment } from '../integration/database';
import { seedPublicApiFixtures } from '../integration/fixtures';

async function start(): Promise<void> {
  configureTestEnvironment();
  const { disconnectPrisma } = await import('../../src/shared/db/prisma');
  try {
    await seedPublicApiFixtures();
  } finally {
    await disconnectPrisma();
  }
  require('../../dist/server.js');
}

void start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
