import { Router, type RequestHandler } from 'express';

import { REVIEWER_ROLES } from '../../shared/auth/auth-actor';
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
    requireRole(...REVIEWER_ROLES),
    controller.review,
  );

  return router;
}
