# Performance testing

## Search verification follow-up

The reference for this follow-up is the previously delivered feature image,
which already shared the count and page query and disabled transaction-local
JIT. A fresh full-workload run reproduced the search gate failure (search p95
595.99 ms, zero HTTP errors and failed checks). In Phase 3 the same public-name
scan found 15,600 rows and hit 745 shared buffers in about 28 ms. The more recent
reference and delivery plans show about 95 to 125 ms with those same row and
buffer counts. PostgreSQL/k6 images, Node version, Docker CPU and memory
allocation, shared buffers, and work memory matched in the compared metadata.
The plans suggest runtime scheduling or execution-speed differences, but they
do not isolate a host-side cause. The lineage-only subplan was not executed for
this dataset in those delivery search scans.

The disposable PostgreSQL probe `search-profile-3.json` replayed the combined
query with three runs per variant and pattern. Median execution for the broad
pattern was 68.73 ms with ILIKE, 52.48 ms with explicit SQL case-folding, and
40.11 ms with stored case-folding. A trigram index over the stored expressions
reduced the selective median from 24.55 to 12.71 ms, but the broad median
increased to 57.63 ms. The measured optimization should preserve wildcard
handling and inherited name visibility. The probe's temporary columns and
indexes belong to the disposable database. Run this ablation against the pre-fold
`qaryati-final-completion:delivery` image using
`node test/load/run-experiment.cjs search-profile qaryati-final-completion:delivery 4 1`.
That diagnostic image is retained so the original ILIKE statement is available.

The first production candidate used only explicit folding. Its three workload
runs still exceeded the search gate. The final migration stores the PostgreSQL
folds of `value` and `value_normalized`, and the repository compares them
with the folded bound pattern using LIKE. PostgreSQL maintains both folds on
insert and update. Status, soft-delete and lineage predicates remain in the same
query, and the page still projects names only after selecting the result window.
No trigram index was added.

### Follow-up workload results

| Run | Version | Mean ms | Aggregate p95 | Search p95 | List p95 | Detail p95 | Filter p95 | req/s | Errors | Failed checks | Exit |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | reference before restart | 115.47 | 386.42 | 596.00 | 174.27 | 116.34 | 123.36 | 52.66 | 0.00% | 0 | 99 |
| 11 | explicit fold | 138.14 | 563.87 | 708.03 | 160.46 | 141.36 | 146.43 | 49.62 | 0.00% | 0 | 99 |
| 12 | explicit fold | 137.18 | 472.85 | 582.44 | 168.79 | 147.61 | 136.62 | 49.47 | 0.00% | 0 | 99 |
| 13 | explicit fold | 122.84 | 432.86 | 711.96 | 165.42 | 104.38 | 108.73 | 52.00 | 0.00% | 0 | 99 |
| 14 | stored fold | 26.85 | 80.95 | 110.96 | 28.98 | 29.42 | 34.38 | 70.70 | 0.00% | 0 | 0 |
| 15 | stored fold | 26.82 | 78.24 | 91.03 | 22.38 | 21.81 | 22.20 | 70.68 | 0.00% | 0 | 0 |
| 16 | stored fold | 28.40 | 81.26 | 97.56 | 27.49 | 25.41 | 28.65 | 68.79 | 0.00% | 0 | 0 |
| 17 | contemporary reference | 28.89 | 91.72 | 127.86 | 30.71 | 30.14 | 30.80 | 68.49 | 0.00% | 0 | 0 |

The same 16,000 published villages, fixed warm-up, 20 VUs, 20-second measurement
interval, routes and thresholds were used. All three stored-fold runs passed.
Median search p95 was 97.56 ms. The contemporary reference also passed at
127.86 ms after Docker recovered, so comparing only against the earlier
595.99 ms reference would overstate the query change. In contemporary plans
the reference name scan took 25.27 ms and the stored-fold median scan took
8.07 ms. Both matched 15,600 names; the generated fields increased name-scan
shared-buffer hits from 745 to 1,004. The combined SQL median was 29.96 ms
versus 55.35 ms for the contemporary reference. This is local measurement,
with one fresh reference and three candidate runs.

[Machine-readable follow-up comparison](../test/load/results/final-completion/search-closure-comparison.json).

## Final completion validation

