
import { Router, type RequestHandler } from 'express';

import { SourceCreationController } from './source-creation.controller';
import { SourcesController } from './sources.controller';

export function createSourcesRouter(controller: SourcesController): Router {
  const router = Router();

  router.get('/', controller.list);
  router.get('/:id', controller.getById);

  return router;
}

export function createSourceCreationRouter(
  controller: SourceCreationController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post('/', authenticate, controller.create);

  return router;
}
