import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { economyListQuerySchema, economyParamsSchema } from './economy.schemas';
import { EconomyService } from './economy.service';

export class EconomyController {
  constructor(private readonly service: EconomyService) {}

  listEconomicActivities = async (req: Request, res: Response): Promise<void> => {
    const { slug, query } = this.parseRequest(req);
    res.status(200).json(await this.service.listEconomicActivities(slug, query));
  };

  listFacilities = async (req: Request, res: Response): Promise<void> => {
    const { slug, query } = this.parseRequest(req);
    res.status(200).json(await this.service.listFacilities(slug, query));
  };

  private parseRequest(req: Request) {
    const params = economyParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }

    const query = economyListQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(query.error));
    }

    return { slug: params.data.slug, query: query.data };
  }

  private validationDetails(error: z.ZodError) {
    return error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      issue: issue.message,
    }));
  }
}
