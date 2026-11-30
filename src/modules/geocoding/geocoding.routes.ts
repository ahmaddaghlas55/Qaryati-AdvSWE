import { Router, type RequestHandler } from 'express';

import type { GeocodingController } from './geocoding.controller';

export function createGeocodingRouter(
  controller: GeocodingController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.post('/:slug/geocode', authenticate, controller.suggest);
  return router;
}
