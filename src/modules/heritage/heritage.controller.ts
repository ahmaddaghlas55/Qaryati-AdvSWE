import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { heritageListQuerySchema, heritageParamsSchema } from './heritage.schemas';
import { HeritageService } from './heritage.service';

export class HeritageController {
  constructor(private readonly service: HeritageService) {}

  listLandmarks = async (req: Request, res: Response): Promise<void> => {
    const { slug, query } = this.parseRequest(req);
    res.status(200).json(await this.service.listLandmarks(slug, query));
  };

  listCulturalItems = async (req: Request, res: Response): Promise<void> => {
    const { slug, query } = this.parseRequest(req);
    res.status(200).json(await this.service.listCulturalItems(slug, query));
  };

  private parseRequest(req: Request) {
    const params = heritageParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }

    const query = heritageListQuerySchema.safeParse(req.query);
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
