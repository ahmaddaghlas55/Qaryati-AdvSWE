import request, { type Test } from 'supertest';

import { configureTestEnvironment } from './database';
import { seedPublicApiFixtures } from './fixtures';

const governorates = '/api/v1/governorates';
const villages = '/api/v1/villages';
const sources = '/api/v1/sources';
const northVillages = `${governorates}/fixture-north/villages`;
const primaryVillage = `${villages}/fixture-village-0001`;
const unavailableVillages = [
  'missing-village',
  'fixture-proposed',
  'fixture-rejected',
  'fixture-disputed',
  'fixture-superseded',
  'fixture-deleted',
];

function villageSlugs(first: number, count: number): string[] {
  return Array.from(
    { length: count },
    (_, offset) => `fixture-village-${String(first + offset).padStart(4, '0')}`,
  );
}

function slugs(rows: { slug: string }[]): string[] {
  return rows.map(({ slug }) => slug);
}

async function expectError(
  test: Test,
  status: 400 | 404,
  fields: string[] = [],
) {
  const response = await test.expect(status).expect('Content-Type', /json/);
  const { error } = response.body;
  expect(response.body).toEqual({
    error: {
      code: status === 400 ? 'VALIDATION_ERROR' : 'NOT_FOUND',
      message: jasmine.stringMatching(/\S/),
      details: jasmine.any(Array),
      requestId: response.headers['x-request-id'],
      timestamp: jasmine.any(String),
    },
  });
  expect(error.requestId).toMatch(/\S/);
  expect(new Date(error.timestamp).toISOString()).toBe(error.timestamp);
  const details: { field: string; issue: string }[] = error.details;
  for (const detail of details) {
    expect(detail).toEqual({
      field: jasmine.any(String),
      issue: jasmine.stringMatching(/\S/),
    });
  }
  expect([...new Set(details.map(({ field }) => field))].sort()).toEqual(
    [...fields].sort(),
  );
  return response;
}

