import express from 'express';
import request from 'supertest';

import type { GeocodeQuery, GeocodeResult, GeocodingProvider } from '../../integrations/geocoding/geocoding-provider';
import { errorHandler } from '../../shared/http/error-handler';
import type { VillageRepository } from '../villages/villages.repository';
import { VillageService } from '../villages/villages.service';
import { GeocodingController } from './geocoding.controller';
import { GeocodingService } from './geocoding.service';
import { createGeocodingRouter } from './geocoding.routes';

describe('Geocoding route', () => {
  it('returns fake provider suggestions for a public village', async () => {
    const villageRepository: VillageRepository = {
      findPage: async () => ({ items: [], totalItems: 0 }),
      findBySlug: async () => ({
        slug: 'beita',
        name: { ar: 'بيتا', en: 'Beita' },
        governorate: { slug: 'nablus', nameAr: 'نابلس', nameEn: 'Nablus' },
        municipality: null,
        overview: null,
        elevationM: null,
        areaKm2: null,
        locations: [],
        geographicRelations: [],
        updatedAt: '2026-11-30T00:00:00.000Z',
      }),
    };
    const provider: GeocodingProvider = {
      async geocode(query: GeocodeQuery): Promise<GeocodeResult[]> {
        expect(query.countryCode).toBe('PS');
        return [{ latitude: 32.14, longitude: 35.28, displayName: 'Beita, Palestine' }];
      },
    };
    const controller = new GeocodingController(
      new GeocodingService(new VillageService(villageRepository), provider),
    );
    const app = express();
    app.use(express.json());
    app.use('/api/v1/villages', createGeocodingRouter(
      controller,
      (_req, _res, next) => next(),
    ));
    app.use(errorHandler);

    const response = await request(app)
      .post('/api/v1/villages/beita/geocode')
      .send({ countryCode: 'PS', limit: 5 });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([{
      latitude: 32.14,
      longitude: 35.28,
      displayName: 'Beita, Palestine',
    }]);
  });

  it('rejects invalid geocoding input', async () => {
    const villageRepository: VillageRepository = {
      findPage: async () => ({ items: [], totalItems: 0 }),
      findBySlug: async () => null,
    };
    const provider: GeocodingProvider = {
      async geocode(): Promise<GeocodeResult[]> { return []; },
    };
    const controller = new GeocodingController(
      new GeocodingService(new VillageService(villageRepository), provider),
    );
    const app = express();
    app.use(express.json());
    app.use('/api/v1/villages', createGeocodingRouter(
      controller,
      (_req, _res, next) => next(),
    ));
    app.use(errorHandler);

    const response = await request(app)
      .post('/api/v1/villages/beita/geocode')
      .send({ countryCode: 'US', limit: 0 });

    expect(response.status).toBe(400);
  });
});
