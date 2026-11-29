import { Router } from 'express';

import { HistoryController } from './history.controller';

export function createHistoryRouter(controller: HistoryController): Router {
  const router = Router();

  router.get('/:slug/events', controller.listForVillage);

  return router;
}
