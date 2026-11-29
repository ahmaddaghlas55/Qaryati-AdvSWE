import express, { type RequestHandler } from 'express';
import request from 'supertest';

import { createApp } from '../../app';
import type { AuthActor } from '../../shared/auth/auth-actor';
import { errorHandler } from '../../shared/http/error-handler';
import { requestIdMiddleware } from '../../shared/http/request-id.middleware';
import { SourceCreationController } from './source-creation.controller';
import type { CreatedSource } from './sources.repository';
import { createSourceCreationRouter } from './sources.routes';
import type { SourceCreationService } from './sources.creation.service';

describe('source creation route', () => {
  it('rejects unauthenticated source creation on the mounted app', async () => {
    const response = await request(createApp())
      .post('/api/v1/sources')
      .send({ title: 'Census', type: 'census' });

    expect(response.status).toBe(401);
  });

  it('creates validated source metadata behind authentication', async () => {
    const actor: AuthActor = { userId: '4', role: 'contributor' };
    const source: CreatedSource = {
      id: '90',
      title: 'Census of Palestine',
      author: null,
      publisher: null,
      url: null,
      publicationYear: 2020,
      type: 'census',
      createdBy: actor.userId,
      createdAt: '2026-11-29T12:00:00.000Z',
    };
    const service: Pick<SourceCreationService, 'create'> = {
      create: jasmine.createSpy('create').and.resolveTo(source),
    };
    const authenticate: RequestHandler = (_req, res, next) => {
      res.locals.authActor = actor;
      next();
    };
    const app = express();
    app.use(express.json());
    app.use(requestIdMiddleware);
    app.use(createSourceCreationRouter(new SourceCreationController(service), authenticate));
    app.use(errorHandler);

    const response = await request(app)
      .post('/')
      .set('X-Request-Id', 'req-source-create')
      .send({ title: 'Census of Palestine', publicationYear: 2020, type: 'census' });

    expect(response.status).toBe(201);
    expect(response.body.data).toEqual(source);
    expect(response.body.data.status).toBeUndefined();
    expect(service.create).toHaveBeenCalledWith(
      { title: 'Census of Palestine', publicationYear: 2020, type: 'census' },
      actor,
      'req-source-create',
    );
  });
});