The added workload exercises the mounted
`PATCH /api/v1/submissions/villages/:id` operation. Setup logs in as a
disposable contributor and creates a sourced draft per VU. Warm-up and
measurement use disjoint draft sets. An anonymous PATCH is rejected before
the workload. Each measured PATCH sends the full pending draft fields and
checks the returned ID, pending status, source, creator, revision state and
updated text. Setup requests are excluded from workload metrics.

Each run starts a fresh PostgreSQL 17 tmpfs database in a private network
namespace with no published ports. Use the same Node 22 image, k6 1.0.0,
the existing 16,000-public-village dataset, six warm-up VUs with five
iterations each, and 20 constant measured VUs for 20 seconds. Existing
thresholds are p95 below 500 ms and HTTP error rate below 1%, across the
workload and tagged routes. Update response checks must all pass. Successful
requests are reconciled with unique, correctly attributed audit rows, current
draft data, unchanged publication state, and absence of duplicate draft slugs.

The read comparison includes `main` at `bff59a5`, the first lineage
implementation, and the recovered query. The first lineage plan performed
16,000 index probes for the search count, taking about 1.2 to 1.3 s in the
captured plans. The recovered query uses a set-based direct-name match and
applies ancestor matching only to revised villages. It materializes matching
villages once for both the total and the page, then projects names only for
the page. The list without search still paginates before projecting names.
A second trial selected the set-based plan but EXPLAIN attributed 2,897 ms of
the 3,067 ms combined query to JIT compilation. The recovered search disables
JIT only inside its own transaction. The profiler uses the same local setting
for the combined query and leaves the reference image's two statements at
their defaults.
Failed warm-ups and failed thresholds are retained with their original exit
codes. The mostly unrevised synthetic dataset does not measure the scaling
of deep revision chains.

Build a reference image from the unchanged `bff59a5` source and the
validation image from this worktree. Choose unused run numbers so existing
artifacts remain intact:

```sh
docker build --target build -t qaryati-final-completion:delivery .
node test/load/run-experiment.cjs read-before qaryati-completion-baseline:bff59a5 10 3
node test/load/run-experiment.cjs read-after qaryati-final-completion:delivery 10 3
node test/load/run-experiment.cjs update qaryati-final-completion:delivery 11 3
```

Current evidence is under
[`test/load/results/final-completion/`](../test/load/results/final-completion/).
The runner records runtime summaries, process status, PostgreSQL reconciliation
for update runs, and image IDs and source digests. Workload counts and local
response thresholds describe these controlled synthetic runs.

### Recorded delivery runs

| Scenario | Requests | Mean (ms) | p95 (ms) | Tagged p95 (ms) | req/s | Errors | Failed checks | k6 exit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| read-before-2-read-measured | 1088 | 135.16 | 509.07 | 588.75 | 50.34 | 0.00% | 0 | 99 |
| read-before-3-read-measured | 1096 | 128.98 | 442.79 | 545.65 | 51.05 | 0.00% | 0 | 99 |
| read-before-4-read-measured | 916 | 202.15 | 727.41 | 911.15 | 42.48 | 0.00% | 0 | 99 |
| read-after-7-read-measured | 1092 | 129.13 | 373.84 | 567.51 | 51.07 | 0.00% | 0 | 99 |
| read-after-8-read-measured | 1036 | 150.94 | 559.02 | 805.23 | 47.65 | 0.00% | 0 | 99 |
| read-after-9-read-measured | 1048 | 143.82 | 416.16 | 502.93 | 49.03 | 0.00% | 0 | 99 |
| update-8-update-measured | 2068 | 193.89 | 239.08 | 239.08 | 100.53 | 0.00% | 0 | 0 |
| update-9-update-measured | 1437 | 279.13 | 331.98 | 331.98 | 68.51 | 0.00% | 0 | 0 |
| update-10-update-measured | 1826 | 219.49 | 256.97 | 256.97 | 88.33 | 0.00% | 0 | 0 |

Tagged p95 is for search in the read runs and for the authorized PATCH in
the update runs. The update series reconciled 5,331 successful PATCHes with
5,331 distinct matching audits and preserved all 60 seeded pending drafts.
The later search-only JIT change does not affect the update path.
Read threshold failures remain in the report. Read and write results retain
their separate response and check statistics. The PDF requires a read scenario
and measurement but sets no numerical latency threshold.
[Machine-readable comparison](../test/load/results/final-completion/comparison.json).

