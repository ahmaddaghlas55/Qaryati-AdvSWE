import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { AppUser, PrismaClient } from '@prisma/client';
import request from 'supertest';

import { assertTestDatabase, configureTestEnvironment } from './database';
import { seedPublicApiFixtures } from './fixtures';

describe('proposal review and audit HTTP lifecycle', () => {
  const createdVillageSlugs: string[] = [];
  const password = 'integration-only-password';
  let contributor!: AppUser;
  let verifier!: AppUser;
  let prisma: PrismaClient;
  let disconnect: () => Promise<void>;
  let api: ReturnType<typeof request>;

  beforeAll(async () => {
    configureTestEnvironment();
    const [{ disconnectPrisma, prisma: sharedPrisma }, { createApp }] =
      await Promise.all([
        import('../../src/shared/db/prisma'),
        import('../../src/app'),
      ]);
    prisma = sharedPrisma;
    disconnect = disconnectPrisma;
    await assertTestDatabase();
    await seedPublicApiFixtures();

    const passwordHash = await bcrypt.hash(password, 4);
    [contributor, verifier] = await Promise.all([
      prisma.appUser.upsert({
        where: { email: 'lifecycle-contributor@example.test' },
        update: { passwordHash, role: 'contributor', isActive: true },
        create: {
          email: 'lifecycle-contributor@example.test',
          passwordHash,
          role: 'contributor',
          isActive: true,
        },
      }),
      prisma.appUser.upsert({
        where: { email: 'lifecycle-verifier@example.test' },
        update: { passwordHash, role: 'verifier', isActive: true },
        create: {
          email: 'lifecycle-verifier@example.test',
          passwordHash,
          role: 'verifier',
          isActive: true,
        },
      }),
    ]);

    api = request(createApp());
  }, 30_000);

  afterEach(async () => {
    if (!prisma) return;

    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.deleteMany({
        where: { userId: { in: [contributor.id, verifier.id] } },
      });

      if (createdVillageSlugs.length > 0) {
        await tx.village.deleteMany({
          where: { slug: { in: createdVillageSlugs } },
        });
      }
    });

    createdVillageSlugs.length = 0;
  });
  afterAll(async () => {
    await disconnect?.();
  });

  it('submits, independently reviews, audits, removes, and restores a village', async () => {
    const suffix = randomUUID();
    const [contributorLogin, verifierLogin] = await Promise.all([
      api.post('/api/v1/auth/login').send({ email: contributor.email, password }).expect(200),
      api.post('/api/v1/auth/login').send({ email: verifier.email, password }).expect(200),
    ]);
    const contributorToken = contributorLogin.body.data.accessToken as string;
    const verifierToken = verifierLogin.body.data.accessToken as string;
    const villageSlug = `http-lifecycle-${suffix}`;
    const unauthorizedSlug = `unauthorized-${suffix}`;
    createdVillageSlugs.push(villageSlug, unauthorizedSlug);
    await api
      .post('/api/v1/villages')
      .send({ slug: unauthorizedSlug, governorateId: '900001' })
      .expect(401);
    const proposal = await api
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${contributorToken}`)
      .send({
        slug: villageSlug,
        governorateId: '900001',
        overview: 'Synthetic lifecycle integration fixture',
      })
      .expect(201);
    const villageId = proposal.body.data.id as string;
    const auditRequestId = `lifecycle-${suffix}`;

    await api.get(`/api/v1/villages/${villageSlug}`).expect(404);
    await api
      .post(`/api/v1/villages/${villageId}/review`)
      .set('Authorization', `Bearer ${contributorToken}`)
      .send({ decision: 'verified' })
      .expect(403);

    const selfReviewSlug = `self-review-${suffix}`;
    createdVillageSlugs.push(selfReviewSlug);
    const verifierOwned = await api
      .post('/api/v1/villages')
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({
        slug: selfReviewSlug,
        governorateId: '900001',
      })
      .expect(201);
    await api
      .post(`/api/v1/villages/${verifierOwned.body.data.id}/review`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .send({ decision: 'verified' })
      .expect(403);

    await api
      .post(`/api/v1/villages/${villageId}/review`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .set('X-Request-Id', auditRequestId)
      .send({ decision: 'verified' })
      .expect(200);
    await api.get(`/api/v1/villages/${villageSlug}`).expect(200);

    const audit = await prisma.auditLog.findFirst({
      where: { requestId: auditRequestId, entityId: BigInt(villageId) },
      select: { actorId: true, occurredAt: true, action: true },
    });
    expect(audit).not.toBeNull();
    expect(audit!.actorId).toBe(verifier.id);
    expect(audit!.action).toBe('submission.verified');
    expect(audit!.occurredAt).toEqual(jasmine.any(Date));

    await api
      .delete(`/api/v1/submissions/villages/${villageId}`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .expect(204);
    await api.get(`/api/v1/villages/${villageSlug}`).expect(404);
    await api
      .post(`/api/v1/submissions/villages/${villageId}/restore`)
      .set('Authorization', `Bearer ${verifierToken}`)
      .expect(200);
    await api.get(`/api/v1/villages/${villageSlug}`).expect(200);
  }, 30_000);
});
