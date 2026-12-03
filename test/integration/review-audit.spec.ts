import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

import { ConflictError } from '../../src/shared/errors/app-error';
import type { ApplyReviewArgs, ReviewRepository } from '../../src/modules/verification/verification.repository';
import { assertTestDatabase, configureTestEnvironment } from './database';
import { seedPublicApiFixtures } from './fixtures';

describe('review audit transaction against PostgreSQL', () => {
  let prisma: PrismaClient;
  let repository: ReviewRepository;
  let disconnect: () => Promise<void>;

  beforeAll(async () => {
    configureTestEnvironment();
    const [{ disconnectPrisma, prisma: sharedPrisma }, { PrismaReviewRepository }] =
      await Promise.all([
        import('../../src/shared/db/prisma'),
        import('../../src/modules/verification/verification.prisma-repository'),
      ]);
    prisma = sharedPrisma;
    disconnect = disconnectPrisma;
    await assertTestDatabase();
    await seedPublicApiFixtures();
    repository = new PrismaReviewRepository(prisma);
  }, 30_000);

  afterAll(async () => {
    await disconnect();
  });

  it('audits a verified revision and superseded row with the same request ID', async () => {
    const suffix = randomUUID();
    const villageIds: bigint[] = [];
    try {
      const original = await prisma.village.create({
        data: {
          slug: `review-audit-original-${suffix}`,
          governorateId: 900001n,
          status: 'verified',
          createdBy: 900001n,
        },
      });
      villageIds.push(original.id);
      const revision = await prisma.village.create({
        data: {
          slug: original.slug,
          governorateId: 900001n,
          status: 'proposed',
          createdBy: 900001n,
          supersedesId: original.id,
        },
      });
      villageIds.push(revision.id);
      const requestId = `review-audit-${suffix}`;
      const result = await repository.applyReview({
        resource: 'villages',
        id: revision.id.toString(),
        expectedStatus: 'proposed',
        decision: 'verified',
        actorId: '900001',
        requestId,
        reviewedAt: new Date('2026-11-29T12:00:00.000Z'),
        note: null,
      });
      const [updatedOriginal, updatedRevision] = await Promise.all([
        prisma.village.findUniqueOrThrow({ where: { id: original.id } }),
        prisma.village.findUniqueOrThrow({ where: { id: revision.id } }),
      ]);
      const auditRows = await prisma.auditLog.findMany({
        where: { requestId },
        select: { action: true, entityId: true },
      });

      expect(result.status).toBe('updated');
      expect(updatedOriginal.status).toBe('superseded');
      expect(await prisma.village.count({
        where: { slug: original.slug, status: 'verified', deletedAt: null },
      })).toBe(1);
      expect(updatedRevision.supersedesId).toBe(original.id);
      expect(updatedRevision.status).toBe('verified');
      expect(auditRows).toEqual(jasmine.arrayContaining([
        { action: 'submission.superseded', entityId: original.id },
        { action: 'submission.verified', entityId: revision.id },
      ]));

      const auditRow = await prisma.auditLog.findFirstOrThrow({ where: { requestId } });
      await expectAsync(prisma.$executeRaw`
        UPDATE audit_log SET action = 'unexpected' WHERE id = ${auditRow.id}
      `).toBeRejectedWithError(/append-only|immutable/i);
      await expectAsync(prisma.$executeRaw`
        DELETE FROM audit_log WHERE id = ${auditRow.id}
      `).toBeRejectedWithError(/append-only|immutable/i);

      const disputeId = randomUUID();
      await repository.applyReview({
        resource: 'villages', id: revision.id.toString(), expectedStatus: 'verified',
        decision: 'disputed', actorId: '900001', requestId: disputeId,
        reviewedAt: new Date(), note: null,
      });
      const confirmId = randomUUID();
      expect((await repository.applyReview({
        resource: 'villages', id: revision.id.toString(), expectedStatus: 'disputed',
        decision: 'verified', actorId: '900001', requestId: confirmId,
        reviewedAt: new Date(), note: null,
      })).status).toBe('updated');
      expect(await prisma.village.findUnique({ where: { id: original.id }, select: { status: true } }))
        .toEqual({ status: 'superseded' });
      expect(await prisma.auditLog.findMany({ where: { requestId: confirmId }, select: { action: true } }))
        .toEqual([{ action: 'submission.verified' }]);
    } finally {
      if (villageIds.length > 0) {
        await prisma.village.deleteMany({ where: { id: { in: villageIds } } });
      }
    }
  });

  function verify(resource: ApplyReviewArgs['resource'], id: bigint, requestId: string) {
    return repository.applyReview({
      resource, id: id.toString(), expectedStatus: 'proposed', decision: 'verified',
      actorId: '900001', requestId, reviewedAt: new Date(), note: null,
    });
  }

  it('releases the official-name and location keys before approving their replacements', async () => {
    const village = await prisma.village.create({
      data: { slug: 'review-domains-' + randomUUID(), governorateId: 900001n, createdBy: 900001n },
    });
    try {
      const facts = { villageId: village.id, createdBy: 900001n, sourceId: 900001n };
      const currentName = { ...facts, language: 'ar', type: 'official', isCurrent: true };
      const oldName = await prisma.villageName.create({
        data: { ...currentName, value: 'Original fixture name', status: 'verified' },
      });
      const newName = await prisma.villageName.create({
        data: { ...currentName, value: 'Revised fixture name', supersedesId: oldName.id },
      });
      const oldLocation = await prisma.villageLocation.create({
        data: { ...facts, latitude: 32, longitude: 35, origin: 'manual', status: 'verified' },
      });
      const newLocation = await prisma.villageLocation.create({
        data: { ...facts, latitude: 32.1, longitude: 35.1, origin: 'manual', supersedesId: oldLocation.id },
      });
      for (const [resource, id] of [['village-names', newName.id], ['village-locations', newLocation.id]] as const) {
        const requestId = randomUUID();
        expect((await verify(resource, id, requestId)).status).toBe('updated');
        expect(await prisma.auditLog.count({ where: { requestId } })).toBe(2);
      }
      const names = await prisma.villageName.findMany({ where: facts, orderBy: { id: 'asc' } });
      expect(names.map(({ status, sourceId }) => [status, sourceId])).toEqual([
        ['superseded', 900001n], ['verified', 900001n],
      ]);
      const locations = await prisma.villageLocation.findMany({ where: facts, orderBy: { id: 'asc' } });
      expect(locations.map(({ status, sourceId }) => [status, sourceId])).toEqual([
        ['superseded', 900001n], ['verified', 900001n],
      ]);
    } finally {
      await prisma.$transaction([
        prisma.villageName.deleteMany({ where: { villageId: village.id } }),
        prisma.villageLocation.deleteMany({ where: { villageId: village.id } }),
        prisma.village.delete({ where: { id: village.id } }),
      ]);
    }
  });

  it('rolls back supersession and both audit writes if publishing collides with an unrelated fact', async () => {
    const suffix = randomUUID();
    const base = { governorateId: 900001n, createdBy: 900001n, sourceId: 900001n };
    const ids: bigint[] = [];
    try {
      const original = await prisma.village.create({
        data: { ...base, slug: 'original-' + suffix, status: 'verified' },
      });
      ids.push(original.id);
      const unrelated = await prisma.village.create({
        data: { ...base, slug: 'unrelated-' + suffix, status: 'verified' },
      });
      ids.push(unrelated.id);
      const candidate = await prisma.village.create({
        data: { ...base, slug: unrelated.slug, supersedesId: original.id },
      });
      ids.push(candidate.id);
      const requestId = randomUUID();
      await expectAsync(verify('villages', candidate.id, requestId)).toBeRejectedWithError(ConflictError);
      const rows = await prisma.village.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' } });
      expect(rows.map(({ status }) => status)).toEqual(['verified', 'verified', 'proposed']);
      expect(await prisma.auditLog.count({ where: { requestId } })).toBe(0);
    } finally {
      await prisma.village.deleteMany({ where: { id: { in: ids } } });
    }
  });

  it('allows only one competing revision to replace the same current fact', async () => {
    const ids: bigint[] = [];
    const base = { slug: 'competing-revisions-' + randomUUID(), governorateId: 900001n, createdBy: 900001n };
    try {
      const original = await prisma.village.create({ data: { ...base, status: 'verified' } });
      ids.push(original.id);
      for (let i = 0; i < 2; i++) {
        const candidate = await prisma.village.create({ data: { ...base, supersedesId: original.id } });
        ids.push(candidate.id);
      }
      const requestIds = [randomUUID(), randomUUID()];
      const results = await Promise.allSettled([
        verify('villages', ids[1]!, requestIds[0]!),
        verify('villages', ids[2]!, requestIds[1]!),
      ]);
      expect(results.filter((result) => result.status === 'fulfilled')).toHaveSize(1);
      const failure = results.find((result) => result.status === 'rejected');
      expect(failure?.reason).toEqual(jasmine.any(ConflictError));
      const rows = await prisma.village.findMany({ where: { id: { in: ids } } });
      expect(rows.map(({ status }) => status).sort()).toEqual(['proposed', 'superseded', 'verified']);
      expect(await prisma.auditLog.count({ where: { requestId: { in: requestIds } } })).toBe(2);
    } finally {
      await prisma.village.deleteMany({ where: { id: { in: ids } } });
    }
  });
});
