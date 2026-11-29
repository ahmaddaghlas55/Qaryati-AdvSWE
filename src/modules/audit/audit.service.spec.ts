import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import request from 'supertest';

import type { AuthActor } from '../../shared/auth/auth-actor';
import { AppError } from '../../shared/errors/app-error';
import type { AuditLogEntry, AuditRepository, FindAuditPageArgs } from './audit.repository';
import { AuditController } from './audit.controller';
import { createAuditRouter } from './audit.routes';
import { AuditService } from './audit.service';

const entry: AuditLogEntry = {
  id: '7',
  occurredAt: '2026-11-29T12:00:00.000Z',
  actorId: '4',
  requestId: 'request-1',
  entityType: 'population_record',
  entityId: '12',
  action: 'REVIEW',
  oldValue: { status: 'proposed' },
  newValue: { status: 'verified' },
};

function createHarness() {
  let receivedArgs: FindAuditPageArgs | undefined;
  const repository: AuditRepository = {
    findPage: async (args) => {
      receivedArgs = args;
      return { items: [entry], totalItems: 25 };
    },
  };
  const actors: Record<string, AuthActor> = {
    verifier: { userId: '4', role: 'verifier' },
    admin: { userId: '5', role: 'admin' },
    contributor: { userId: '6', role: 'contributor' },
  };
  const authenticate: RequestHandler = (req, res, next) => {
    const actor = actors[req.header('x-test-role') ?? ''];
    if (actor) res.locals.authActor = actor;
    next();
  };
  const app = express();
  app.use('/api/v1/audit-log', createAuditRouter(
    new AuditController(new AuditService(repository)),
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
    get receivedArgs() { return receivedArgs; },
  };
}

describe('audit log route', () => {
  it('lists filtered audit entries for a verifier', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/audit-log?entityType=population_record&entityId=12&actorId=4&page=2&pageSize=10&from=2026-11-01T00:00:00Z&to=2026-11-30T00:00:00Z')
      .set('x-test-role', 'verifier');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [entry],
      meta: { page: 2, pageSize: 10, totalItems: 25, totalPages: 3 },
    });
    expect(harness.receivedArgs).toEqual({
      entityType: 'population_record',
      entityId: '12',
      actorId: '4',
      from: new Date('2026-11-01T00:00:00.000Z'),
      to: new Date('2026-11-30T00:00:00.000Z'),
      skip: 10,
      take: 10,
    });
  });

  it('allows admins and denies contributors and anonymous callers', async () => {
    const app = createHarness().app;
    const adminResponse = await request(app)
      .get('/api/v1/audit-log')
      .set('x-test-role', 'admin');
    const contributorResponse = await request(app)
      .get('/api/v1/audit-log')
      .set('x-test-role', 'contributor');
    const anonymousResponse = await request(app).get('/api/v1/audit-log');

    expect(adminResponse.status).toBe(200);
    expect(contributorResponse.status).toBe(403);
    expect(anonymousResponse.status).toBe(401);
  });

  it('rejects invalid filters and date ranges', async () => {
    const app = createHarness().app;
    const invalidId = await request(app)
      .get('/api/v1/audit-log?actorId=0')
      .set('x-test-role', 'verifier');
    const invertedRange = await request(app)
      .get('/api/v1/audit-log?from=2026-11-30T00:00:00Z&to=2026-11-01T00:00:00Z')
      .set('x-test-role', 'verifier');

    expect(invalidId.status).toBe(400);
    expect(invertedRange.status).toBe(400);
  });
});
