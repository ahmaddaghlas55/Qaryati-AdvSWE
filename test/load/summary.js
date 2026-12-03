export function benchmarkSummary(data, scenario, routes) {
  function measurement(tag) {
    const requests = data.metrics['http_reqs{' + tag + '}'];
    const duration = data.metrics['http_req_duration{' + tag + '}'];
    const failures = data.metrics['http_req_failed{' + tag + '}'];
    return {
      requests: requests?.values.count ?? 0,
      requestsPerSecond: requests?.values.rate ?? null,
      latencyMs: duration?.values ?? null,
      httpErrorRate: failures?.values.rate ?? null,
      // The Rate sink's "passes" count is true samples: true means HTTP failed.
      failedRequests: failures?.values.passes ?? 0,
      successfulRequests: failures?.values.fails ?? 0,
      thresholds: {
        requests: requests?.thresholds ?? {},
        latency: duration?.thresholds ?? {},
        httpFailures: failures?.thresholds ?? {},
      },
    };
  }

  const summary = {
    scenario,
    totalHttpRequests: data.metrics.http_reqs?.values.count ?? 0,
    workload: measurement('phase:workload'),
    routes: Object.fromEntries(routes.map((route) => [route, measurement('route:' + route)])),
    checks: data.root_group.checks,
    durationMs: data.state.testRunDurationMs,
  };
  const json = JSON.stringify(summary, null, 2) + '\n';
  return __ENV.SUMMARY_PATH ? { [__ENV.SUMMARY_PATH]: json } : { stdout: json };
}

export function benchmarkScenario() {
  if (__ENV.BENCH_WARMUP === '1') {
    return { executor: 'per-vu-iterations', vus: 6, iterations: 5, maxDuration: '1m' };
  }
  return {
    executor: 'constant-vus',
    vus: Number(__ENV.BENCH_VUS || 50),
    duration: __ENV.BENCH_DURATION || '5m',
    gracefulStop: '30s',
  };
}

export function benchmarkThresholds(routes) {
  return Object.fromEntries(['phase:workload', ...routes.map((route) => 'route:' + route)]
    .flatMap((tag) => [
      ['http_reqs{' + tag + '}', ['count>0']],
      ['http_req_duration{' + tag + '}', ['p(95)<500']],
      ['http_req_failed{' + tag + '}', ['rate<0.01']],
    ]));
}
