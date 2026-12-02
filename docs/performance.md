# Performance testing

## Historical baseline: 2026-11-30 (threshold status inconclusive)

These are historical baseline measurements on commit `7fa246c` using the
isolated `qaryati_test` PostgreSQL database and synthetic fixtures. They are
**not** a before/after optimization comparison. The raw k6 exports do not
support an unqualified pass claim: the latency and failure thresholds are
recorded as `false`, while the failure metric reports a zero rate alongside
all requests counted as failures and zero passes. The previously recorded
green CLI summary is not retained as machine-readable output, so the exact
threshold outcome is inconclusive. Treat latency values below as historical
observations only, not verified threshold passes. No production query,
cache, or index change was made.

### Environment and data

- Windows 10 Pro build 19045; Intel Core i5-12500H, 16 logical processors,
  16,474,168 KiB visible memory.
- API process: Node.js `v24.13.1` on the host. Docker Desktop Engine `29.9.2`,
  Compose `v5.6.1`; PostgreSQL 17 Alpine in a tmpfs-backed test container;
  k6 `1.0.0` in its pinned Docker image.
- Database: the guarded `qaryati_test` database at `127.0.0.1:55434`;
  migrations applied; 1,000 verified public fixture villages, 1,010 fixture
  names, three governorates, and three sources before the write run.
- Both scenarios: 50 constant VUs for five minutes, p95 under 500 ms and
  failure rate under 1%. The general rate limit was overridden to `100000`
  only in the benchmark server process; authentication remained at 10/minute.
  Geocoding was pointed at loopback and neither workload calls Nominatim.
- Read workload: listing, detail, and governorate-filtered listing with the
  same request distribution in `test/load/villages.k6.js`.
- Write workload: authenticated `POST /api/v1/villages` proposals with unique
  per-VU/per-iteration slugs in `test/load/submissions.k6.js`. Login is done
  once during k6 setup; the access token is not logged or tagged. The test DB
  is disposable and was recreated before fixture seeding.

### Commands

After starting the isolated integration service, deploying migrations, and
setting `TEST_DATABASE_URL` only to its documented test address:

```powershell
npm run build
$env:TEST_DATABASE_URL='postgresql://qaryati_test:qaryati_test_only@127.0.0.1:55434/qaryati_test'
node -r ts-node/register test/load/server.ts
```

In a second shell, the measured read command was:

```powershell
docker run --rm --mount "type=bind,source=$((Resolve-Path test/load).Path),target=/scripts" grafana/k6:1.0.0 run --summary-export=/scripts/results/read-20261130.json --summary-trend-stats 'avg,p(95),p(99),max' -e BASE_URL=http://host.docker.internal:53000 /scripts/villages.k6.js
```

The authenticated write command used the same options and server with
`/scripts/submissions.k6.js` and exported to
`/scripts/results/write-20261130.json`. The write run created 93,306 proposed
rows; recreate only the tmpfs-backed integration service before another
measurement to restore the initial fixture state. Do not use the development
Compose project, `down -v`, or `prisma migrate reset`.

### Results

The JSON exports are retained at
[read-20261130.json](../test/load/results/read-20261130.json) and
[write-20261130.json](../test/load/results/write-20261130.json). The write
export's `setup_data` token field was removed after the run; raw credentials
are not retained. Both exports mark the duration threshold `false`. The
failure metric's `value` is zero, but its threshold is also `false`, with
`fails` equal to the full request count and `passes` equal to zero. This
conflict cannot be resolved from the committed artifacts. The following
table reports the exported latency values without asserting a threshold pass.

| Workload | Requests | Throughput | Mean latency | P95 latency | P99 latency | Exported HTTP failure metric | Checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public reads | 43,114 | 143.27 req/s | 14.52 ms | 29.42 ms | 94.64 ms | `value: 0`; threshold false, counters contradictory | 43,113 passed, 0 failed |
| Authenticated proposals | 93,307 | 310.64 req/s | 160.34 ms | 219.01 ms | 299.08 ms | `value: 0`; threshold false, counters contradictory | 93,306 passed, 0 failed |

The read route p95s were 20.36 ms (detail), 30.33 ms (governorate filter),
and 32.56 ms (list). The write maximum was 531.53 ms; its p95 remained below
the 500 ms objective by the numeric latency values. Checks show the expected
response for every measured request, but the committed HTTP failure threshold
fields are contradictory and cannot establish a valid threshold pass.

