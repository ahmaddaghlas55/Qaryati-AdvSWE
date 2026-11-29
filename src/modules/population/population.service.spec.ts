import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';

import { AppError } from '../../shared/errors/app-error';
import type {
  FindPopulationPageArgs,
  PopulationRecordSummary,
  PopulationRepository,
} from './population.repository';
import { PopulationController } from './population.controller';
import { createPopulationRouter } from './population.routes';
import { PopulationService } from './population.service';

const record: PopulationRecordSummary = {
  id: '12',
  value: 3250,
  referenceDate: '2020-01-01',
  datePrecision: 'year',
  isConflict: false,
  sourceId: '4',
};

function createHarness(villageId: string | null = '7') {
  let receivedArgs: FindPopulationPageArgs | undefined;
  const repository: PopulationRepository = {
    findVerifiedVillageIdBySlug: async (slug) => slug === 'beita' ? villageId : null,
    findPage: async (args) => {
      receivedArgs = args;
      return { items: [record], totalItems: 25 };
    },
  };
  const app = express();
  app.use('/api/v1/villages', createPopulationRouter(
    new PopulationController(new PopulationService(repository)),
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

describe('population route', () => {
  it('lists a village population page with pagination metadata', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/population?page=2&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [record],
      meta: { page: 2, pageSize: 10, totalItems: 25, totalPages: 3 },
    });
    expect(harness.receivedArgs).toEqual({ villageId: '7', skip: 10, take: 10 });
  });

  it('returns an empty page when the repository has no records', async () => {
    const repository: PopulationRepository = {
      findVerifiedVillageIdBySlug: async () => '7',
      findPage: async () => ({ items: [], totalItems: 0 }),
    };
    const app = express();
    app.use('/api/v1/villages', createPopulationRouter(
      new PopulationController(new PopulationService(repository)),
    ));

    const response = await request(app).get('/api/v1/villages/beita/population');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [],
      meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });
  });

  it('returns 404 for a village that is not publicly visible', async () => {
    const response = await request(createHarness(null).app)
      .get('/api/v1/villages/beita/population');

    expect(response.status).toBe(404);
  });

  it('rejects invalid pagination values', async () => {
    const response = await request(createHarness().app)
      .get('/api/v1/villages/beita/population?pageSize=101');

    expect(response.status).toBe(400);
  });
});
