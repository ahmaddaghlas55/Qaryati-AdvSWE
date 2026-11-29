import { Router, type RequestHandler } from 'express';

import { requireRole } from '../auth/auth.middleware';
import { VerificationController } from './verification.controller';

export function createVerificationRouter(
  controller: VerificationController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/:resource/:id/review',
    authenticate,
    requireRole('verifier', 'admin'),
    controller.review,
  );

  return router;
}
