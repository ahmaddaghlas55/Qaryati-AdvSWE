import type { Request, Response } from 'express';

import { UnauthenticatedError } from '../../shared/errors/app-error';
import { getRequestId } from '../../shared/logging/request-context';
import { getActor } from '../auth/auth.middleware';
import type { SourceCreationService } from './sources.creation.service';

export class SourceCreationController {
  constructor(private readonly service: Pick<SourceCreationService, 'create'>) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const source = await this.service.create(req.body, actor, requestId);
    res.status(201).json({ data: source });
  };
}
