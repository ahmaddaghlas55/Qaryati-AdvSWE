import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';

import { AppError } from '../../shared/errors/app-error';
import type {
  FindHistoryPageArgs,
  HistoryEventSummary,
  HistoryRepository,
} from './history.repository';
import { HistoryController } from './history.controller';
import { createHistoryRouter } from './history.routes';
import { HistoryService } from './history.service';

const event: HistoryEventSummary = {
  id: '31',
  title: 'Village founded',
  description: null,
  eventDate: '1850-01-01',
  datePrecision: 'year',
  status: 'verified',
  sourceId: '4',
};

function createHarness(villageId: string | null = '7') {
  let receivedArgs: FindHistoryPageArgs | undefined;
  const repository: HistoryRepository = {
    findVerifiedVillageIdBySlug: async (slug) => slug === 'beita' ? villageId : null,
    findTimelinePage: async (args) => {
      receivedArgs = args;
      return { items: [event], totalItems: 25 };
    },
  };
  const app = express();
  app.use('/api/v1/villages', createHistoryRouter(
    new HistoryController(new HistoryService(repository)),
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

describe('history route', () => {
  it('lists a chronological event page with pagination metadata', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/events?page=2&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [event],
      meta: { page: 2, pageSize: 10, totalItems: 25, totalPages: 3 },
    });
    expect(harness.receivedArgs).toEqual({ villageId: '7', skip: 10, take: 10 });
  });

  it('returns an empty timeline page when the repository has no events', async () => {
    const repository: HistoryRepository = {
      findVerifiedVillageIdBySlug: async () => '7',
      findTimelinePage: async () => ({ items: [], totalItems: 0 }),
    };
    const app = express();
    app.use('/api/v1/villages', createHistoryRouter(
      new HistoryController(new HistoryService(repository)),
    ));

    const response = await request(app).get('/api/v1/villages/beita/events');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [],
      meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
  });

  it('returns 404 for a village that is not publicly visible', async () => {
    const response = await request(createHarness(null).app)
      .get('/api/v1/villages/beita/events');

    expect(response.status).toBe(404);
  });

  it('rejects invalid pagination values', async () => {
    const response = await request(createHarness().app)
      .get('/api/v1/villages/beita/events?pageSize=101');

    expect(response.status).toBe(400);
  });
});
