import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

import type { ReviewRepository } from '../../src/modules/verification/verification.repository';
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
          slug: `review-audit-revision-${suffix}`,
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
      expect(updatedRevision.status).toBe('verified');
      expect(auditRows).toEqual(jasmine.arrayContaining([
        { action: 'submission.superseded', entityId: original.id },
        { action: 'submission.verified', entityId: revision.id },
      ]));
    } finally {
      if (villageIds.length > 0) {
        await prisma.village.updateMany({
          where: { id: { in: villageIds } },
          data: { deletedAt: new Date() },
        });
      }
    }
  });
});
