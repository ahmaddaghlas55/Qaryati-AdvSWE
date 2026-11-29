import express, { type RequestHandler } from 'express';
import request from 'supertest';

import { errorHandler } from '../../shared/http/error-handler';
import { requestIdMiddleware } from '../../shared/http/request-id.middleware';
import type { AuthActor } from '../../shared/auth/auth-actor';
import { createApp } from '../../app';
import type { SubmissionRecord } from './submissions.repository';
import { SubmissionsController } from './submissions.controller';
import { createSubmissionsRouter } from './submissions.routes';
import type { SubmissionsService } from './submissions.service';

describe('submissions router', () => {
  it('rejects unauthenticated village proposals on the mounted app', async () => {
    const response = await request(createApp())
      .post('/api/v1/villages')
      .send({ slug: 'beita', governorateId: '1' });
    const nameResponse = await request(createApp())
      .post('/api/v1/villages/beita/names')
      .send({ value: 'Old Beita', language: 'en', type: 'historical' });
    const populationResponse = await request(createApp())
      .post('/api/v1/villages/beita/population')
      .send({ value: 100, referenceDate: '1990-01-01', sourceId: '20' });
    const eventResponse = await request(createApp())
      .post('/api/v1/villages/beita/events')
      .send({ title: 'Historical event', eventDate: '1948-01-01', sourceId: '20' });
    const deleteResponse = await request(createApp())
      .delete('/api/v1/submissions/villages/39');
    const restoreResponse = await request(createApp())
      .post('/api/v1/submissions/villages/39/restore');
    const editResponse = await request(createApp())
      .patch('/api/v1/submissions/population-records/39')
      .send({ value: 100, referenceDate: '1990-01-01', sourceId: '20' });

    expect(response.status).toBe(401);
    expect(nameResponse.status).toBe(401);
    expect(populationResponse.status).toBe(401);
    expect(eventResponse.status).toBe(401);
    expect(deleteResponse.status).toBe(401);
    expect(restoreResponse.status).toBe(401);
    expect(editResponse.status).toBe(401);
  });

  it('creates a village proposal behind authentication', async () => {
    const actor: AuthActor = { userId: '12', role: 'contributor' };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'village',
      status: 'proposed',
      createdBy: actor.userId,
      sourceId: null,
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { slug: 'beita', governorateId: '1' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .post('/villages')
      .set('X-Request-Id', 'req-village-proposal')
      .send({ slug: 'beita', governorateId: '1' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(submission);
    expect(service.proposeVillage).toHaveBeenCalledWith(
      { slug: 'beita', governorateId: '1' },
      actor,
      'req-village-proposal',
    );
  });

  it('creates a historical name proposal for the requested village behind authentication', async () => {
    const actor: AuthActor = { userId: '12', role: 'contributor' };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'villageName',
      status: 'proposed',
      createdBy: actor.userId,
      sourceId: null,
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { villageId: '1', value: 'Old Beita', language: 'en', type: 'historical' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .post('/villages/beita/names')
      .set('X-Request-Id', 'req-village-name')
      .send({ value: 'Old Beita', language: 'en', type: 'historical' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(submission);
    expect(service.proposeVillageNameForSlug).toHaveBeenCalledWith(
      'beita',
      { value: 'Old Beita', language: 'en', type: 'historical' },
      actor,
      'req-village-name',
    );
  });

  it('creates a population proposal for the requested village behind authentication', async () => {
    const actor: AuthActor = { userId: '12', role: 'contributor' };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'population',
      status: 'proposed',
      createdBy: actor.userId,
      sourceId: '20',
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { villageId: '1', value: 100, referenceDate: '1990-01-01' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .post('/villages/beita/population')
      .set('X-Request-Id', 'req-village-population')
      .send({ value: 100, referenceDate: '1990-01-01', sourceId: '20' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(submission);
    expect(service.proposePopulationForSlug).toHaveBeenCalledWith(
      'beita',
      { value: 100, referenceDate: '1990-01-01', sourceId: '20' },
      actor,
      'req-village-population',
    );
  });

  it('creates a historical event proposal for the requested village behind authentication', async () => {
    const actor: AuthActor = { userId: '12', role: 'contributor' };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'historicalEvent',
      status: 'proposed',
      createdBy: actor.userId,
      sourceId: '20',
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { villageId: '1', title: 'Historical event', eventDate: '1948-01-01' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .post('/villages/beita/events')
      .set('X-Request-Id', 'req-village-event')
      .send({ title: 'Historical event', eventDate: '1948-01-01', sourceId: '20' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(submission);
    expect(service.proposeHistoricalEventForSlug).toHaveBeenCalledWith(
      'beita',
      { title: 'Historical event', eventDate: '1948-01-01', sourceId: '20' },
      actor,
      'req-village-event',
    );
  });

  it('updates a pending proposal through the authenticated route', async () => {
    const actor: AuthActor = { userId: '12', role: 'contributor' };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'population',
      status: 'proposed',
      createdBy: actor.userId,
      sourceId: '20',
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { villageId: '1', value: 100, referenceDate: '1990-01-01' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .patch('/submissions/population-records/39')
      .set('X-Request-Id', 'req-update')
      .send({ value: 100, referenceDate: '1990-01-01', sourceId: '20' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(submission);
    expect(service.updateOwnPending).toHaveBeenCalledWith(
      'population',
      '39',
      { value: 100, referenceDate: '1990-01-01', sourceId: '20' },
      actor,
      'req-update',
    );
  });

  it('limits soft delete and restore routes to verifiers and admins', async () => {
    const verifier: AuthActor = { userId: '13', role: 'verifier' };
    const admin: AuthActor = { userId: '14', role: 'admin' };
    const actors: Record<string, AuthActor> = {
      contributor: { userId: '12', role: 'contributor' },
      verifier,
      admin,
    };
    const submission: SubmissionRecord = {
      id: '39',
      kind: 'village',
      status: 'proposed',
      createdBy: '12',
      sourceId: null,
      supersedesId: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      deletedAt: null,
      isConflict: false,
      data: { slug: 'beita', governorateId: '1' },
    };
    const service: Pick<
      SubmissionsService,
      | 'proposeVillage'
      | 'proposeVillageNameForSlug'
      | 'proposePopulationForSlug'
      | 'proposeHistoricalEventForSlug'
      | 'updateOwnPending'
      | 'remove'
      | 'restore'
    > = {
      proposeVillage: jasmine.createSpy('proposeVillage').and.resolveTo(submission),
      proposeVillageNameForSlug: jasmine.createSpy('proposeVillageNameForSlug')
        .and.resolveTo(submission),
      proposePopulationForSlug: jasmine.createSpy('proposePopulationForSlug')
        .and.resolveTo(submission),
      proposeHistoricalEventForSlug: jasmine.createSpy('proposeHistoricalEventForSlug')
        .and.resolveTo(submission),
      updateOwnPending: jasmine.createSpy('updateOwnPending').and.resolveTo(submission),
      remove: jasmine.createSpy('remove').and.resolveTo(submission),
      restore: jasmine.createSpy('restore').and.resolveTo(submission),
    };
    const authenticate: RequestHandler = (req, res, next) => {
      const actor = actors[req.header('x-test-role') ?? ''];
      if (actor) res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSubmissionsRouter(new SubmissionsController(service), authenticate));
    app.use(errorHandler);

    const contributorResponse = await request(app)
      .delete('/submissions/villages/39')
      .set('x-test-role', 'contributor');
    const verifierResponse = await request(app)
      .delete('/submissions/villages/39')
      .set('x-test-role', 'verifier')
      .set('X-Request-Id', 'req-remove');
    const adminResponse = await request(app)
      .post('/submissions/villages/39/restore')
      .set('x-test-role', 'admin')
      .set('X-Request-Id', 'req-restore');

    expect(contributorResponse.status).toBe(403);
    expect(verifierResponse.status).toBe(204);
    expect(adminResponse.status).toBe(200);
    expect(service.remove).toHaveBeenCalledWith(
      'village',
      '39',
      verifier,
      'req-remove',
    );
    expect(service.restore).toHaveBeenCalledWith(
      'village',
      '39',
      admin,
      'req-restore',
    );
  });
});
