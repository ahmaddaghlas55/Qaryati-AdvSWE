import { Router, type RequestHandler } from 'express';

import { REVIEWER_ROLES } from '../../shared/auth/auth-actor';
import { requireRole } from '../auth/auth.middleware';
import { SubmissionsController } from './submissions.controller';

export function createSubmissionsRouter(
  controller: SubmissionsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post('/villages', authenticate, controller.proposeVillage);
  router.post('/villages/:slug/names', authenticate, controller.proposeVillageName);
  router.post('/villages/:slug/population', authenticate, controller.proposePopulation);
  router.post('/villages/:slug/events', authenticate, controller.proposeHistoricalEvent);
  router.patch(
    '/submissions/villages/:id',
    authenticate,
    controller.updateOwnPending('village'),
  );
  router.patch(
    '/submissions/village-names/:id',
    authenticate,
    controller.updateOwnPending('villageName'),
  );
  router.patch(
    '/submissions/population-records/:id',
    authenticate,
    controller.updateOwnPending('population'),
  );
  router.patch(
    '/submissions/historical-events/:id',
    authenticate,
    controller.updateOwnPending('historicalEvent'),
  );
  router.delete(
    '/submissions/villages/:id',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.remove('village'),
  );
  router.post(
    '/submissions/villages/:id/restore',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.restore('village'),
  );
  router.delete(
    '/submissions/village-names/:id',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.remove('villageName'),
  );
  router.post(
    '/submissions/village-names/:id/restore',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.restore('villageName'),
  );
  router.delete(
    '/submissions/population-records/:id',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.remove('population'),
  );
  router.post(
    '/submissions/population-records/:id/restore',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.restore('population'),
  );
  router.delete(
    '/submissions/historical-events/:id',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.remove('historicalEvent'),
  );
  router.post(
    '/submissions/historical-events/:id/restore',
    authenticate,
    requireRole(...REVIEWER_ROLES),
    controller.restore('historicalEvent'),
  );

  return router;
}
