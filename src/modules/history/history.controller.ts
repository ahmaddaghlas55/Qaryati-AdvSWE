import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { historyListQuerySchema, historyParamsSchema } from './history.schemas';
import { HistoryService } from './history.service';

export class HistoryController {
  constructor(private readonly service: HistoryService) {}

  listForVillage = async (req: Request, res: Response): Promise<void> => {
    const params = historyParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }

    const query = historyListQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(query.error));
    }

    const result = await this.service.listForVillage(params.data.slug, query.data);
    res.status(200).json(result);
  };

  private validationDetails(error: z.ZodError) {
    return error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      issue: issue.message,
    }));
  }
}
