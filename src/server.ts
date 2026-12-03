import { createServer } from 'node:http';

import { createApp } from './app';
import { container } from './container';
import { disconnectPrisma } from './shared/db/prisma';
import { logger } from './shared/logging/logger';

const server = createServer(createApp());

async function start(): Promise<void> {
  await container.authService.bootstrapInitialAdmin(
    container.config.ADMIN_BOOTSTRAP_EMAIL,
    container.config.ADMIN_BOOTSTRAP_PASSWORD,
  );
  server.listen(container.config.PORT, () => {
    logger.info({ port: container.config.PORT }, 'Qaryati API listening');
  });
}

void start().catch(async (error: unknown) => {
  logger.error({ errorType: error instanceof Error ? error.constructor.name : 'Unknown' }, 'Qaryati API startup failed');
  process.exitCode = 1;
  await disconnectPrisma();
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down');
  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, 'HTTP server close failed');
      process.exitCode = 1;
    }
    await disconnectPrisma();
  });
}

process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
