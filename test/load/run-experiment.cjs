const { createHash, randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [label, apiImage, first = '1', repetitions = '3'] = process.argv.slice(2);
if (!/^(baseline|optimized|probe|update|read-before|read-after|search-profile)$/.test(label ?? '') || !apiImage
  || !/^[1-9]\d*$/.test(first) || !/^[1-9]\d*$/.test(repetitions)) {
  throw new Error('Usage: node test/load/run-experiment.cjs baseline|optimized|probe|update|read-before|read-after|search-profile API_IMAGE [FIRST_RUN] [RUN_COUNT]');
}

const root = path.resolve(__dirname, '../..');
const searchProfileOnly = label === 'search-profile';
const updatesOnly = label === 'update';
const readsOnly = label === 'read-before' || label === 'read-after';
let readThresholdFailed = false;
const results = path.join(__dirname, 'results', updatesOnly || readsOnly || searchProfileOnly ? 'final-completion' : 'phase3');
const postgresImage = 'postgres:17-alpine';
const k6Image = 'grafana/k6:1.0.0';
const measuredVus = 20;
const measuredDuration = '20s';
const syntheticVillages = 15000;
const trendStats = 'avg,med,p(90),p(95),p(99),max';
fs.mkdirSync(results, { recursive: true });

function command(binary, args, options = {}) {
  const result = spawnSync(binary, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(binary + ' ' + args[0] + ' failed: ' + (result.stderr || result.error || result.status));
  }
  return result.stdout.trim();
}

const docker = (args, options) => command('docker', args, options);
const git = (args) => command('git', args);
function mount(source, target, readonly = true) {
  return ['--mount', 'type=bind,source=' + source + ',target=' + target + (readonly ? ',readonly' : '')];
}

function json(name, output) {
  fs.writeFileSync(path.join(results, name + '.json'), JSON.stringify(output, null, 2) + '\n', { flag: 'wx' });
}

function waitFor(args, name) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (spawnSync('docker', args, { stdio: 'ignore' }).status === 0) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
  }
  throw new Error(name + ' did not become ready');
}

function version(image, args) {
  return docker(['run', '--rm', '--network', 'none', image, ...args]);
}

const hash = (file) => createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
const files = [
  'test/load/villages.k6.js', 'test/load/submissions.k6.js', 'test/load/summary.js',
  'test/load/server.ts', 'test/load/dataset.sql', 'test/load/profile.cjs',
  'test/load/run-experiment.cjs', 'test/load/reporting-probe.k6.js',
  'src/modules/villages/villages.prisma-repository.ts', 'package-lock.json',
  'test/integration/proposal-review-lifecycle.spec.ts',
];
if (readsOnly && label === 'read-after') {
  const lineage = 'src/shared/db/village-lineage.ts';
  files.push(lineage);
}
if (searchProfileOnly) files.push('test/load/search-profile.cjs');
if (updatesOnly) files.push(
  'test/load/updates.k6.js', 'src/modules/submissions/submissions.prisma-repository.ts',
  'src/modules/submissions/submissions.service.ts', 'src/modules/auth/auth.prisma-repository.ts',
);
const firstArtifact = label === 'probe' ? 'reporting-probe-runtime' : label + '-' + first + '-metadata';
if (fs.existsSync(path.join(results, firstArtifact + '.json'))) {
  throw new Error('Refusing to overwrite evidence: ' + firstArtifact);
}