### Bottleneck evidence and disposition

After both workload runs, a read-only `EXPLAIN (ANALYZE, BUFFERS)` for the
unfiltered list at `OFFSET 980 LIMIT 20` completed in 3.215 ms with
shared-buffer hits. The database then contained 1,000 verified public fixture
villages and 93,308 proposed rows from the write run; the query filtered to
verified, non-deleted rows. It used the `villages_status_idx` index, scanned
roughly 1,010 candidate name rows, aggregated and sorted 1,000 public villages,
then returned 20. The measured HTTP list p95 was 32.56 ms. This establishes
aggregation/sort work but does not show it dominates request latency or is a
material bottleneck at this dataset size. No optimization or after run is
claimed.

| Comparison | Baseline | Optimized | Change |
| --- | ---: | ---: | ---: |
| Read mean / p95 / throughput / failures | 14.52 ms / 29.42 ms / 143.27 req/s / inconsistent export | Not measured | Not available |
| Write mean / p95 / throughput / failures | 160.34 ms / 219.01 ms / 310.64 req/s / inconsistent export | Not measured | Not available |

The query plan establishes aggregation/sort work, not a material bottleneck.
No optimization is justified by retained evidence, so no before/after
comparison is claimed. A new measurement must first reproduce the same dataset
and yield internally consistent k6 threshold evidence before it can serve as
a comparison baseline.

## Historical baseline: 2026-11-29

The repository previously recorded two read-only runs on identical service
code. Their raw k6 exports and exact source commit were not preserved, so these
summaries are historical context only, not a graded optimization comparison.

The benchmark uses 50 constant virtual users for five minutes. Each iteration sends a paginated village listing, a village detail request and a governorate-filtered list ordered by `updatedAt DESC`, followed by a one-second pause. It rotates over 50 list pages, 1,000 fixture village slugs and five pages in each of two governorates. The thresholds apply both overall and per route, with p95 below 500 ms and HTTP failure rate below 1%.

## Historical reproduction details

