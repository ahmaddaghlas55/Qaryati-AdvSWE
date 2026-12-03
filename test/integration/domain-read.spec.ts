import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { ConflictError } from '../../src/shared/errors/app-error';
import type { SubmissionDraft } from '../../src/modules/submissions/submissions.repository';
import { assertTestDatabase, configureTestEnvironment } from './database';
import { seedPublicApiFixtures } from './fixtures';

describe('sourced village domain APIs against PostgreSQL', () => {
  let prisma: PrismaClient;
  let api: ReturnType<typeof request>;
  let disconnect: () => Promise<void>;
  let villageId: bigint | undefined;
  let currentId: bigint | undefined;
  let intermediateId: bigint | undefined;
  const slug = 'domain-read-' + randomUUID() + '-' + 'a'.repeat(71);
  const path = '/api/v1/villages/' + slug;

  beforeAll(async () => {
    configureTestEnvironment();
    const [{ prisma: client, disconnectPrisma }, { createApp }, { createContainer }] = await Promise.all([
      import('../../src/shared/db/prisma'), import('../../src/app'), import('../../src/container'),
    ]);
    prisma = client;
    disconnect = disconnectPrisma;
    await assertTestDatabase();
    await seedPublicApiFixtures();
    const village = await prisma.village.create({
      data: {
        slug: 'prior-' + slug, governorateId: 900001n, createdBy: 900001n, sourceId: 900001n,
        status: 'superseded', municipality: 'Fixture municipality', overview: 'Synthetic historical overview',
      },
    });
    villageId = village.id;
    const intermediate = await prisma.village.create({
      data: {
        slug: 'middle-' + slug, governorateId: 900001n, createdBy: 900001n,
        status: 'superseded', deletedAt: new Date(), supersedesId: villageId,
      },
    });
    intermediateId = intermediate.id;
    const current = await prisma.village.create({
      data: {
        slug, governorateId: 900001n, createdBy: 900001n, sourceId: 900001n,
        status: 'verified', supersedesId: intermediateId,
        municipality: 'Fixture municipality', overview: 'Synthetic historical overview',
      },
    });
    currentId = current.id;
    const sourced = { villageId, createdBy: 900001n, sourceId: 900001n, status: 'verified' };
    await prisma.$transaction([
      prisma.villageName.create({ data: { ...sourced, language: 'en', type: 'official', isCurrent: true, value: 'Inherited fixture name' } }),
      prisma.villageLocation.create({ data: { ...sourced, latitude: 32, longitude: 35, description: 'Fixture location', origin: 'manual' } }),
      prisma.geographicRelation.create({ data: { ...sourced, placeNameAr: 'Nearby', placeNameEn: 'Nearby town', placeType: 'city', relation: 'nearby', relatedVillageId: villageId } }),
      prisma.populationRecord.createMany({ data: [
        { ...sourced, value: 105, referenceDate: new Date('2020-01-01') },
        { ...sourced, value: 80, referenceDate: new Date('2010-01-01') },
        { ...sourced, value: 200, referenceDate: new Date('2021-01-01'), status: 'proposed' },
      ] }),
      prisma.historicalEvent.createMany({ data: [
        { ...sourced, title: 'Older event', eventDate: new Date('1910-01-01'), status: 'superseded' },
        { ...sourced, title: 'Verified event', eventDate: new Date('1950-01-01') },
        { ...sourced, title: 'Rejected event', eventDate: new Date('1960-01-01'), status: 'rejected' },
      ] }),
      prisma.landmark.create({ data: { ...sourced, nameAr: 'Fixture spring', nameEn: 'Fixture spring', type: 'spring' } }),
      prisma.culturalItem.create({ data: { ...sourced, nameAr: 'Fixture craft', nameEn: 'Fixture craft', category: 'craft' } }),
      prisma.economicActivity.create({ data: { ...sourced, nameAr: 'Fixture crop', nameEn: 'Fixture crop', category: 'crop' } }),
      prisma.facility.create({ data: { ...sourced, nameAr: 'Fixture school', nameEn: 'Fixture school', type: 'school' } }),
    ]);
    api = request(createApp(createContainer()));
  }, 30_000);

  afterAll(async () => {
    try {
      if (villageId === undefined) return;
      const where = { villageId };
      const ids = [villageId, intermediateId, currentId].filter((id): id is bigint => id !== undefined);
      await prisma.$transaction([
        prisma.facility.deleteMany({ where }),
        prisma.economicActivity.deleteMany({ where }),
        prisma.culturalItem.deleteMany({ where }),
        prisma.landmark.deleteMany({ where }),
        prisma.historicalEvent.deleteMany({ where }),
        prisma.populationRecord.deleteMany({ where }),
        prisma.geographicRelation.deleteMany({ where }),
        prisma.villageLocation.deleteMany({ where }),
        prisma.villageName.deleteMany({ where: { villageId: { in: ids } } }),
        prisma.village.deleteMany({ where: { id: { in: ids } } }),
      ]);
    } finally {
      await disconnect?.();
    }
  });

  it('uses the nearest published name while retaining inherited name history', async () => {
    const inherited = await api.get(path).expect(200);
    expect(inherited.body.data.name.en).toBe('Inherited fixture name');
    const nearest = await prisma.villageName.create({
      data: {
        villageId: currentId!, createdBy: 900001n, sourceId: 900001n, status: 'verified',
        language: 'en', type: 'official', isCurrent: true, value: 'Current fixture name',
      },
    });
    try {
      const listing = await api.get('/api/v1/villages').query({ search: 'Inherited fixture name' }).expect(200);
      expect(listing.body.data).toEqual([jasmine.objectContaining({
        slug, name: jasmine.objectContaining({ en: 'Current fixture name' }),
      })]);
      const emptyPage = await api.get('/api/v1/villages').query({
        search: 'Inherited fixture name', page: 2, pageSize: 1,
      }).expect(200);
      expect(emptyPage.body.data).toEqual([]);
      expect(emptyPage.body.meta.totalItems).toBe(1);
      const detail = await api.get(path).expect(200);
      expect(detail.body.data.name.en).toBe('Current fixture name');
      const names = await api.get(path + '/names').expect(200);
      expect(names.body.data.map((name: { value: string }) => name.value)).toEqual(['Current fixture name']);
      const history = await api.get(path + '/names/history').expect(200);
      expect(history.body.data.map((name: { value: string }) => name.value)).toEqual(
        jasmine.arrayWithExactContents(['Current fixture name', 'Inherited fixture name']),
      );
    } finally {
      await prisma.villageName.delete({ where: { id: nearest.id } });
    }
  });

  it('preserves case-insensitive and wildcard matches against inherited names and aliases', async () => {
    const facts = { villageId: villageId!, createdBy: 900001n, language: 'en', type: 'alternative' };
    const rows = await prisma.$transaction([
      prisma.villageName.create({ data: {
        ...facts, value: '\u00c9cole old Archive', valueNormalized: 'heritage alpha alias',
        status: 'superseded',
      } }),
      prisma.villageName.create({ data: {
        ...facts, value: 'hidden search marker', status: 'verified', deletedAt: new Date(),
      } }),
    ]);
    try {
      for (const search of ['\u00c9COLE%ARCHIVE', 'H_RITAGE%ALIAS']) {
        const result = await api.get('/api/v1/villages').query({ search }).expect(200);
        expect(result.body.data.map((v: { slug: string }) => v.slug)).toEqual([slug]);
        expect(result.body.meta.totalItems).toBe(1);
      }
      const hidden = await api.get('/api/v1/villages').query({ search: 'hidden search marker' }).expect(200);
      expect(hidden.body.meta.totalItems).toBe(0);
      await prisma.villageName.update({
        where: { id: rows[0]!.id },
        data: { value: 'Renewed archive entry', valueNormalized: 'new alias marker' },
      });
      const renamed = await api.get('/api/v1/villages').query({ search: 'NEW ALIAS MARKER' }).expect(200);
      expect(renamed.body.data.map((v: { slug: string }) => v.slug)).toEqual([slug]);
      const stale = await api.get('/api/v1/villages').query({ search: 'H_RITAGE%ALIAS' }).expect(200);
      expect(stale.body.meta.totalItems).toBe(0);
    } finally {
      await prisma.villageName.deleteMany({ where: { id: { in: rows.map(({ id }) => id) } } });
    }
  });

  it('publishes administrative, historical and geographic details', async () => {
    const { body } = await api.get(path).expect(200);
    expect(body.data).toEqual(jasmine.objectContaining({
      municipality: 'Fixture municipality', overview: 'Synthetic historical overview',
      locations: [jasmine.objectContaining({ latitude: 32, longitude: 35, description: 'Fixture location' })],
      geographicRelations: [jasmine.objectContaining({ placeNameEn: 'Nearby town', relation: 'nearby', relatedVillageSlug: slug })],
    }));
  });

  it('returns verified population history, provenance and pagination', async () => {
    const { body } = await api.get(path + '/population').query({ pageSize: 1 }).expect(200);
    expect(body.meta.totalItems).toBe(2);
    expect(body.data).toEqual([jasmine.objectContaining({
      value: 105, referenceDate: '2020-01-01', sourceId: '900001',
    })]);
    await api.get('/api/v1/sources/' + body.data[0].sourceId).expect(200);
    await api.get(path + '/population/report').query({ from: '2009-01-01', to: '2022-01-01' }).expect(200);
    await api.get(path + '/population/report').query({ from: '2009-02-31', to: '2022-01-01' }).expect(400);
  });

  it('rejects cross-village name and event revisions on create, edit and review', async () => {
    const { PrismaSubmissionRepository } = await import('../../src/modules/submissions/submissions.prisma-repository');
    const { PrismaReviewRepository } = await import('../../src/modules/verification/verification.prisma-repository');
    const submissions = new PrismaSubmissionRepository(prisma);
    const reviews = new PrismaReviewRepository(prisma);
    const timestamp = () => ({ requestId: randomUUID(), occurredAt: new Date() });
    const prior = await prisma.villageName.findFirstOrThrow({ where: { villageId } });
    const draft: SubmissionDraft = { kind: 'villageName', data: {
      villageId: '910001', value: 'Revised fixture name', valueNormalized: null,
      language: 'en', type: 'alternative', isCurrent: false, validFrom: null, validTo: null,
      meaningOrOrigin: null, sourceId: '900001', supersedesId: prior.id.toString(),
    } };
    const event = await prisma.historicalEvent.findFirstOrThrow({ where: { villageId, status: 'verified' } });
    await expectAsync(submissions.create({ kind: 'historicalEvent', data: {
      villageId: '910001', title: 'Revised event', description: null, sourceId: '900001',
      eventDate: '1950-01-01', datePrecision: 'year', supersedesId: event.id.toString(),
    } }, '900001', timestamp())).toBeRejectedWithError(ConflictError);
    await expectAsync(submissions.create(draft, '900001', timestamp())).toBeRejectedWithError(ConflictError);

    const allowed = await submissions.create({
      ...draft, data: { ...draft.data, villageId: currentId!.toString() },
    }, '900001', timestamp());
    const legacy = await prisma.villageName.create({ data: {
      villageId: 910001n, language: 'en', type: 'alternative', value: 'Legacy invalid revision',
      createdBy: 900001n, supersedesId: prior.id,
    } });
    try {
      await expectAsync(submissions.updatePending(allowed.id, draft, '900001', timestamp()))
        .toBeRejectedWithError(ConflictError);
      const requestId = randomUUID();
      await expectAsync(reviews.applyReview({
        resource: 'village-names', id: legacy.id.toString(), expectedStatus: 'proposed',
        decision: 'verified', actorId: '900001', requestId, reviewedAt: new Date(), note: null,
      })).toBeRejectedWithError(ConflictError);
      expect((await prisma.villageName.findUniqueOrThrow({ where: { id: prior.id } })).status).toBe('verified');
      expect(await prisma.auditLog.count({ where: { requestId } })).toBe(0);
    } finally {
      await prisma.villageName.deleteMany({ where: { id: { in: [BigInt(allowed.id), legacy.id] } } });
    }
  });

  it('shares population duplicate and disagreement rules across the active village lineage', async () => {
    const { PrismaSubmissionRepository } = await import('../../src/modules/submissions/submissions.prisma-repository');
    const repository = new PrismaSubmissionRepository(prisma);
    expect(await repository.findVillageIdBySlug(slug)).toBe(currentId!.toString());
    const draft: SubmissionDraft = { kind: 'population', data: {
      villageId: currentId!.toString(), value: 106, sourceId: '900002',
      datePrecision: 'year', referenceDate: '2011-01-01', supersedesId: null,
    } };
    const note = () => ({ requestId: randomUUID(), occurredAt: new Date() });
    const created = await repository.create(draft, '900001', note());
    try {
      await expectAsync(repository.updatePending(created.id, {
        ...draft, data: { ...draft.data, villageId: villageId!.toString(), sourceId: '900001', referenceDate: '2020-01-01' },
      }, '900001', note())).toBeRejectedWithError(ConflictError);
      const context = note();
      const updated = await repository.updatePending(created.id, {
        ...draft, data: { ...draft.data, villageId: villageId!.toString(), referenceDate: '2020-01-01' },
      }, '900001', context);
      expect(updated.isConflict).toBeTrue();
      expect(updated.data.villageId).toBe(currentId!.toString());
      expect(await prisma.populationRecord.findFirst({
        where: { villageId, value: 105 }, select: { isConflict: true },
      })).toEqual({ isConflict: true });
      expect(await prisma.auditLog.count({ where: { requestId: context.requestId } })).toBe(2);
      const previous = await prisma.populationRecord.findFirstOrThrow({ where: { villageId, value: 105 } });
      const correction = await repository.create({
        ...draft, data: {
          ...draft.data, villageId: villageId!.toString(), sourceId: '900001',
          referenceDate: '2020-01-01', supersedesId: previous.id.toString(),
        },
      }, '900001', note());
      try {
        expect(correction.supersedesId).toBe(previous.id.toString());
        expect(correction.data.villageId).toBe(currentId!.toString());
      } finally {
        await prisma.populationRecord.delete({ where: { id: BigInt(correction.id) } });
      }
    } finally {
      await prisma.populationRecord.delete({ where: { id: BigInt(created.id) } });
    }
  });

  it('returns the chronology and superseded history while excluding rejected events', async () => {
    const { body } = await api.get(path + '/events').expect(200);
    expect(body.data.map((row: { title: string }) => row.title)).toEqual(['Older event', 'Verified event']);
    expect(body.data.every((row: { sourceId: string }) => row.sourceId === '900001')).toBeTrue();
  });

  for (const [route, name] of [
    ['landmarks', 'Fixture spring'], ['cultural-items', 'Fixture craft'],
    ['economic-activities', 'Fixture crop'], ['facilities', 'Fixture school'],
  ]) {
    it('publishes sourced ' + route, async () => {
      const { body } = await api.get(path + '/' + route).expect(200);
      expect(body.data).toEqual([jasmine.objectContaining({ nameEn: name, sourceId: '900001' })]);
    });
  }
});