describe('Public API against PostgreSQL', () => {
  let api: ReturnType<typeof request>;
  let disconnect: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    configureTestEnvironment();
    ({ disconnectPrisma: disconnect } =
      await import('../../src/shared/db/prisma'));
    await seedPublicApiFixtures();
    const { createApp } = await import('../../src/app');
    const { createContainer } = await import('../../src/container');
    api = request(createApp(createContainer()));
  }, 30_000);

  afterAll(async () => {
    await disconnect?.();
  });

  describe('governorates', () => {
    const north = {
      slug: 'fixture-north',
      nameAr: 'الشمال',
      nameEn: 'Fixture North',
    };

    it('lists governorates in English name order', async () => {
      await api.get(governorates).expect(200, {
        data: [
          { slug: 'fixture-empty', nameAr: 'الوسط', nameEn: 'Fixture Empty' },
          north,
          { slug: 'fixture-south', nameAr: 'الجنوب', nameEn: 'Fixture South' },
        ],
      });
    });

    it('returns one governorate by slug', async () => {
      await api
        .get(`${governorates}/fixture-north`)
        .expect(200, { data: north });
    });

    it('returns 404 for a missing governorate detail and generates a request ID', async () => {
      const response = await expectError(
        api.get(`${governorates}/missing-governorate`),
        404,
      );
      expect(response.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    it('returns only public villages in the governorate and defaults to slug order', async () => {
      const { body } = await api.get(northVillages).expect(200);
      expect(body.meta).toEqual({
        page: 1,
        pageSize: 20,
        totalItems: 105,
        totalPages: 6,
      });
      expect(slugs(body.data)).toEqual(villageSlugs(1, 20));
      expect(body.data[0]).toEqual({
        slug: 'fixture-village-0001',
        name: { ar: 'قرية الاختبار', en: 'Fixture Village 0001' },
        municipality: 'Fixture Municipality',
        updatedAt: '2021-01-01T00:00:00.000Z',
      });
    });

    it('distinguishes an empty governorate from a missing governorate', async () => {
      await api.get(`${governorates}/fixture-empty/villages`).expect(200, {
        data: [],
        meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
      });
      await expectError(
        api.get(`${governorates}/missing-governorate/villages`),
        404,
      );
    });

    for (const suffix of ['', '/villages']) {
      it(`validates the governorate slug for /:slug${suffix}`, async () => {
        await expectError(
          api.get(`${governorates}/INVALID_slug${suffix}`),
          400,
          ['slug'],
        );
      });
    }
  });

  describe('village listing and sorting', () => {
    it('lists public villages with the default page and sort', async () => {
      const { body } = await api.get(villages).expect(200);
      expect(body.meta).toEqual({
        page: 1,
        pageSize: 20,
        totalItems: 1_000,
        totalPages: 50,
      });
      expect(slugs(body.data)).toEqual(villageSlugs(1, 20));
      expect(body.data[0].governorate.slug).toBe('fixture-north');
    });

    it('paginates name matches and returns only current official display names', async () => {
      const { body } = await api.get(villages)
        .query({ search: 'Fixture Village', governorate: 'fixture-north', page: 2, pageSize: 2 })
        .expect(200);
      expect(body.meta).toEqual({ page: 2, pageSize: 2, totalItems: 104, totalPages: 52 });
      expect(slugs(body.data)).toEqual(['fixture-village-0003', 'fixture-village-0005']);

      for (const search of ['Superseded Name', 'Fixture Municipality']) {
        const { body: matches } = await api.get(villages).query({ search }).expect(200);
        expect(matches.meta.totalItems).toBe(1);
        expect(slugs(matches.data)).toEqual(['fixture-village-0001']);
        expect(matches.data[0].name.en).toBe('Fixture Village 0001');
      }

      for (const search of ['Deleted Name', 'Proposed Name', 'Name on Proposed Village']) {
        await api.get(villages).query({ search }).expect(200, {
          data: [],
          meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
        });
      }
    });

    it('filters by governorate and returns an empty page for a filter with no matches', async () => {
      const { body } = await api
        .get(villages)
        .query({ governorate: 'fixture-south', pageSize: 2 })
        .expect(200);
      expect(body.meta).toEqual({
        page: 1,
        pageSize: 2,
        totalItems: 895,
        totalPages: 448,
      });
      expect(slugs(body.data)).toEqual(villageSlugs(106, 2));
      expect(
        body.data.every(
          (row: { governorate: { slug: string } }) =>
            row.governorate.slug === 'fixture-south',
        ),
      ).toBeTrue();
      for (const governorate of ['fixture-empty', 'missing-governorate']) {
        await api
          .get(villages)
          .query({ governorate })
          .expect(200, {
            data: [],
            meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
          });
      }
    });

    for (const [path, total, lastPage] of [
      [villages, 1_000, 10],
      [northVillages, 105, 2],
    ] as const) {
      it(`paginates ${path} at the 100-row limit and returns empty beyond the last page`, async () => {
        const first = await api.get(path).query({ pageSize: 100 }).expect(200);
        expect(first.body.meta).toEqual({
          page: 1,
          pageSize: 100,
          totalItems: total,
          totalPages: lastPage,
        });
        expect(slugs(first.body.data)).toEqual(villageSlugs(1, 100));
        const second = await api
          .get(path)
          .query({ page: 2, pageSize: 100 })
          .expect(200);
        expect(second.body.meta).toEqual({
          page: 2,
          pageSize: 100,
          totalItems: total,
          totalPages: lastPage,
        });
        expect(slugs(second.body.data)).toEqual(
          villageSlugs(101, Math.min(total - 100, 100)),
        );
        await api
          .get(path)
          .query({ page: lastPage + 1, pageSize: 100 })
          .expect(200, {
            data: [],
            meta: {
              page: lastPage + 1,
              pageSize: 100,
              totalItems: total,
              totalPages: lastPage,
            },
          });
      });

      it(`sorts ${path} by slug descending`, async () => {
        const { body } = await api
          .get(path)
          .query({ sort: 'slug', order: 'desc', pageSize: 3 })
          .expect(200);
        expect(slugs(body.data)).toEqual(villageSlugs(total - 2, 3).reverse());
      });

      for (const [order, expected] of [
        ['asc', villageSlugs(3, 3)],
        ['desc', [...villageSlugs(1, 2), ...villageSlugs(4, 1)]],
      ] as const) {
        it(`sorts ${path} by updatedAt ${order}, breaking ties by slug across pages`, async () => {
          const first = await api
            .get(path)
            .query({ sort: 'updatedAt', order, pageSize: 1 })
            .expect(200);
          const second = await api
            .get(path)
            .query({ sort: 'updatedAt', order, page: 2, pageSize: 1 })
            .expect(200);
          const third = await api
            .get(path)
            .query({ sort: 'updatedAt', order, page: 3, pageSize: 1 })
            .expect(200);
          expect(
            slugs([
              ...first.body.data,
              ...second.body.data,
              ...third.body.data,
            ]),
          ).toEqual(expected);
        });
      }

      it(`validates pagination and sorting on ${path}`, async () => {
        await expectError(
          api
            .get(path)
            .query({ page: 0, pageSize: 101, sort: 'name', order: 'sideways' }),
          400,
          ['page', 'pageSize', 'sort', 'order'],
        );
        await expectError(
          api.get(path).query({ page: 1.5, pageSize: 0 }),
          400,
          ['page', 'pageSize'],
        );
      });
    }

    it('validates the governorate filter and echoes the caller request ID', async () => {
      await expectError(
        api
          .get(villages)
          .set('X-Request-Id', 'integration-invalid-filter')
          .query({ governorate: 'INVALID_slug' })
          .expect('X-Request-Id', 'integration-invalid-filter'),
        400,
        ['governorate'],
      );
    });
  });

  describe('village detail and names', () => {
    it('returns the detail DTO with verified current official names and JSON numbers', async () => {
      await api.get(primaryVillage).expect(200, {
        data: {
          slug: 'fixture-village-0001',
          name: { ar: 'قرية الاختبار', en: 'Fixture Village 0001' },
          governorate: {
            slug: 'fixture-north',
            nameAr: 'الشمال',
            nameEn: 'Fixture North',
          },
          municipality: 'Fixture Municipality',
          overview: 'Synthetic village overview',
          elevationM: 123.45,
          areaKm2: 6.789,
          updatedAt: '2021-01-01T00:00:00.000Z',
          locations: [],
          geographicRelations: [],
        },
      });
      const { body } = await api
        .get(`${villages}/fixture-village-0004`)
        .expect(200);
      expect(body.data).toEqual(
        jasmine.objectContaining({
          name: { ar: null, en: null },
          municipality: null,
          overview: null,
          elevationM: null,
          areaKm2: null,
        }),
      );
    });

    it('returns verified current names in language, type and ID order', async () => {
      const { body } = await api.get(`${primaryVillage}/names`).expect(200);
      expect(body.data).toEqual([
        {
          id: 940001,
          language: 'ar',
          type: 'official',
          value: 'قرية الاختبار',
          isCurrent: true,
          validFrom: '2021',
          validTo: null,
          meaningOrOrigin: null,
        },
        {
          id: 940002,
          language: 'en',
          type: 'alternative',
          value: 'Current Alternative',
          isCurrent: true,
          validFrom: '2021',
          validTo: null,
          meaningOrOrigin: null,
        },
        {
          id: 930001,
          language: 'en',
          type: 'official',
          value: 'Fixture Village 0001',
          isCurrent: true,
          validFrom: null,
          validTo: null,
          meaningOrOrigin: null,
        },
      ]);
    });

    it('exposes verified and superseded history, ordered newest first with undated entries last', async () => {
      const { body } = await api
        .get(`${primaryVillage}/names/history`)
        .expect(200);
      expect(body.data.map((name: { id: number }) => name.id)).toEqual([
        940002, 940001, 940003, 940004, 930001,
      ]);
      expect(body.data[3]).toEqual({
        id: 940004,
        language: 'en',
        type: 'former',
        value: 'Superseded Name',
        isCurrent: false,
        validFrom: '1980',
        validTo: '1990',
        meaningOrOrigin: null,
      });
    });

    for (const suffix of ['/names', '/names/history']) {
      it(`returns an empty ${suffix} list when a public village has no names`, async () => {
        await api
          .get(`${villages}/fixture-village-0004${suffix}`)
          .expect(200, { data: [] });
      });
    }

    for (const suffix of ['', '/names', '/names/history']) {
      it(`validates the slug for /:slug${suffix}`, async () => {
        await expectError(api.get(`${villages}/INVALID_slug${suffix}`), 400, [
          'slug',
        ]);
      });

      for (const slug of unavailableVillages) {
        it(`returns 404 for ${slug}${suffix}`, async () => {
          await expectError(api.get(`${villages}/${slug}${suffix}`), 404);
        });
      }
    }
  });

  describe('sources', () => {
    it('lists sources in title order and breaks ties by numeric ID', async () => {
      const { body } = await api.get(sources).expect(200);
      expect(body.meta).toEqual({
        page: 1,
        pageSize: 20,
        totalItems: 3,
        totalPages: 1,
      });
      expect(body.data.map((source: { id: number }) => source.id)).toEqual([
        900001, 900002, 900003,
      ]);
      expect(body.data[0]).toEqual({
        id: 900001,
        title: 'Fixture Atlas',
        type: 'book',
        publicationYear: 1987,
        author: 'Fixture Author',
        updatedAt: '2020-01-01T00:00:00.000Z',
      });
    });

    it('supports paging, maximum page size and combined filters', async () => {
      const page = await api
        .get(sources)
        .query({ page: 2, pageSize: 1 })
        .expect(200);
      expect(page.body.meta).toEqual({
        page: 2,
        pageSize: 1,
        totalItems: 3,
        totalPages: 3,
      });
      expect(page.body.data[0].id).toBe(900002);
      const filtered = await api
        .get(sources)
        .query({ pageSize: 100, type: 'book', publicationYear: 2004 })
        .expect(200);
      expect(filtered.body.meta).toEqual({
        page: 1,
        pageSize: 100,
        totalItems: 1,
        totalPages: 1,
      });
      expect(
        filtered.body.data.map((source: { id: number }) => source.id),
      ).toEqual([900003]);
      await api
        .get(sources)
        .query({ type: 'missing-type' })
        .expect(200, {
          data: [],
          meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
        });
    });

    it('returns source detail with publisher and URL', async () => {
      await api.get(`${sources}/900001`).expect(200, {
        data: {
          id: 900001,
          title: 'Fixture Atlas',
          type: 'book',
          publicationYear: 1987,
          author: 'Fixture Author',
          updatedAt: '2020-01-01T00:00:00.000Z',
          publisher: 'Fixture Press',
          url: 'https://example.test/atlas',
        },
      });
    });

    it('returns 404 for an unknown source ID', async () => {
      await expectError(api.get(`${sources}/999999`), 404);
    });

    it('validates source filters and pagination', async () => {
      await expectError(
        api.get(sources).query({
          page: 0,
          pageSize: 101,
          type: 'x'.repeat(51),
          publicationYear: 1799,
        }),
        400,
        ['page', 'pageSize', 'type', 'publicationYear'],
      );
      await expectError(
        api
          .get(sources)
          .query({ publicationYear: new Date().getFullYear() + 1 }),
        400,
        ['publicationYear'],
      );
    });

    for (const id of ['not-a-number', '0', '1.5', '9007199254740992']) {
      it(`returns 400 for invalid source ID ${id}`, async () => {
        await expectError(api.get(`${sources}/${id}`), 400, ['id']);
      });
    }
  });

  it('uses the shared error envelope for unknown routes', async () => {
    await expectError(api.get('/api/v1/unknown-route'), 404);
  });
});
