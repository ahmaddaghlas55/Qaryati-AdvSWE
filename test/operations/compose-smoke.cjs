const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'qaryati-compose-smoke-'));
const envFile = path.join(scratch, 'smoke.env');
const override = path.join(scratch, 'isolated.yml');
const failedMigration = path.join(scratch, 'fail-migration.yml');
const project = 'qaryati-smoke-' + randomUUID().slice(0, 12);
const dbPassword = randomBytes(24).toString('hex');
const jwtSecret = randomBytes(32).toString('hex');
const adminPassword = randomBytes(24).toString('hex');
const email = 'smoke-admin@example.test';
const origin = 'https://frontend.example.test';
const outcomes = {};

function docker(args, options = {}) {
  const result = spawnSync('docker', args, {
    cwd: root, encoding: 'utf8', timeout: 180_000, ...options,
  });
  if (result.error) throw new Error('Docker did not finish: ' + args[0]);
  return result;
}

function compose(name, args, extra = []) {
  return docker(['compose', '--env-file', envFile, '-p', name,
    '-f', 'docker-compose.yml', '-f', override, ...extra, ...args], {
    env: { ...process.env, QARYATI_ENV_FILE: envFile, DB_PASSWORD: dbPassword },
  });
}

function successful(result, label) {
  // Never print Docker output that might contain interpolated environment values.
  if (result.status !== 0) throw new Error(label + ' exited ' + result.status);
  return result.stdout;
}

