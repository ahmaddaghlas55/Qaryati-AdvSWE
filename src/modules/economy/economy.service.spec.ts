import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';

import { AppError } from '../../shared/errors/app-error';
import type {
  EconomicActivitySummary,
  EconomyRepository,
  FacilitySummary,
  FindEconomyPageArgs,
} from './economy.repository';
import { EconomyController } from './economy.controller';
import { createEconomyRouter } from './economy.routes';
import { EconomyService } from './economy.service';

const activity: EconomicActivitySummary = {
  id: '41',
  category: 'crop',
  nameAr: 'Olives',
  nameEn: 'Olives',
  description: null,
  sourceId: '4',
};

const facility: FacilitySummary = {
  id: '42',
  type: 'school',
  nameAr: 'School',
  nameEn: 'School',
  sourceId: null,
};

function createHarness(villageId: string | null = '7') {
  let receivedActivityArgs: FindEconomyPageArgs | undefined;
  let receivedFacilityArgs: FindEconomyPageArgs | undefined;
  const repository: EconomyRepository = {
    findVerifiedVillageIdBySlug: async (slug) => slug === 'beita' ? villageId : null,
    findEconomicActivitiesPage: async (args) => {
      receivedActivityArgs = args;
      return { items: [activity], totalItems: 1 };
    },
    findFacilitiesPage: async (args) => {
      receivedFacilityArgs = args;
      return { items: [facility], totalItems: 1 };
    },
  };
  const app = express();
  app.use('/api/v1/villages', createEconomyRouter(
    new EconomyController(new EconomyService(repository)),
  ));
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    res.status(error instanceof AppError ? error.statusCode : 500).json({
      error: error instanceof AppError ? error.code : 'INTERNAL_ERROR',
    });
  };
  app.use(errors);
  return {
    app,
    get receivedActivityArgs() { return receivedActivityArgs; },
    get receivedFacilityArgs() { return receivedFacilityArgs; },
  };
}

describe('economy routes', () => {
  it('lists economic activities with pagination metadata', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/economic-activities?page=2&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [activity],
      meta: { page: 2, pageSize: 10, totalItems: 1, totalPages: 1 },
    });
    expect(harness.receivedActivityArgs).toEqual({ villageId: '7', skip: 10, take: 10 });
  });

  it('lists facilities', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/facilities');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([facility]);
    expect(harness.receivedFacilityArgs).toEqual({ villageId: '7', skip: 0, take: 20 });
  });

  it('returns 404 for a village that is not publicly visible', async () => {
    const response = await request(createHarness(null).app)
      .get('/api/v1/villages/beita/economic-activities');

    expect(response.status).toBe(404);
  });

  it('rejects invalid pagination values', async () => {
    const response = await request(createHarness().app)
      .get('/api/v1/villages/beita/facilities?pageSize=101');

    expect(response.status).toBe(400);
  });
});