## Controlled before/after experiment: 2026-12-03

The Phase 3 experiment measures public village listing, village detail,
governorate-filtered listing, search, and authenticated proposal creation. The
production change is confined to the village list query in
`PrismaVillageRepository.findPage`. The evidence is under
[`test/load/results/phase3/`](../test/load/results/phase3/).

### Environment and protocol

- Windows 10 Pro build 19045, Intel Core i5-12500H, 12 physical and 16 logical
  cores, approximately 15.7 GiB visible RAM. Docker Desktop 29.9.2 reported
  16 logical CPUs and 7.61 GiB allocated. Both images used Node 22.23.4,
  PostgreSQL 17.11 and k6 1.0.0. PostgreSQL used 128 MB shared buffers and
  4 MB work memory. Every run records image IDs, the source revision, and
  the test script and application source SHA-256 hashes.
- Each paired run starts with a new PostgreSQL database on tmpfs. PostgreSQL,
  the API, and k6 share one private network namespace with loopback only and
  no published ports. The runner verifies the database, role, schema and
  port before migrating. It removes only that run's containers afterward.
- The base integration fixtures plus the deterministic performance dataset
  give 16,606 village rows, 16,000 public villages, 37,410 name rows and seven
  governorates, including the empty base governorate. The north and south
  filters match 6,105 and 6,145 public villages. The extra dataset includes
  two current official names per added village, superseded names, proposals
  and soft-deleted villages. The integration suite uses its original fixtures.
- Each workload has a separate fixed warm-up of six VUs with five iterations
  each. A read iteration makes four requests and sleeps for one second.
  Before every measured write run, the database has exactly 30 warm-up
  proposals and their audit rows. The measured write slug namespace differs
  from the warm-up namespace. The runner verifies the counts of successful
  requests, inserted proposals and audit rows against each other.
- Each measurement uses 20 constant VUs for 20 seconds, plus completion of
  requests already in flight. A shorter interval than the historical
  five-minute runs allowed three repeats per version while preserving the
  four-route read mix and the full authenticated write path. Requests in k6
  setup are counted separately. Log level is silent, the access TTL is 15
  minutes, and the benchmark-only general rate limit is 100,000 per 60 seconds.
  The authentication limit remains 10 per 60 seconds. No route calls Nominatim.

### Validating the k6 output