async function reservePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function main() {
  const port = await reservePort();
  const settings = {
    NODE_ENV: 'production', PORT: '3000', DB_PASSWORD: dbPassword,
    DATABASE_URL: 'postgresql://qaryati:' + dbPassword + '@127.0.0.1:1/qaryati',
    JWT_SECRET: jwtSecret, JWT_ACCESS_TTL: '15m', JWT_REFRESH_TTL: '7d',
    CORS_ORIGINS: origin, RATE_LIMIT_WINDOW_MS: '60000', RATE_LIMIT_MAX: '100',
    AUTH_RATE_LIMIT_MAX: '10', LOG_LEVEL: 'info', GEOCODING_PROVIDER: 'nominatim',
    GEOCODING_BASE_URL: 'http://127.0.0.1:1', GEOCODING_USER_AGENT: 'qaryati-smoke',
    GEOCODING_TIMEOUT_MS: '4000', CACHE_TTL_SECONDS: '300',
    ADMIN_BOOTSTRAP_EMAIL: email, ADMIN_BOOTSTRAP_PASSWORD: adminPassword,
  };
  fs.writeFileSync(envFile, Object.entries(settings).map(([key, value]) => key + '=' + value).join('\n') + '\n',
    { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(override, [
    'services:', '  db:', '    ports: !reset []', '    volumes: !reset []',
    '    tmpfs:', '      - /var/lib/postgresql/data', '  api:', '    ports: !override',
    '      - "127.0.0.1:' + port + ':3000"', '',
  ].join('\n'), { flag: 'wx' });
  fs.writeFileSync(failedMigration, [
    'services:', '  migrate:', '    command: ["node", "-e", "process.exit(19)"]', '',
  ].join('\n'), { flag: 'wx' });
  const bad = project + '-bad-migration';
  const expectStatus = async (pathname, status, init) => {
    const response = await fetch('http://127.0.0.1:' + port + pathname,
      { ...init, signal: AbortSignal.timeout(20_000) });
    assert.equal(response.status, status, pathname);
    return response;
  };
  const login = '/api/v1/auth/login';
  const post = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

  try {
    successful(compose(project, ['config', '--quiet']), 'Compose configuration');
    successful(compose(project, ['up', '--build', '--wait', '--wait-timeout', '65']), 'Production-like Compose');
    const state = successful(compose(project, ['ps', '-a', '--format', 'json']), 'Compose services')
      .trim().split('\n').map((line) => JSON.parse(line)).flat();
    assert.ok(state.some((service) => service.Service === 'migrate' && service.State === 'exited' && service.ExitCode === 0));
    assert.ok(state.some((service) => service.Service === 'api' && service.Health === 'healthy'));
    outcomes.compose = 'healthy; migration exit 0';
    await expectStatus('/health', 200);
    await expectStatus('/ready', 200);
    await expectStatus('/api/v1/villages', 200);
    const allowed = await expectStatus('/api/v1/villages', 200, { headers: { Origin: origin } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), origin);
    const denied = await expectStatus('/api/v1/villages', 200, { headers: { Origin: 'https://other.example.test' } });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    const preflight = await expectStatus('/api/v1/auth/me', 204, { method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'Authorization' } });
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    await expectStatus('/api/v1/auth/me', 401);
    const response = await expectStatus(login, 200, post(JSON.stringify({ email, password: adminPassword })));
    const { accessToken, refreshToken, user } = (await response.json()).data;
    assert.equal(user.role, 'admin');
    const trace = randomUUID();
    const me = await expectStatus('/api/v1/auth/me', 200, { headers: {
      Authorization: 'Bearer ' + accessToken, 'X-Request-Id': trace,
    } });
    assert.equal(me.headers.get('x-request-id'), trace);
    const sent = await expectStatus(login, 400, post('{"password":"' + adminPassword + '",'));
    assert.equal((await sent.json()).error.code, 'VALIDATION_ERROR');
    await expectStatus('/api/v1/villages?secret=' + adminPassword, 200);
    for (let index = 0; index < 7; index++) {
      await expectStatus(login, 401, post(JSON.stringify({ email, password: 'incorrect' })));
    }
    await expectStatus(login, 429, post(JSON.stringify({ email, password: 'incorrect' })));
    const logs = successful(compose(project, ['logs', '--no-color', 'api']), 'API log collection');
    for (const value of [accessToken, refreshToken, adminPassword, dbPassword, jwtSecret]) {
      assert.ok(!logs.includes(value), 'A generated sensitive value was logged');
    }
    assert.ok(logs.includes(trace), 'Request ID is absent from HTTP completion logs');
    outcomes.http = 'health/readiness/public/auth/401/CORS/preflight/400/429/redaction/correlation passed';

    successful(compose(project, ['stop', 'db']), 'Stop disposable dependency');
    await expectStatus('/ready', 500);
    await expectStatus('/health', 200);
    outcomes.databaseFailure = 'readiness 500; liveness 200';

    const apiImage = project + '-api';
    const badSecret = docker(['run', '--rm', '--network', 'none', '--env-file', envFile,
      '-e', 'JWT_SECRET=change_me_to_a_long_random_string_at_least_32_chars', apiImage]);
    assert.equal(badSecret.status, 1);
    assert.match(badSecret.stderr, /Invalid environment configuration: JWT_SECRET/);
    const unreachable = docker(['run', '--rm', '--network', 'none', '--env-file', envFile, apiImage]);
    assert.equal(unreachable.status, 1);
    assert.ok(!unreachable.stdout.includes(dbPassword) && !unreachable.stderr.includes(dbPassword));
    outcomes.invalidStartup = 'placeholder JWT and unavailable database both exit 1';

    successful(compose(project, ['stop', 'api']), 'Free the smoke loopback port');
    const failureOverride = ['-f', failedMigration];
    const failed = compose(bad, ['up', '--build', '--wait', '--wait-timeout', '40'], failureOverride);
    assert.equal(failed.status, 1);
    const badState = successful(compose(bad, ['ps', '-a', '--format', 'json'], failureOverride), 'Failed migration services')
      .trim().split('\n').map((line) => JSON.parse(line)).flat();
    assert.ok(badState.some((service) => service.Service === 'migrate' && service.ExitCode === 19));
    assert.ok(!badState.some((service) => service.Service === 'api' && service.State === 'running'));
    outcomes.failedMigration = 'migration exit 19; API did not start';
  } finally {
    for (const [name, extra] of [[project, []], [bad, ['-f', failedMigration]]]) {
      successful(compose(name, ['down', '--timeout', '5'], extra), 'Dispose own Compose project');
    }
  }
}

main().then(() => console.log(JSON.stringify(outcomes, null, 2))).catch((error) => {
  console.error('Production-like smoke failed:', error.message);
  console.error(JSON.stringify(outcomes));
  process.exitCode = 1;
}).finally(() => {
  for (const file of [envFile, override, failedMigration]) if (fs.existsSync(file)) fs.unlinkSync(file);
  fs.rmdirSync(scratch);
});
