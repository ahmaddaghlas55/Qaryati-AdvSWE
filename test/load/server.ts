import bcrypt from 'bcrypt';

import { configureTestEnvironment } from '../integration/database';
import { seedPublicApiFixtures } from '../integration/fixtures';

async function start(): Promise<void> {
  configureTestEnvironment();
  process.env.RATE_LIMIT_MAX = '100000';
  const { disconnectPrisma, prisma } = await import('../../src/shared/db/prisma');
  try {
    await seedPublicApiFixtures();
    const passwordHash = await bcrypt.hash('benchmark-only-password', 12);
    await prisma.appUser.upsert({
      where: { email: 'benchmark@example.test' },
      update: { passwordHash, role: 'contributor', isActive: true },
      create: {
        email: 'benchmark@example.test',
        passwordHash,
        role: 'contributor',
        isActive: true,
      },
    });
  } finally {
    await disconnectPrisma();
  }
  require('../../dist/server.js');
}

void start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
