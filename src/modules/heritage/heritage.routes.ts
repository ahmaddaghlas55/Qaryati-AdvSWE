import { Router } from 'express';

import { HeritageController } from './heritage.controller';

export function createHeritageRouter(controller: HeritageController): Router {
  const router = Router();

  router.get('/:slug/landmarks', controller.listLandmarks);
  router.get('/:slug/cultural-items', controller.listCulturalItems);

  return router;
}
