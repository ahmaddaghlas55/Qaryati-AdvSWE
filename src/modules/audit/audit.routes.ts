import { Router, type RequestHandler } from 'express';

import { REVIEWER_ROLES } from '../../shared/auth/auth-actor';
import { requireRole } from '../auth/auth.middleware';
import { AuditController } from './audit.controller';

export function createAuditRouter(
  controller: AuditController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get('/', authenticate, requireRole(...REVIEWER_ROLES), controller.list);

  return router;
}
