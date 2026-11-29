# Public village read performance

The benchmark uses 50 constant virtual users for five minutes. Each iteration sends a paginated village listing, a village detail request and a governorate-filtered list ordered by `updatedAt DESC`, followed by a one-second pause. It rotates over 50 list pages, 1,000 fixture village slugs and five pages in each of two governorates. The thresholds apply both overall and per route, with p95 below 500 ms and HTTP failure rate below 1%.

## Reproduce the run

Follow the [integration setup](../README.md#tests) through migration deployment and keep the test PostgreSQL service running. Build and start the local benchmark API in that shell.

```sh
npm run build
node -r ts-node/register test/load/server.ts
```

The server seeds the shared public API fixtures, then runs the built application on port `53000`. The dataset contains 1,000 public villages, six hidden or soft-deleted villages, three governorates, three sources, and 1,010 village names. The benchmark sets the geocoding base URL to loopback and requests only the mounted village read routes.

After `GET http://127.0.0.1:53000/ready` returns `200`, run k6 in a second shell from the repository root.

```sh
k6 run --summary-trend-stats 'avg,p(95),p(99),max' test/load/villages.k6.js
```

With Docker Desktop, use the pinned k6 image and its host address.

```sh
docker run --rm --mount "type=bind,source=$(pwd)/test/load,target=/scripts,readonly" grafana/k6:1.0.0 run --summary-trend-stats 'avg,p(95),p(99),max' -e BASE_URL=http://host.docker.internal:53000 /scripts/villages.k6.js
```

In PowerShell, replace `$(pwd)/test/load` with `$((Resolve-Path test/load).Path)` in the mount argument. Restart the benchmark API for each run and retain the same fixture database for a repeat. There is no separate warm-up period. k6 checks one known detail fixture during setup, which contributes one request to the overall metrics. Every timeout, connection failure or response other than HTTP 200 counts as a failure. Redirects are disabled. Stop the API after measuring, then stop the test Compose service using the command in the README.

## Measurement environment

The 2026-11-29 runs used Windows build 26200 on an Intel Core i7-12650H with 16 logical CPUs and 16 GiB RAM. The built API ran on Node.js v22.23.5 on the host. PostgreSQL 17.11 and k6 1.0.0 ran in Docker Desktop with Engine 29.9.2, 16 CPUs and approximately 7.6 GiB of memory available to Docker. The PostgreSQL data directory used the test service's temporary filesystem. Both runs used the same migrated fixture database and a fresh API process.

## Measured results

Both five-minute runs held 50 virtual users. All overall and per-route k6 thresholds passed with exit code `0`.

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

The repeat measured run-to-run variation on the same service code. The list's join, aggregation and sort before pagination are the follow-up for the public API owner if a larger dataset shows meaningful list latency. Any proposed change should be benchmarked against the same dataset and workload before drawing a before-and-after conclusion.