Follow the [integration setup](../README.md#tests) through migration deployment and keep the test PostgreSQL service running. Build and start the local benchmark API in that shell.

```sh
npm run build
node -r ts-node/register test/load/server.ts
```

The server seeds the shared public API fixtures, adds one test-only contributor, raises the general rate limit to `100000` **for this isolated benchmark process only**, then runs the built application on port `53000`. Production rate limits are unchanged. The dataset contains 1,000 public villages, six hidden or soft-deleted villages, three governorates, three sources, and 1,010 village names. The benchmark sets the geocoding base URL to loopback and makes no external requests.

After `GET http://127.0.0.1:53000/ready` returns `200`, run k6 in a second shell from the repository root.

```sh
k6 run --summary-trend-stats 'avg,p(95),p(99),max' test/load/villages.k6.js
```

The authenticated write workload creates unique proposed villages through
`POST /api/v1/villages`; login is performed once in k6 setup and access tokens
are neither printed nor included in request tags. Run it only against the
isolated `qaryati_test` database:

```sh
k6 run --summary-trend-stats 'avg,p(95),p(99),max' test/load/submissions.k6.js
```

With Docker Desktop, use the pinned k6 image and its host address.

```sh
docker run --rm --mount "type=bind,source=$(pwd)/test/load,target=/scripts,readonly" grafana/k6:1.0.0 run --summary-trend-stats 'avg,p(95),p(99),max' -e BASE_URL=http://host.docker.internal:53000 /scripts/villages.k6.js
```

For writes, use the same command with `/scripts/submissions.k6.js` as the final
argument. The write workload changes database state, so recreate only the
dedicated tmpfs-backed integration service before each baseline/optimized
measurement. Do not reuse the development Compose project or its named volume:

```sh
docker compose -p qaryati-load -f test/integration/compose.yml down
docker compose -p qaryati-load -f test/integration/compose.yml up -d --wait
```

Then deploy migrations to `TEST_DATABASE_URL` and repeat the seed, server, and
k6 commands above. Recreate that isolated service again before the next run to
restore the same fixture dataset and initial state. Never run `down -v` or
`prisma migrate reset`.

In PowerShell, replace `$(pwd)/test/load` with `$((Resolve-Path test/load).Path)` in the mount argument. Restart the benchmark API for each run and retain the same fixture database for a repeat. There is no separate warm-up period. k6 checks one known detail fixture during setup, which contributes one request to the overall metrics. Every timeout, connection failure or response other than HTTP 200 counts as a failure. Redirects are disabled. Stop the API after measuring, then stop the test Compose service using the command in the README.

## Measurement environment

The 2026-11-29 runs used Windows build 26200 on an Intel Core i7-12650H with 16 logical CPUs and 16 GiB RAM. The built API ran on Node.js v22.23.5 on the host. PostgreSQL 17.11 and k6 1.0.0 ran in Docker Desktop with Engine 29.9.2, 16 CPUs and approximately 7.6 GiB of memory available to Docker. The PostgreSQL data directory used the test service's temporary filesystem. Both runs used the same migrated fixture database and a fresh API process.

## Measured results

The historical report records both five-minute runs at 50 virtual users as
passing all thresholds. The raw k6 exports and exact source commit were not
preserved, so that threshold claim cannot be independently verified and is
not treated as current pass evidence.

| Run | Requests | Requests/s | Mean | p95 | p99 | HTTP failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 44,098 | 146.58 | 6.99 ms | 11.39 ms | 19.58 ms | 0 / 44,098 (0.00%) |
| Repeat | 44,092 | 146.54 | 7.22 ms | 11.29 ms | 22.29 ms | 0 / 44,092 (0.00%) |

| Route | Baseline p95 | Repeat p95 |
| --- | ---: | ---: |
| Village list | 13.38 ms | 12.34 ms |
| Village detail | 5.85 ms | 6.09 ms |
| Governorate filter | 10.43 ms | 10.51 ms |

Eight `docker stats --no-stream` samples showed PostgreSQL at 27.77–34.50% CPU and 157.6–158.4 MiB memory. k6 used 8.15–9.70% CPU and 30.41–38.44 MiB memory in those samples.

Read-only `EXPLAIN (ANALYZE, BUFFERS)` after the runs measured 0.394 ms for the unfiltered count and 2.674 ms for the unfiltered page query with `OFFSET 980 LIMIT 20`. The page query scanned the village and name tables, grouped and sorted 1,000 candidate rows, then returned 20. A representative south-governorate query at `OFFSET 80 LIMIT 20` took 2.268 ms. These are individual database samples with shared buffer hits. The unfiltered list also had the highest HTTP p95 in both runs.

The historical repeat was reported as measuring run-to-run variation on the
same service code. Its list aggregation was a candidate follow-up, not a proven
bottleneck. The 2026-11-30 latency observations and query plan do not provide
a reliable threshold verdict or an optimization comparison.

## Search workload added: 2026-12-02 (not measured)

The current `test/load/villages.k6.js` exercises four public read paths per
iteration: paginated list, detail, governorate-filtered list, and village-name
search. Setup verifies that search returns all 1,000 seeded public fixture
villages and that its first result is `fixture-village-0001`. The search route
has the same p95 and HTTP-failure thresholds as the other routes. k6's summary
now reports average, p95, p99, max, throughput, numeric targets, raw k6
threshold results, and checks.

This scenario has **not been measured** in this worktree. At audit time, the
dedicated test port `127.0.0.1:55434` was unavailable, Docker Desktop's engine
pipe was unavailable, and k6 was not installed on the host. Do not infer a
search latency or claim a read threshold pass from the older list/detail/filter
run, which did not issue search requests.

When the isolated integration service and Docker/k6 runner are available, build
and start the benchmark server as described above, then run:

```powershell
docker run --rm --mount "type=bind,source=$((Resolve-Path test/load).Path),target=/scripts" grafana/k6:1.0.0 run --summary-export=/scripts/results/read-search-YYYYMMDD.json --summary-trend-stats 'avg,p(95),p(99),max' -e BASE_URL=http://host.docker.internal:53000 /scripts/villages.k6.js
```

The authenticated-write script logs in once and posts valid village proposals.
Each iteration adds a proposal and an append-only audit row. It does not delete
those rows; repeat runs require the dedicated disposable test database to be
recreated outside the development database. The script now writes its summary
to stdout only so it cannot overwrite another run's fixed result path; use
k6's `--summary-export` to choose a unique output file.