function experiment(runNumber) {
  const run = label + '-' + runNumber;
  const resource = 'qaryati-phase3-' + randomUUID().slice(0, 12);
  const db = resource + '-pg';
  const api = resource + '-api';
  const pool = ['--network', 'container:' + db];
  const tag = ['--label', 'qaryati.phase3.run=' + resource];
  const password = randomUUID();
  const env = {
    ...process.env,
    POSTGRES_PASSWORD: password,
    TEST_DATABASE_URL: 'postgresql://qaryati_test:' + password + '@127.0.0.1:55434/qaryati_test',
  };
  let dbCreated = false;
  let apiCreated = false;
  const attachments = [
    ...mount(__dirname, '/app/test/load'),
    ...mount(path.join(root, 'test/integration'), '/app/test/integration'),
  ];

  function psql(sql) {
    return docker(['exec', '-i', db, 'psql', '-XqAt', '-p', '55434', '-U', 'qaryati_test',
      '-d', 'qaryati_test', '-v', 'ON_ERROR_STOP=1'], { input: sql + '\n' });
  }

  function counters() {
    return JSON.parse(psql("SELECT json_build_object(" +
      "'villages', (SELECT count(*) FROM villages), " +
      "'villageNames', (SELECT count(*) FROM village_names), " +
      "'publicVillages', (SELECT count(*) FROM villages v JOIN governorates g ON g.id=v.governorate_id WHERE v.status='verified' AND v.deleted_at IS NULL), " +
      "'publicByGovernorate', (SELECT json_object_agg(slug,n) FROM (SELECT g.slug,count(*) n FROM villages v JOIN governorates g ON g.id=v.governorate_id WHERE v.status='verified' AND v.deleted_at IS NULL GROUP BY g.slug ORDER BY g.slug) q), " +
      "'warmupProposals', (SELECT count(*) FROM villages WHERE slug LIKE 'load-warmup-%' AND status='proposed'), " +
      "'measuredProposals', (SELECT count(*) FROM villages WHERE slug LIKE 'load-measured-%' AND status='proposed'), " +
      "'proposalAudits', (SELECT count(*) FROM audit_log WHERE action='submission.created'), " +
      "'measuredProposalAudits', (SELECT count(*) FROM audit_log a JOIN villages v ON a.entity_id=v.id WHERE a.action='submission.created' AND v.slug LIKE 'load-measured-%'), " +
      "'auditTriggers', (SELECT json_object_agg(tgname,tgenabled) FROM pg_trigger WHERE tgrelid='audit_log'::regclass AND NOT tgisinternal));"));
  }

  function reconcileUpdates(stage, vus, successfulRequests) {
    const state = JSON.parse(psql(`
      WITH drafts AS (
        SELECT v.* FROM villages v JOIN app_users u ON u.id = v.created_by
        WHERE slug LIKE 'update-${stage}-%' AND u.email = 'benchmark@example.test'
      ), audited AS (
        SELECT a.* FROM audit_log a JOIN drafts d ON a.entity_id = d.id
        WHERE a.entity_type = 'village'
      )
      SELECT json_build_object(
        'drafts', (SELECT count(*) FROM drafts),
        'distinctDrafts', (SELECT count(DISTINCT slug) FROM drafts),
        'pendingWithSource', (SELECT count(*) FROM drafts
          WHERE status = 'proposed' AND supersedes_id IS NULL
            AND source_id = 900001 AND deleted_at IS NULL),
        'created', (SELECT count(*) FROM audited WHERE action = 'submission.created'),
        'updated', (SELECT count(*) FROM audited WHERE action = 'submission.updated'),
        'validAudits', (SELECT count(*) FROM audited a JOIN drafts d ON d.id = a.entity_id
          WHERE a.action = 'submission.updated' AND a.actor_id = d.created_by
            AND a.new_value->>'status' = 'proposed' AND a.new_value->>'sourceId' = '900001'
            AND a.new_value->'data'->>'overview' LIKE 'update-${stage}-%'),
        'distinctUpdates', (SELECT count(DISTINCT new_value->'data'->>'overview')
          FROM audited WHERE action = 'submission.updated'),
        'latestConsistent', (SELECT count(*) FROM drafts d WHERE d.overview = (
          SELECT a.new_value->'data'->>'overview' FROM audited a
          WHERE a.entity_id = d.id AND a.action = 'submission.updated' ORDER BY a.id DESC LIMIT 1
        ))
      );
    `));
    if (state.drafts !== vus || state.distinctDrafts !== vus || state.pendingWithSource !== vus
      || state.created !== vus || state.updated !== successfulRequests
      || state.validAudits !== successfulRequests || state.distinctUpdates !== successfulRequests
      || state.latestConsistent !== vus) {
      throw new Error('Authenticated update reconciliation failed: ' + JSON.stringify(state));
    }
    return state;
  }

  function stats() {
    return JSON.parse(psql("SELECT coalesce(json_agg(s),'[]'::json) FROM (SELECT query,calls," +
      "total_exec_time,mean_exec_time,shared_blks_hit,shared_blks_read,temp_blks_written " +
      "FROM pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database()) " +
      "ORDER BY total_exec_time DESC LIMIT 20) s;"));
  }

  function k6(script, args) {
    const processResult = spawnSync('docker', ['run', '--rm', ...tag, ...pool,
      '--user', '0:0', ...mount(__dirname, '/scripts'), ...mount(results, '/out', false), k6Image,
      'run', '--quiet', '--no-color', '--summary-trend-stats=' + trendStats, ...args,
      '/scripts/' + script], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    return {
      status: processResult.status, signal: processResult.signal,
      stdout: processResult.stdout?.trim(), stderr: processResult.stderr?.trim(),
      ...(processResult.error ? { startError: processResult.error.message } : {}),
    };
  }

  function measure(scenario, warmup) {
    const stage = warmup ? 'warmup' : 'measured';
    const base = run + '-' + scenario + '-' + stage;
    const summaryName = base + '-runtime.json';
    if (fs.existsSync(path.join(results, summaryName))) throw new Error('Runtime summary already exists');
    const initialDataset = counters();
    const startedAt = new Date().toISOString();
    const scenarioScripts = { read: 'villages.k6.js', write: 'submissions.k6.js', update: 'updates.k6.js' };
    const processResult = k6(scenarioScripts[scenario], [
      '-e', 'BENCH_ADDED_VILLAGES=' + syntheticVillages,
      '-e', 'BENCH_VUS=' + measuredVus, '-e', 'BENCH_DURATION=' + measuredDuration,
      '-e', 'BENCH_WARMUP=' + Number(warmup), '-e', 'SUMMARY_PATH=/out/' + summaryName,
    ]);
    const finishedAt = new Date().toISOString();
    const summaryFile = path.join(results, summaryName);
    const summary = fs.existsSync(summaryFile) ? JSON.parse(fs.readFileSync(summaryFile, 'utf8')) : null;
    const finalDataset = counters();
    const dbStats = warmup ? undefined : stats();
    json(base + '-process', { startedAt, finishedAt, ...processResult, initialDataset, finalDataset, dbStats });
    console.log(base + ' exit=' + processResult.status + ' requests=' + (summary?.workload.requests ?? 0));
    if (!summary || ![0, 99].includes(processResult.status)) throw new Error('Benchmark did not finish: ' + base);
    const { requests, failedRequests, successfulRequests, thresholds } = summary.workload;
    const checks = Object.values(summary.checks);
    const thresholdResults = [summary.workload, ...Object.values(summary.routes)]
      .flatMap((metric) => Object.values(metric.thresholds).flatMap(Object.values));
    if (requests !== failedRequests + successfulRequests
      || checks.reduce((total, check) => total + check.passes + check.fails, 0) !== requests
      || (processResult.status === 0) !== thresholdResults.every((threshold) => threshold.ok)
      || Object.keys(thresholds.latency).length === 0) {
      throw new Error('Inconsistent request, check or threshold evidence: ' + base);
    }
    if (scenario === 'write') {
      const inserted = warmup ? finalDataset.warmupProposals : finalDataset.measuredProposals;
      const auditDelta = finalDataset.proposalAudits - initialDataset.proposalAudits;
      if (inserted !== successfulRequests || auditDelta !== inserted
        || (!warmup && finalDataset.measuredProposalAudits !== inserted)) {
        throw new Error('Expected exactly one new proposal and audit row per successful write: ' + base);
      }
    }
    if (readsOnly && checks.some((check) => check.fails !== 0)) {
      throw new Error('A read response contract check failed: ' + base);
    }
    if (readsOnly && processResult.status !== 0) readThresholdFailed = true;
    if (scenario === 'update') {
      const state = reconcileUpdates(stage, warmup ? 6 : measuredVus, successfulRequests);
      json(base + '-reconciliation', state);
      if (processResult.status !== 0 || checks.some((check) => check.fails !== 0)
        || initialDataset.publicVillages !== finalDataset.publicVillages) {
        throw new Error('An update threshold, schema check or public-state invariant failed: ' + base);
      }
    }
    if (warmup && (failedRequests !== 0 || requests !== (scenario === 'read' ? 120 : 30))) {
      throw new Error('Warm-up did not establish the expected initial state: ' + base);
    }
  }

  try {
    docker(['run', '-d', ...tag, '--name', db, '--network', 'none', '--tmpfs', '/var/lib/postgresql/data',
      '--shm-size', '256m', '-e', 'POSTGRES_DB=qaryati_test', '-e', 'POSTGRES_USER=qaryati_test',
      '-e', 'POSTGRES_PASSWORD', postgresImage, '-p', '55434', '-c', 'shared_preload_libraries=pg_stat_statements'], { env });
    dbCreated = true;
    waitFor(['exec', db, 'pg_isready', '-h', '127.0.0.1', '-p', '55434', '-d', 'qaryati_test'], db);
    const isolation = docker(['inspect', '--format', '{{.HostConfig.NetworkMode}}|{{json .HostConfig.Tmpfs}}', db]);
    const identity = psql('SELECT current_database(), current_user, current_schema(), current_setting(\'port\');');
    if (isolation !== 'none|{"/var/lib/postgresql/data":""}'
      || identity !== 'qaryati_test|qaryati_test|public|55434') throw new Error('Benchmark database isolation check failed');
    psql('CREATE EXTENSION pg_stat_statements;');
    docker(['run', '--rm', ...tag, ...pool, ...attachments, '-e', 'TEST_DATABASE_URL', apiImage,
      'node', '-r', 'ts-node/register', 'test/integration/database.ts', 'deploy'], { env });
    docker(['run', '-d', ...tag, ...pool, '--name', api, ...attachments, '-e', 'TEST_DATABASE_URL', apiImage,
      'node', '-r', 'ts-node/register', 'test/load/server.ts'], { env });
    apiCreated = true;
    waitFor(['exec', api, 'node', '-e',
      "fetch('http://127.0.0.1:53000/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], api);
    if (label === 'probe') {
      const result = k6('reporting-probe.k6.js', ['--summary-export=/out/reporting-probe-legacy.json']);
      json('reporting-probe-process', { ...result, version: version(k6Image, ['version']) });
      if (result.status !== 99) throw new Error('Expected k6 threshold failure in reporting probe');
      return;
    }
    psql(fs.readFileSync(path.join(__dirname, 'dataset.sql'), 'utf8'));
    const initialDataset = counters();
    if (initialDataset.publicVillages !== 1000 + syntheticVillages || initialDataset.villageNames !== 37410
      || initialDataset.proposalAudits !== 0 || initialDataset.auditTriggers.audit_no_update_delete !== 'O'
      || initialDataset.auditTriggers.audit_no_truncate !== 'O') {
      throw new Error('Unexpected initial data or audit protections');
    }
    const imageSourceSha256 = JSON.parse(docker(['exec', api, 'node', '-e',
        "const fs=require('node:fs'), crypto=require('node:crypto'); console.log(JSON.stringify(Object.fromEntries(process.argv.slice(1).map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]))));",
        ...files.filter((file) => file.startsWith('src/') || file === 'package-lock.json'),
      ]));
    json(run + '-metadata', {
      revision: git(['rev-parse', 'HEAD']),
      workingTree: git(['status', '--short', '--untracked-files=no']),
      checkoutHashesReferToImageSource: Object.entries(imageSourceSha256)
        .every(([file, digest]) => hash(file) === digest),
      imageSourceSha256,
      imageMigrationSha256: JSON.parse(docker(['exec', api, 'node', '-e',
        "const fs=require('node:fs'), crypto=require('node:crypto'); console.log(JSON.stringify(Object.fromEntries(fs.readdirSync('prisma/migrations',{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>{const file='prisma/migrations/'+entry.name+'/migration.sql';return [entry.name,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]}))));",
      ])),
      sourceAndScriptSha256: Object.fromEntries(files.map((file) => [file, hash(file)])),
      images: Object.fromEntries([postgresImage, k6Image, apiImage].map((image) =>
        [image, docker(['image', 'inspect', '--format', '{{.Id}}', image])])),
      windows: { version: os.version(), release: os.release(), cpu: os.cpus()[0].model,
        logicalCpus: os.cpus().length, memoryBytes: os.totalmem() },
      docker: docker(['info', '--format', '{{.ServerVersion}} {{.OperatingSystem}} CPUs={{.NCPU}} RAM={{.MemTotal}}']),
      node: docker(['exec', api, 'node', '--version']),
      database: { identity, isolation, version: psql('SHOW server_version;'),
        sharedBuffers: psql('SHOW shared_buffers;'), workMem: psql('SHOW work_mem;') },
      k6: version(k6Image, ['version']),
      config: { measuredVus, measuredDuration, warmupVus: 6, warmupIterationsPerVu: 5,
        logging: 'silent', benchmarkRateLimitPerWindow: 100000, authRateLimitPerWindow: 10,
        rateLimitWindowMs: 60000, accessTtl: '15m', geocoding: 'disabled via unreachable loopback' },
      initialDataset,
    });

    if (updatesOnly) {
      measure('update', true);
      psql('SELECT pg_stat_statements_reset();');
      measure('update', false);
      return;
    }
    if (searchProfileOnly) {
      const { searchProbe } = require('./search-profile.cjs');
      searchProbe(psql, JSON.parse(docker(['exec', api, 'node', 'test/load/profile.cjs'])), run);
      return;
    }
    measure('read', true);
    json(run + '-plans', JSON.parse(docker(['exec', api, 'node', 'test/load/profile.cjs'])));
    psql('SELECT pg_stat_statements_reset();');
    measure('read', false);
    if (readsOnly) return;
    measure('write', true);
    psql('SELECT pg_stat_statements_reset();');
    measure('write', false);
  } finally {
    if (apiCreated) docker(['rm', '-f', api]);
    if (dbCreated) docker(['rm', '-f', db]);
  }
}

for (let run = Number(first); run < Number(first) + (label === 'probe' ? 1 : Number(repetitions)); run++) {
  experiment(run);
}
if (readThresholdFailed) process.exitCode = 1;
