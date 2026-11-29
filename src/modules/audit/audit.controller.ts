import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { auditListQuerySchema } from './audit.schemas';
import { AuditService } from './audit.service';

export class AuditController {
  constructor(private readonly service: AuditService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = auditListQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new ValidationError(
        'Request validation failed',
        query.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'request',
          issue: issue.message,
        })),
      );
    }

    res.status(200).json(await this.service.list(query.data));
  };
}
