import { Router } from 'express';

import { EconomyController } from './economy.controller';

export function createEconomyRouter(controller: EconomyController): Router {
  const router = Router();

  router.get('/:slug/economic-activities', controller.listEconomicActivities);
  router.get('/:slug/facilities', controller.listFacilities);

  return router;
}
