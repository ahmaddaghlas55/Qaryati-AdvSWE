import type { Request, RequestHandler, Response } from 'express';

import { UnauthenticatedError, ValidationError } from '../../shared/errors/app-error';
import { getRequestId } from '../../shared/logging/request-context';
import { getActor } from '../auth/auth.middleware';
import type { SubmissionKind } from './submissions.repository';
import { submissionIdSchema } from './submissions.schemas';
import type { SubmissionsService } from './submissions.service';

export class SubmissionsController {
  constructor(
    private readonly service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    >,
  ) {}

  proposeVillage = async (req: Request, res: Response): Promise<void> => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.proposeVillage(req.body, actor, requestId);
    res.status(201).json({ data: submission });
  };

  proposeVillageName = async (req: Request, res: Response): Promise<void> => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.proposeVillageNameForSlug(
      req.params.slug,
      req.body,
      actor,
      requestId,
    );
    res.status(201).json({ data: submission });
  };

  proposePopulation = async (req: Request, res: Response): Promise<void> => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.proposePopulationForSlug(
      req.params.slug,
      req.body,
      actor,
      requestId,
    );
    res.status(201).json({ data: submission });
  };

  proposeHistoricalEvent = async (req: Request, res: Response): Promise<void> => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.proposeHistoricalEventForSlug(
      req.params.slug,
      req.body,
      actor,
      requestId,
    );
    res.status(201).json({ data: submission });
  };

  updateOwnPending = (kind: SubmissionKind): RequestHandler => async (req, res) => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.updateOwnPending(
      kind,
      this.parseId(req.params.id),
      req.body,
      actor,
      requestId,
    );
    res.status(200).json({ data: submission });
  };

  remove = (kind: SubmissionKind): RequestHandler => async (req, res) => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    await this.service.remove(kind, this.parseId(req.params.id), actor, requestId);
    res.status(204).end();
  };

  restore = (kind: SubmissionKind): RequestHandler => async (req, res) => {
    const actor = getActor(res);
    if (!actor) throw new UnauthenticatedError();

    const requestId = getRequestId();
    if (!requestId) throw new Error('Request context is missing');

    const submission = await this.service.restore(
      kind,
      this.parseId(req.params.id),
      actor,
      requestId,
    );
    res.status(200).json({ data: submission });
  };

  private parseId(value: unknown): string {
    const id = submissionIdSchema.safeParse(value);
    if (!id.success) {
      throw new ValidationError('Request validation failed', id.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'id',
        issue: issue.message,
      })));
    }
    return id.data;
  }
}
