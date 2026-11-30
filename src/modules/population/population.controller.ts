import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import {
  populationListQuerySchema,
  populationParamsSchema,
  populationReportQuerySchema,
} from './population.schemas';
import { PopulationService } from './population.service';

export class PopulationController {
  constructor(private readonly service: PopulationService) {}

  listForVillage = async (req: Request, res: Response): Promise<void> => {
    const params = populationParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }

    const query = populationListQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(query.error));
    }

    const result = await this.service.listForVillage(params.data.slug, query.data);
    res.status(200).json(result);
  };

  reportForVillage = async (req: Request, res: Response): Promise<void> => {
    const params = populationParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }
    const query = populationReportQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(query.error));
    }
    const report = await this.service.reportForVillage(params.data.slug, query.data);
    res.status(200).json(report);
  };

  private validationDetails(error: z.ZodError) {
    return error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      issue: issue.message,
    }));
  }
}
