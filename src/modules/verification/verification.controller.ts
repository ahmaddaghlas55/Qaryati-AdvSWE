import type { Request, Response } from 'express';
import { z } from 'zod';

import { ValidationError } from '../../shared/errors/app-error';
import { getRequestId } from '../../shared/logging/request-context';
import { getActor } from '../auth/auth.middleware';
import { reviewBodySchema, reviewParamsSchema } from './verification.schemas';
import { VerificationService } from './verification.service';

export class VerificationController {
  constructor(private readonly service: VerificationService) {}

  review = async (req: Request, res: Response): Promise<void> => {
    const params = reviewParamsSchema.safeParse(req.params);
    if (!params.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(params.error));
    }

    const body = reviewBodySchema.safeParse(req.body);
    if (!body.success) {
      throw new ValidationError('Request validation failed', this.validationDetails(body.error));
    }

    const result = await this.service.review(
      params.data.resource,
      params.data.id,
      body.data.decision,
      body.data.note,
      getActor(res),
      getRequestId(),
    );
    res.status(200).json({ data: result });
  };

  private validationDetails(error: z.ZodError) {
    return error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      issue: issue.message,
    }));
  }
}
