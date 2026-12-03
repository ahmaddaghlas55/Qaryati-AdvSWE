import { createHash, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { AppUser, PrismaClient } from '@prisma/client';
import request from 'supertest';

import { assertTestDatabase, configureTestEnvironment } from './database';
import { seedPublicApiFixtures } from './fixtures';

describe('proposal review and audit HTTP lifecycle', () => {
  const createdVillages: { slug: string; createdBy: bigint }[] = [];
  const createdRefreshTokens: { userId: bigint; tokenHash: string }[] = [];
  const password = 'integration-only-password';
  let contributor!: AppUser;
  let verifier!: AppUser;
  let prisma: PrismaClient;
  let disconnect: () => Promise<void>;
  let api: ReturnType<typeof request>;

  beforeAll(async () => {
    configureTestEnvironment();
    const [{ disconnectPrisma, prisma: sharedPrisma }, { createApp }, { createContainer }] =
      await Promise.all([
        import('../../src/shared/db/prisma'),
        import('../../src/app'), import('../../src/container'),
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

    api = request(createApp(createContainer()));
  }, 30_000);

  afterEach(async () => {
    if (createdVillages.length === 0 && createdRefreshTokens.length === 0) return;

    try {
      await prisma.$transaction(async (tx) => {
        if (createdRefreshTokens.length > 0) {
          await tx.refreshToken.deleteMany({ where: { OR: createdRefreshTokens } });
        }

        if (createdVillages.length > 0) {
          await tx.village.deleteMany({ where: { OR: createdVillages } });
        }
      });
    } catch (error) {
      throw new Error('Could not clean up lifecycle test villages and refresh tokens', {
        cause: error,
      });
    }

    createdVillages.length = 0;
    createdRefreshTokens.length = 0;
  });

  afterAll(async () => {
    await disconnect?.();
  });

  async function login(user: AppUser): Promise<string> {
    const response = await api
      .post('/api/v1/auth/login')
      .send({ email: user.email, password });
    const session = response.body?.data;
    if (typeof session?.refreshToken === 'string') {
      createdRefreshTokens.push({
        userId: user.id,
        tokenHash: createHash('sha256').update(session.refreshToken).digest('hex'),
      });
    }
    if (
      response.status !== 200
      || typeof session?.accessToken !== 'string'
      || typeof session?.refreshToken !== 'string'
    ) {
      throw new Error(`Lifecycle login did not return a session (HTTP ${response.status})`);
    }
    return session.accessToken;
  }

  it('returns validation errors instead of throwing on malformed review and audit IDs', async () => {
    const token = await login(verifier);
    for (const id of ['invalid', '9223372036854775808']) {
      await api.post('/api/v1/villages/' + id + '/review')
        .set('Authorization', 'Bearer ' + token)
        .send({ decision: 'verified' })
        .expect(400);
      await api.get('/api/v1/audit-log').query({ entityId: id, actorId: id })
        .set('Authorization', 'Bearer ' + token)
        .expect(400);
    }
  });

  it('submits, independently reviews, audits, removes, and restores a village', async () => {
    const suffix = randomUUID();
    const contributorToken = await login(contributor);
    const verifierToken = await login(verifier);
    const villageSlug = `http-lifecycle-${suffix}`;
    const unauthorizedSlug = `unauthorized-${suffix}`;
    const selfReviewSlug = `self-review-${suffix}`;
    createdVillages.push(
      { slug: villageSlug, createdBy: contributor.id },
      { slug: selfReviewSlug, createdBy: verifier.id },
      { slug: unauthorizedSlug, createdBy: contributor.id },
      { slug: unauthorizedSlug, createdBy: verifier.id },
    );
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
