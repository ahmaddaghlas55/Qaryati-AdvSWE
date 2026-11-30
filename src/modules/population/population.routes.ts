import { Router } from 'express';

import { PopulationController } from './population.controller';

export function createPopulationRouter(controller: PopulationController): Router {
  const router = Router();

  router.get('/:slug/population/report', controller.reportForVillage);
  router.get('/:slug/population', controller.listForVillage);

  return router;
}
