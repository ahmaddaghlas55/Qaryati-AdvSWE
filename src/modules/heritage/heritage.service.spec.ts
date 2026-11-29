import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';

import { AppError } from '../../shared/errors/app-error';
import type {
  CulturalItemSummary,
  FindHeritagePageArgs,
  HeritageRepository,
  LandmarkSummary,
} from './heritage.repository';
import { HeritageController } from './heritage.controller';
import { createHeritageRouter } from './heritage.routes';
import { HeritageService } from './heritage.service';

const landmark: LandmarkSummary = {
  id: '31',
  nameAr: 'Spring',
  nameEn: 'Spring',
  type: 'spring',
  description: null,
  latitude: 31.7,
  longitude: 35.2,
  protectionStatus: 'none',
  sourceId: '4',
};

const culturalItem: CulturalItemSummary = {
  id: '32',
  category: 'craft',
  nameAr: 'Embroidery',
  nameEn: 'Embroidery',
  description: null,
  sourceId: '4',
};

function createHarness(villageId: string | null = '7') {
  let receivedLandmarkArgs: FindHeritagePageArgs | undefined;
  let receivedCulturalArgs: FindHeritagePageArgs | undefined;
  const repository: HeritageRepository = {
    findVerifiedVillageIdBySlug: async (slug) => slug === 'beita' ? villageId : null,
    findLandmarksPage: async (args) => {
      receivedLandmarkArgs = args;
      return { items: [landmark], totalItems: 1 };
    },
    findCulturalItemsPage: async (args) => {
      receivedCulturalArgs = args;
      return { items: [culturalItem], totalItems: 1 };
    },
  };
  const app = express();
  app.use('/api/v1/villages', createHeritageRouter(
    new HeritageController(new HeritageService(repository)),
  ));
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    res.status(error instanceof AppError ? error.statusCode : 500).json({
      error: error instanceof AppError ? error.code : 'INTERNAL_ERROR',
    });
  };
  app.use(errors);
  return {
    app,
    get receivedLandmarkArgs() { return receivedLandmarkArgs; },
    get receivedCulturalArgs() { return receivedCulturalArgs; },
  };
}

describe('heritage routes', () => {
  it('lists landmarks with pagination metadata', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/landmarks?page=2&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [landmark],
      meta: { page: 2, pageSize: 10, totalItems: 1, totalPages: 1 },
    });
    expect(harness.receivedLandmarkArgs).toEqual({ villageId: '7', skip: 10, take: 10 });
  });

  it('lists cultural items', async () => {
    const harness = createHarness();
    const response = await request(harness.app)
      .get('/api/v1/villages/beita/cultural-items');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([culturalItem]);
    expect(harness.receivedCulturalArgs).toEqual({ villageId: '7', skip: 0, take: 20 });
  });

  it('returns 404 for a village that is not publicly visible', async () => {
    const response = await request(createHarness(null).app)
      .get('/api/v1/villages/beita/landmarks');

    expect(response.status).toBe(404);
  });

  it('rejects invalid pagination values', async () => {
    const response = await request(createHarness().app)
      .get('/api/v1/villages/beita/cultural-items?pageSize=101');

    expect(response.status).toBe(400);
  });
});
