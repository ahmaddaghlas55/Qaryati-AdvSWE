import { createHash, randomUUID } from 'node:crypto';
import type { AppUser, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import request from 'supertest';

import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import { assertTestDatabase, configureTestEnvironment } from './database';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

describe('auth persistence against PostgreSQL', () => {
  let prisma: PrismaClient;
  let repository: AuthRepository;
  let api: ReturnType<typeof request>;
  let newApi: () => ReturnType<typeof request>;
  let disconnect: () => Promise<void>;
  let passwordHash: string;
  let user: AppUser | undefined;
  const password = randomUUID();

  beforeAll(async () => {
    configureTestEnvironment();
    const [{ prisma: client, disconnectPrisma }, { createApp }, { PrismaAuthRepository }, { createContainer }] =
      await Promise.all([
        import('../../src/shared/db/prisma'),
        import('../../src/app'),
        import('../../src/modules/auth/auth.prisma-repository'),
        import('../../src/container'),
      ]);
    prisma = client;
    disconnect = disconnectPrisma;
    await assertTestDatabase();
    repository = new PrismaAuthRepository(prisma);
    newApi = () => request(createApp(createContainer()));
    passwordHash = await bcrypt.hash(password, 4);
  }, 30_000);

  beforeEach(async () => {
    api = newApi();
    user = await prisma.appUser.create({
      data: { email: 'auth-db-' + randomUUID() + '@example.test', passwordHash, role: 'contributor' },
    });
  });

  afterEach(async () => {
    if (!user) return;
    const userId = user.id;
    await prisma.$transaction([
      prisma.refreshToken.deleteMany({ where: { userId } }),
      prisma.appUser.delete({ where: { id: userId } }),
    ]);
    user = undefined;
  });

  afterAll(async () => disconnect?.());

  function login(secret: string = password) {
    return api.post('/api/v1/auth/login').send({ email: user!.email, password: secret });
  }

  function refresh(refreshToken: string) {
    return api.post('/api/v1/auth/refresh').send({ refreshToken });
  }

  function sessions() {
    return prisma.refreshToken.findMany({ where: { userId: user!.id }, orderBy: { id: 'asc' } });
  }

  it('stores only a hashed login session with the configured expiry', async () => {
    await login('invalid password').expect(401);
    expect(await sessions()).toEqual([]);
    const beforeLogin = Date.now();
    const result = await login().expect(200);
    const { refreshToken, accessToken } = result.body.data;
    const [session] = await sessions();
    expect(session!.tokenHash).toBe(hash(refreshToken));
    expect(session!.tokenHash).not.toBe(refreshToken);
    expect(session!.userId).toBe(user!.id);
    expect(session!.revokedAt).toBeNull();
    expect(session!.expiresAt.getTime()).toBeGreaterThanOrEqual(beforeLogin + 7 * 86_400_000);
    expect(session!.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 7 * 86_400_000);
    await api.get('/api/v1/auth/me').set('Authorization', 'Bearer ' + accessToken).expect(200);
  });

  it('links the replacement atomically and revokes account sessions on repeated replay', async () => {
    const original = (await login().expect(200)).body.data.refreshToken;
    const independent = (await login().expect(200)).body.data.refreshToken;
    const rotated = (await refresh(original).expect(200)).body.data;
    const rows = await sessions();
    const previous = rows.find((row) => row.tokenHash === hash(original));
    const replacement = rows.find((row) => row.tokenHash === hash(rotated.refreshToken));
    expect(previous?.revokedAt).toEqual(jasmine.any(Date));
    expect(previous?.replacedBy).toBe(replacement?.id);
    expect(replacement?.revokedAt).toBeNull();
    await api.get('/api/v1/auth/me').set('Authorization', 'Bearer ' + rotated.accessToken).expect(200);

    await refresh(original).expect(401);
    expect((await sessions()).every((row) => row.revokedAt !== null)).toBeTrue();
    await refresh(independent).expect(401);
    await refresh(rotated.refreshToken).expect(401);
    await refresh(original).expect(401);
    expect(await sessions()).toHaveSize(3);
  });

  it('logout initially revokes only the named session and expired tokens cannot rotate', async () => {
    const loggedOut = (await login().expect(200)).body.data.refreshToken;
    const expiring = (await login().expect(200)).body.data.refreshToken;
    const result = await api.post('/api/v1/auth/logout').send({ refreshToken: loggedOut }).expect(200);
    expect(result.body.data).toEqual({ loggedOut: true });
    const rows = await sessions();
    expect(rows.find((row) => row.tokenHash === hash(loggedOut))?.revokedAt).toEqual(jasmine.any(Date));
    const expired = rows.find((row) => row.tokenHash === hash(expiring))!;
    expect(expired.revokedAt).toBeNull();
    await prisma.refreshToken.update({ where: { id: expired.id }, data: { expiresAt: new Date(0) } });
    await refresh(expiring).expect(401);
    await refresh(loggedOut).expect(401);
    expect(await sessions()).toHaveSize(2);
  });

  it('allows only one of two overlapping HTTP rotations and revokes the surviving refresh session', async () => {
    const original = (await login().expect(200)).body.data.refreshToken;
    // Force both requests to reach the database before either can claim the token.
    let unblock!: () => void;
    let notifyLocked!: () => void;
    const release = new Promise<void>((resolve) => { unblock = resolve; });
    const locked = new Promise<void>((resolve) => { notifyLocked = resolve; });
    const locker = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM refresh_tokens WHERE token_hash = ${hash(original)} FOR UPDATE`;
      notifyLocked();
      await release;
    }, { timeout: 10_000 });

    await Promise.race([locked, locker]);
    const pending = Promise.all([refresh(original), refresh(original)]);
    let blocked = 0;
    try {
      for (let attempt = 0; attempt < 40 && blocked < 2; attempt++) {
        const [state] = await prisma.$queryRaw<{ blocked: number }[]>`
          SELECT count(*)::int AS blocked
          FROM pg_stat_activity
          WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0
            AND query LIKE 'UPDATE %refresh_tokens%'
        `;
        blocked = state?.blocked ?? 0;
        if (blocked < 2) await new Promise((resolve) => setTimeout(resolve, 25));
      }
    } finally {
      unblock();
    }
    await locker;
    const responses = await pending;
    expect(blocked).toBe(2);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const winner = responses.find((response) => response.status === 200)!;
    const rows = await sessions();
    expect(rows).toHaveSize(2);
    expect(rows[0]?.replacedBy).toBe(rows[1]?.id);
    expect(rows[1]?.tokenHash).toBe(hash(winner.body.data.refreshToken));
    expect(rows.every((row) => row.revokedAt !== null)).toBeTrue();
    await refresh(winner.body.data.refreshToken).expect(401);
  }, 15_000);

  it('rolls back the claim when PostgreSQL rejects the replacement insert', async () => {
    const original = (await login().expect(200)).body.data.refreshToken;
    const invalidHash = 'f'.repeat(64);
    // Applies only in the disposable integration database, to one synthetic hash.
    await prisma.$executeRawUnsafe(
      "ALTER TABLE refresh_tokens ADD CONSTRAINT auth_test_reject_replacement CHECK (token_hash <> repeat('f', 64)) NOT VALID",
    );
    try {
      await expectAsync(repository.rotateRefreshToken(hash(original), {
        tokenHash: invalidHash, expiresAt: new Date(Date.now() + 60_000), now: new Date(),
      })).toBeRejectedWithError(/auth_test_reject_replacement/);
      const rows = await sessions();
      expect(rows).toHaveSize(1);
      expect(rows[0]?.revokedAt).toBeNull();
      expect(rows[0]?.replacedBy).toBeNull();
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE refresh_tokens DROP CONSTRAINT auth_test_reject_replacement');
    }
    await refresh(original).expect(200);
  });

  it('rechecks the current role and refuses login, access and refresh after disabling a user', async () => {
    const { accessToken, refreshToken } = (await login().expect(200)).body.data;
    const me = () => api.get('/api/v1/auth/me').set('Authorization', 'Bearer ' + accessToken);
    await api.patch('/api/v1/users/' + user!.id + '/role')
      .set('Authorization', 'Bearer ' + accessToken).send({ role: 'admin' }).expect(403);
    await prisma.appUser.update({ where: { id: user!.id }, data: { role: 'verifier' } });
    expect((await me().expect(200)).body.data.role).toBe('verifier');
    await prisma.appUser.update({ where: { id: user!.id }, data: { isActive: false } });
    await me().expect(401);
    await login().expect(401);
    await refresh(refreshToken).expect(401);
    expect(await sessions()).toHaveSize(1);
  });
});
