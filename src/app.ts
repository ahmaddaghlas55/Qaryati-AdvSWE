import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';

import { container as defaultContainer, type Container } from './container';
import { getRequestId } from './shared/logging/request-context';
import { logger, serializeHttpRequest } from './shared/logging/logger';
import { errorHandler } from './shared/http/error-handler';
import { notFoundHandler } from './shared/http/not-found-handler';
import { requestIdMiddleware } from './shared/http/request-id.middleware';
import { createGovernorateRouter } from './modules/governorates/governorates.routes';
import { createEconomyRouter } from './modules/economy/economy.routes';
import { createHeritageRouter } from './modules/heritage/heritage.routes';
import { createHistoryRouter } from './modules/history/history.routes';
import { createPopulationRouter } from './modules/population/population.routes';
import { createVillageRouter } from './modules/villages/villages.routes';
import { createSourcesRouter } from './modules/sources/sources.routes';

export function createApp(container: Container = defaultContainer) {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: container.config.corsOrigins }));
  app.use(requestIdMiddleware);
  app.use(pinoHttp({
    logger,
    serializers: { req: serializeHttpRequest },
    customProps: () => ({ requestId: getRequestId() }),
  }));
  app.use(container.generalRateLimiter);
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => res.status(200).json({ status: 'Alive' }));
  app.get('/ready', async (_req, res, next) => {
    try {
      await container.prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: 'ready' });
    } catch (error) {
      next(error);
    }
  });

  app.use('/api/v1/auth', container.authRouter);
  app.use('/api/v1/users', container.userRoleRouter);
  app.use('/api/v1', container.submissionsRouter);
  app.use('/api/v1/governorates', createGovernorateRouter(container.governorateController));
  app.use('/api/v1/villages', createVillageRouter(container.villageController, container.villageNamesController));
  app.use('/api/v1/villages', createPopulationRouter(container.populationController));
  app.use('/api/v1/villages', createHistoryRouter(container.historyController));
  app.use('/api/v1/villages', createHeritageRouter(container.heritageController));
  app.use('/api/v1/villages', createEconomyRouter(container.economyController));
  app.use('/api/v1/villages', container.geocodingRouter);
  app.use('/api/v1/sources', createSourcesRouter(container.sourcesController));
  app.use('/api/v1/sources', container.sourceCreationRouter);
  app.use('/api/v1', container.verificationRouter);
  app.use('/api/v1/audit-log', container.auditRouter);

  // Error handling middleware should be the last middleware added
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