The [reporting probe](../test/load/results/phase3/reporting-probe-runtime.json)
issued four requests. One failed the configured HTTP response classifier, all
four status checks passed, `http_req_failed=0.25`, and k6 exited 99 because
`rate<0.1` failed while `rate<0.9` passed. The
[legacy JSON](../test/load/results/phase3/reporting-probe-legacy.json) displays
the opposite booleans because k6 1.0.0's
[legacy wrapper](https://github.com/grafana/k6/blob/v1.0.0/internal/js/summary-wrapper.js)
writes `!threshold.ok`. For a k6 Rate, `passes` counts true samples,
which are **failed HTTP requests** for `http_req_failed`. Its `fails`
counts false samples, corresponding to requests classified as successful.
The rate is the fraction of requests classified as
failed. Check counts describe the individual assertions in the script.
Threshold outcomes describe whether an aggregate metric met its configured
criterion. The three results are reported separately.

The current runner saves `handleSummary` results for workload and tagged
routes, check counts, and process exit codes in separate JSON files. It
checks that request counts reconcile and that threshold status agrees with
the exit code. Its normal read and write runs use the runtime output only.
Historical artifacts are retained as recorded. There are no tokens or
credentials in the summary payloads.

### Bottleneck and optimization

The baseline list query joined both the village and name rows and aggregated
display names for every village that satisfied the filters before sorting and
applying the page limit. In the first measured baseline, the unfiltered plan
aggregated 16,000 villages from 31,001 joined rows to return 20 items; its sort
wrote 338 temporary blocks. The filtered plan looked up names for 6,105
villages; the search plan grouped 15,000 matches. In that same run,
`pg_stat_statements` ranked the search page, unfiltered page and search
count as the three most expensive measured SQL statements by accumulated
execution time. The HTTP p95 values for search and list were 404.20 ms
and 210.70 ms, compared with 41.79 ms for detail.

The new query selects a materialized page of village IDs and summary fields
under the same visibility predicates, search, ordering and pagination. It
then uses a lateral aggregate to obtain current official display names for
the selected rows and repeats the outer order for delivery. The count query,
transaction boundary, DTO mapping and name-selection rules stay the same.
Search may still match a superseded name and show the current official name.
The existing official-name index supports the page lookups. Caching would
require freshness and invalidation rules; a search index would require a
migration and would not remove this all-candidate display-name aggregation.
The search count remains a separate cost.

### Measured runs

Latency is in milliseconds. Throughput is measured workload requests per
second, including the runner's drain interval for in-flight work. Every row
had zero HTTP errors, zero failed checks and exit code 0. The checks passed
for every workload request, and each write check corresponded to a proposal
and a `submission.created` audit row. Read setup adds two HTTP requests and
write setup adds one login. Their totals are also in the runtime JSON.

| Workload | Run | Requests | req/s | Mean | p50 | p90 | p95 | p99 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Read | Baseline 2 | 1,156 | 53.95 | 107.14 | 61.63 | 292.50 | 329.09 | 412.09 |
| Read | Baseline 3 | 1,128 | 52.16 | 122.17 | 65.71 | 324.97 | 367.23 | 463.65 |
| Read | Baseline 4 | 1,124 | 51.84 | 123.69 | 69.48 | 334.25 | 385.55 | 452.57 |
| Read | Optimized 1 | 1,396 | 65.93 | 43.79 | 14.86 | 142.17 | 164.23 | 212.71 |
| Read | Optimized 2 | 1,440 | 68.70 | 37.46 | 11.81 | 112.16 | 136.94 | 192.23 |
| Read | Optimized 3 | 1,440 | 68.56 | 37.77 | 11.93 | 115.70 | 143.43 | 192.72 |
| Write | Baseline 2 | 5,576 | 275.56 | 71.63 | 68.20 | 85.40 | 99.93 | 118.40 |
| Write | Baseline 3 | 5,603 | 276.85 | 71.31 | 68.08 | 84.48 | 96.83 | 119.40 |
| Write | Baseline 4 | 5,799 | 286.71 | 68.89 | 66.13 | 78.70 | 92.54 | 116.43 |
| Write | Optimized 1 | 5,283 | 261.32 | 75.58 | 60.92 | 128.77 | 170.54 | 224.43 |
| Write | Optimized 2 | 7,649 | 377.97 | 52.28 | 49.30 | 63.74 | 74.85 | 97.21 |
| Write | Optimized 3 | 7,336 | 362.80 | 54.43 | 50.38 | 67.31 | 80.13 | 104.81 |

Baseline attempt 1 stopped at profiling startup after a successful warm-up,
because the separate Prisma process had not loaded the test database
configuration. It produced no measured read or write result. The
[incomplete attempt](../test/load/results/phase3/baseline-1-incomplete.json)
and warm-up evidence remain in the archive. The workload and dataset hashes
match across all measured runs. One baseline metadata snapshot predates
the removal of an unused profiler import; the optimized profiler also
recognizes the new CTE statement. Both versions profile the same parameters
with `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`.

### Before and after

These are medians of three run-level values for each version. Absolute
change is optimized minus baseline. Percentage improvement uses baseline
as the denominator, with signs reversed for latency. Error rates are
compared in percentage points.

| Metric | Baseline | Optimized | Absolute change | Improvement |
| --- | ---: | ---: | ---: | ---: |
| Read mean | 122.17 ms | 37.77 ms | -84.40 ms | 69.1% |
| Read p95 | 367.23 ms | 143.43 ms | -223.80 ms | 60.9% |
| Read throughput | 52.16 req/s | 68.56 req/s | +16.40 req/s | 31.4% |
| Read HTTP errors | 0% | 0% | 0 pp | — |
| List p95 | 276.38 ms | 26.65 ms | -249.73 ms | 90.4% |
| Governorate-filtered list p95 | 91.17 ms | 27.37 ms | -63.79 ms | 70.0% |
| Search p95 | 409.14 ms | 191.91 ms | -217.23 ms | 53.1% |
| Detail p95 | 49.66 ms | 19.49 ms | -30.17 ms | 60.8% observed |
| Write mean | 71.31 ms | 54.43 ms | -16.87 ms | 23.7% observed |
| Write p95 | 96.83 ms | 80.13 ms | -16.70 ms | 17.2% observed |
| Write throughput | 276.85 req/s | 362.80 req/s | +85.96 req/s | 31.0% observed |
| Write HTTP errors | 0% | 0% | 0 pp | — |

| SQL page query | Baseline | Optimized | Absolute change | Reduction | Shared buffer hits, before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| List | 54.567 ms | 2.959 ms | -51.608 ms | 94.6% | 1,029 → 250 |
| Governorate filter | 15.928 ms | 3.783 ms | -12.145 ms | 76.2% | 18,692 → 337 |
| Search | 82.623 ms | 30.649 ms | -51.974 ms | 62.9% | 1,845 → 841 |

The list plan uses the existing verified-slug index to find the page, then
the existing current-official-name index for exactly 20 lookups. The sort's
temporary writes fell from 338 blocks to zero. Median shared reads were
zero in these warm-cache plans. The search count alone remained approximately
45–48 ms and dominates more of the remaining search cost.

Across all three repeats the optimized read p95 range (136.94–164.23 ms)
was below the baseline range (329.09–385.55 ms), and optimized read throughput
was above the full baseline range. The plans show the associated reduction
in database work. The detail handler's SQL was unchanged. The write handler
does not call the changed list query, and one optimized write run had a
170.54 ms p95, higher than any baseline write run. Treat the write and
detail differences as observations of the experiment rather than direct
improvements to their SQL. The runs were sequential, on one shared Docker
host, with synthetic data, fixed warm-up, and a short steady interval.
They establish an improvement for this read workload, without a production
capacity claim. [Machine-readable comparison](../test/load/results/phase3/comparison.json)

### Reproduce the experiment

From the repository root with Docker running, build the baseline from this
revision's production source and copy in the Phase 1 lockfile. This makes the
baseline reproducible from a checkout that already contains the optimized
query. The Git archive does not change the working branch.

```powershell
$baselineRoot = Join-Path ([IO.Path]::GetTempPath()) ('qaryati-baseline-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $baselineRoot | Out-Null
$baselineArchive = Join-Path $baselineRoot 'source.zip'
git archive --format=zip --output=$baselineArchive de35599dbb4e1213054399d2a232f4a316f32447
$baselineSource = Join-Path $baselineRoot 'source'
Expand-Archive -LiteralPath $baselineArchive -DestinationPath $baselineSource
Copy-Item -LiteralPath package-lock.json -Destination (Join-Path $baselineSource 'package-lock.json') -Force
docker build --target build --quiet --tag qaryati-phase3-baseline:de35599 $baselineSource
docker build --target build --quiet --tag qaryati-phase3-optimized:de35599 .
node test/load/run-experiment.cjs baseline qaryati-phase3-baseline:de35599 5 3
node test/load/run-experiment.cjs optimized qaryati-phase3-optimized:de35599 4 3
```

The final two arguments select the first run number and the repetition
count. The commands use unused numbers so the evidence in this repository
stays intact. A fresh result directory can also run the reporting probe via
`node test/load/run-experiment.cjs probe qaryati-phase3-baseline:de35599`.
Do not run the table comparison with mixed input hashes or Docker images.

### Functional verification

PostgreSQL integration passed 59 specs on Node 22, seed 73103, with public
counts of 1,000 overall and 105 in the north fixture governorate. The added
case checks the search count and second page, current official display names
when matching a superseded name or municipality, and empty results for
deleted or proposed names. Existing integration tests cover list and filter
pagination, ordering by slug and updated date with ties, published
visibility, detail fields, and the authenticated review and audit paths.
The unit/HTTP suite passed 143 specs. Type checking, lint, build and the
existing npm audit threshold passed. The production-only audit returned
zero findings; the development tree still reports four moderate findings.

## Historical measurements: 2026-12-02

The following measurements and reproduction notes refer to the benchmark
scripts as they existed at the time. Use the Phase 3 commands above for the
current scripts.

Runs used Node.js `v24.13.1` on Windows, Docker Engine `29.9.2`, PostgreSQL
17 Alpine on a tmpfs-backed Compose service, and `grafana/k6:1.0.0`. The
database identity was verified as `qaryati_test` / `qaryati_test` / `public` at
`127.0.0.1:55434`. Integration tests passed (58 specs) before the benchmark.
The read run started with 1,000 generated fixture villages, 1,010 fixture
names, and one verified village left by the lifecycle integration test (1,001
verified, non-deleted rows in total); it ran before the write workload.

The read scenario held 50 VUs for five minutes and exercised listing, detail,
governorate filtering, and search. Search setup verified the 999 searchable
fixtures (one public fixture intentionally has no English name). The k6
`handleSummary` runtime values and threshold objects reported:

| Route | Average | P95 | P99 | HTTP failure rate |
| --- | ---: | ---: | ---: | ---: |
| List | 17.63 ms | 42.76 ms | 80.40 ms | 0% |
| Detail | 14.14 ms | 45.23 ms | 84.45 ms | 0% |
| Governorate filter | 15.31 ms | 40.13 ms | 75.30 ms | 0% |
| Search | 18.44 ms | 43.75 ms | 79.04 ms | 0% |
| Overall | 16.38 ms | 42.94 ms | 79.36 ms | 0% |

Overall throughput was 187.13 requests/s (56,334 requests); maximum latency
was 176.35 ms. The custom k6 summary recorded both configured thresholds as
`ok: true`, and all 56,332 checks passed. The read wrapper did not persist its
process exit code. The legacy export's `false` threshold flags encode
`ok: true`. For `http_req_failed`, the export's 56,334 `fails` are false
samples, consistent with the reported zero HTTP failure rate. The runtime
summary verifies the threshold outcomes. The process exit code remains
unverified.

The authenticated-write scenario also held 50 VUs for five minutes and used
real login followed by valid `POST /api/v1/villages` proposals. It completed
138,761 requests at 462.03 requests/s; average 107.78 ms, p95 164.36 ms, p99
237.49 ms, max 469.90 ms, 0% reported HTTP failures, and 138,760 successful
201 checks. Its captured process exit code was `0`, and its runtime summary
reported both thresholds `ok: true`. The legacy export's `false` threshold
flags and full `http_req_failed.fails` count agree with that summary under
the Rate and threshold conventions demonstrated by the Phase 3
[reporting probe](#validating-the-k6-output). The `setup_data` field was
removed from the exported JSON before retention.

The write run created 138,760 proposed rows and 138,760 corresponding
`submission.created` audit rows in the dedicated tmpfs test database. It did
not use the development database. The load script does not delete proposal or
append-only audit rows; the test service must be recreated between write runs.

A later integration-suite rerun on this already-used database reported eight
failures because the lifecycle integration test then left verified
`http-lifecycle-*` villages behind. These records changed public-list fixture
counts and are unrelated to k6 proposals. The first clean-database integration
run passed 58 specs. The later failures reflect leaked test fixtures on the
reused database.

Read-only query profiles do not show a material bottleneck at this data size.
Before writes, `EXPLAIN (ANALYZE, BUFFERS)` measured 2.685 ms for the unfiltered
village page at `OFFSET 980 LIMIT 20` and 1.764 ms for the search count. After
the write run, the paginated search page at `OFFSET 80 LIMIT 20` took 3.258 ms.
Its plan used `villages_status_idx` for public villages and sequentially scanned
the small `village_names` fixture table (about 1,000 rows); grouping/sorting
returned 20 rows. This and the HTTP p95 values do not justify adding an index
or restructuring the query. No application query optimization was made.

Artifacts: [read runtime summary](../test/load/results/read-search-20261202-retry-cli.log),
[read k6 export](../test/load/results/read-search-20261202-retry.json),
[write runtime summary](../test/load/results/write-20261202-cli.log),
[write k6 export](../test/load/results/write-20261202.json), and
[write exit code](../test/load/results/write-20261202.exitcode). The legacy
JSON exports are retained as recorded. The
[Phase 3 runner](#reproduce-the-experiment) records `handleSummary`
threshold outcomes and the process exit code separately.

## Historical baseline: 2026-11-30 (process exit codes unavailable)

These are historical baseline measurements on commit `7fa246c` using the
isolated `qaryati_test` PostgreSQL database and synthetic fixtures. This
experiment predates the Phase 3 optimization. The legacy exports record
latency and HTTP failure thresholds as `false`, which encodes `ok: true`
under the k6 1.0.0 wrapper. The reported HTTP failure rate is zero. The
full `fails` count for the Rate counts requests classified as successful.
The runtime summaries and process exit codes
are unavailable for independent confirmation.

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

### Historical commands

The commands below record how the 2026-11-30 runs were made. For the current
scripts, follow [Reproduce the experiment](#reproduce-the-experiment).
The historical procedure started the isolated integration service, deployed
migrations and set `TEST_DATABASE_URL` to its documented test address:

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
are not retained. Both exports mark the duration and HTTP failure thresholds
`false`, the legacy representation of `ok: true`. In both files,
`http_req_failed.value` and `passes` are zero, and `fails` equals the full
request count. The table keeps HTTP failure rates and check counts separate.

| Workload | Requests | Throughput | Mean latency | P95 latency | P99 latency | Exported HTTP failure metric | Checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Public reads | 43,114 | 143.27 req/s | 14.52 ms | 29.42 ms | 94.64 ms | `value: 0` (0%) | 43,113 passed, 0 failed |
| Authenticated proposals | 93,307 | 310.64 req/s | 160.34 ms | 219.01 ms | 299.08 ms | `value: 0` (0%) | 93,306 passed, 0 failed |

The read route p95s were 20.36 ms (detail), 30.33 ms (governorate filter),
and 32.56 ms (list). The write maximum was 531.53 ms; its p95 remained below
the 500 ms objective by the numeric latency values. All recorded checks
passed. The original process exit codes are unavailable.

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
| Read mean / p95 / throughput / HTTP failure rate | 14.52 ms / 29.42 ms / 143.27 req/s / 0% | Not measured | Not available |
| Write mean / p95 / throughput / HTTP failure rate | 160.34 ms / 219.01 ms / 310.64 req/s / 0% | Not measured | Not available |

The query plan establishes aggregation and sort work at this dataset size.
The controlled Phase 3 comparison above uses a separate 16,000-public-village
dataset and records both runtime summaries and process exit codes.

## Historical baseline: 2026-11-29

The repository previously recorded two read-only runs on identical service
code. Their raw k6 exports and exact source commit were not preserved, so these
summaries are historical context only, not a graded optimization comparison.

The benchmark uses 50 constant virtual users for five minutes. Each iteration sends a paginated village listing, a village detail request and a governorate-filtered list ordered by `updatedAt DESC`, followed by a one-second pause. It rotates over 50 list pages, 1,000 fixture village slugs and five pages in each of two governorates. The thresholds apply both overall and per route, with p95 below 500 ms and HTTP failure rate below 1%.

## Historical reproduction details

These commands record the earlier benchmark setup. For current measurements,
use [Reproduce the experiment](#reproduce-the-experiment).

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
bottleneck. The 2026-11-30 observations are also historical. They lack
recorded process exit codes and a controlled before/after comparison.

## Historical search workload details

The 2026-12-02 version of `test/load/villages.k6.js` exercised four public read
paths per iteration: paginated list, detail, governorate-filtered list, and village-name
search. Setup verified that search returned all 999 matching public fixture
villages and that its first result was `fixture-village-0001`. The search
route used the same p95 and HTTP-failure thresholds as the other routes.

The 2026-12-02 measurement is recorded above. Earlier 2026-11-30 and
2026-11-29 read runs did not issue search requests and are not evidence for
search latency.

The historical read command below used the migrated and seeded isolated
service and the legacy JSON export. To reproduce the current comparison,
use the [Phase 3 benchmark runner](#reproduce-the-experiment), which saves
the `handleSummary` output and process exit code for each run.

```powershell
docker run --rm --mount "type=bind,source=$((Resolve-Path test/load).Path),target=/scripts" grafana/k6:1.0.0 run --summary-export=/scripts/results/read-search-YYYYMMDD.json --summary-trend-stats 'avg,p(95),p(99),max' -e BASE_URL=http://host.docker.internal:53000 /scripts/villages.k6.js
```

The historical authenticated-write script logged in once and posted valid
village proposals. Each successful iteration added a proposal and an
append-only audit row. A repeat required a fresh disposable test database.
The Phase 3 runner manages that database lifecycle and uses distinct output
files for each run.
