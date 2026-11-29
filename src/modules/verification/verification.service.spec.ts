import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import request from 'supertest';

import { createApp } from '../../app';
import type { AuthActor } from '../../shared/auth/auth-actor';
import { AppError } from '../../shared/errors/app-error';
import { FixedClock } from '../../shared/time/clock';
import type {
  ApplyReviewArgs,
  ReviewRecord,
  ReviewRepository,
  ReviewResult,
} from './verification.repository';
import { VerificationController } from './verification.controller';
import { createVerificationRouter } from './verification.routes';
import { VerificationService } from './verification.service';

function createHarness(initialRecord: ReviewRecord = {
  id: '18',
  createdBy: '20',
  status: 'proposed',
  supersedesId: null,
}) {
  let record = { ...initialRecord };
  let receivedReview: ApplyReviewArgs | undefined;
  const repository: ReviewRepository = {
    findForReview: async (_resource, id) => id === record.id ? { ...record } : null,
    applyReview: async (args) => {
      receivedReview = args;
      record = { ...record, status: args.decision };
      const result: ReviewResult = {
        id: record.id,
        status: args.decision,
        reviewedBy: args.actorId,
        reviewedAt: args.reviewedAt,
        reviewNote: args.note,
      };
      return { status: 'updated', record: result };
    },
  };
  const actors: Record<string, AuthActor> = {
    verifier: { userId: '10', role: 'verifier' },
    admin: { userId: '11', role: 'admin' },
    contributor: { userId: '12', role: 'contributor' },
    owner: { userId: '20', role: 'verifier' },
  };
  const authenticate: RequestHandler = (req, res, next) => {
    const actor = actors[req.header('x-test-actor') ?? ''];
    if (actor) res.locals.authActor = actor;
    next();
  };
  const app = express();
  app.use(express.json());
  app.use('/api/v1', createVerificationRouter(
    new VerificationController(new VerificationService(
      repository,
      new FixedClock(new Date('2026-11-29T12:00:00.000Z')),
    )),
    authenticate,
  ));
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    res.status(error instanceof AppError ? error.statusCode : 500).json({
      error: error instanceof AppError ? error.code : 'INTERNAL_ERROR',
    });
  };
  app.use(errors);

  return {
    app,
    get receivedReview() { return receivedReview; },
  };
}

describe('verification route', () => {
  it('rejects unauthenticated reviews on the mounted app', async () => {
    const response = await request(createApp())
      .post('/api/v1/population-records/18/review')
      .send({ decision: 'verified' });

    expect(response.status).toBe(401);
  });

  it('lets a verifier approve a proposal', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'verifier')
      .send({ decision: 'verified' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id: '18',
      status: 'verified',
      reviewedBy: '10',
      reviewedAt: '2026-11-29T12:00:00.000Z',
      reviewNote: null,
    });
    expect(harness.receivedReview?.resource).toBe('population-records');
  });

  it('denies contributors and reviewers who try to review their own proposal', async () => {
    const contributorResponse = await request(createHarness().app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'contributor')
      .send({ decision: 'verified' });
    const selfReviewResponse = await request(createHarness().app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'owner')
      .send({ decision: 'verified' });

    expect(contributorResponse.status).toBe(403);
    expect(selfReviewResponse.status).toBe(403);
  });

  it('requires a reason to reject a proposal', async () => {
    const response = await request(createHarness().app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'admin')
      .send({ decision: 'rejected', note: '   ' });

    expect(response.status).toBe(400);
  });

  it('lets a verifier reject a proposal with a reason', async () => {
    const response = await request(createHarness().app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'verifier')
      .send({ decision: 'rejected', note: 'Source does not support this value' });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('rejected');
    expect(response.body.data.reviewNote).toBe('Source does not support this value');
  });

  it('rejects invalid resources and state transitions', async () => {
    const invalidResource = await request(createHarness().app)
      .post('/api/v1/not-a-resource/18/review')
      .set('x-test-actor', 'admin')
      .send({ decision: 'verified' });
    const invalidTransition = await request(createHarness({
      id: '18',
      createdBy: '20',
      status: 'rejected',
      supersedesId: null,
    }).app)
      .post('/api/v1/population-records/18/review')
      .set('x-test-actor', 'admin')
      .send({ decision: 'verified' });

    expect(invalidResource.status).toBe(400);
    expect(invalidTransition.status).toBe(409);
  });
});
