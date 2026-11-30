import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { geocodingBodySchema, geocodingParamsSchema } from './geocoding.schemas';
import type { GeocodingService } from './geocoding.service';

export class GeocodingController {
  constructor(private readonly service: GeocodingService) {}

  suggest = async (req: Request, res: Response): Promise<void> => {
    const params = geocodingParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }
    const body = geocodingBodySchema.safeParse(req.body ?? {});
    if (!body.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(body.error));
    }
    const results = await this.service.suggest(
      params.data.slug,
      body.data.countryCode,
      body.data.limit,
    );
    res.status(200).json({ data: results });
  };

  private validationDetails(error: z.ZodError) {
    return error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      issue: issue.message,
    }));
  }
}
