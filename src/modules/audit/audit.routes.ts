import { Router, type RequestHandler } from 'express';

import { requireRole } from '../auth/auth.middleware';
import { AuditController } from './audit.controller';

export function createAuditRouter(
  controller: AuditController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get('/', authenticate, requireRole('verifier', 'admin'), controller.list);

  return router;
}
