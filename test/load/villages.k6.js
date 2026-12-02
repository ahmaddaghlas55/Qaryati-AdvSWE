import { check, sleep } from 'k6';
import { scenario } from 'k6/execution';
import http from 'k6/http';

const baseUrl = __ENV.BASE_URL || 'http://127.0.0.1:53000';
if (
  !/^http:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal):53000$/.test(
    baseUrl,
  )
) {
  throw new Error(
    'BASE_URL must point to the local benchmark server on port 53000.',
  );
}

const ok = http.expectedStatuses(200);
const villages = `${baseUrl}/api/v1/villages`;

export const options = {
  scenarios: {
    public_village_reads: { executor: 'constant-vus', vus: 50, duration: '5m' },
  },
  discardResponseBodies: true,
  maxRedirects: 0,
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'http_req_duration{route:list}': ['p(95)<500'],
    'http_req_duration{route:detail}': ['p(95)<500'],
    'http_req_duration{route:filter}': ['p(95)<500'],
    'http_req_duration{route:search}': ['p(95)<500'],
    'http_req_failed{route:list}': ['rate<0.01'],
    'http_req_failed{route:detail}': ['rate<0.01'],
    'http_req_failed{route:filter}': ['rate<0.01'],
    'http_req_failed{route:search}': ['rate<0.01'],
  },
};

export function setup() {
  const fixture = http.get(`${villages}/fixture-village-0001`, {
    responseCallback: ok,
    responseType: 'text',
    tags: { name: 'fixture preflight' },
  });
  if (
    fixture.status !== 200 ||
    fixture.json('data.overview') !== 'Synthetic village overview'
  ) {
    throw new Error('The benchmark requires the seeded local fixture dataset.');
  }

  const search = http.get(`${villages}?search=Fixture%20Village&pageSize=1`, {
    responseCallback: ok,
    responseType: 'text',
    tags: { name: 'search preflight' },
  });
  if (
    search.status !== 200 ||
    search.json('meta.totalItems') !== 1000 ||
    search.json('data.0.slug') !== 'fixture-village-0001'
  ) {
    throw new Error('The benchmark requires all 1,000 searchable village fixtures.');
  }
}

function get(path, route) {
  const response = http.get(`${villages}${path}`, {
    responseCallback: ok,
    tags: { name: route, route },
  });
  check(response, { 'returns HTTP 200': (result) => result.status === 200 });
}

export default function () {
  const iteration = scenario.iterationInTest;
  const slug = `fixture-village-${String((iteration % 1000) + 1).padStart(4, '0')}`;
  const governorate = iteration % 2 === 0 ? 'fixture-north' : 'fixture-south';
  const page = (iteration % 5) + 1;
  get(`?page=${(iteration % 50) + 1}&pageSize=20`, 'list');
  get(`/${slug}`, 'detail');
  get(
    `?governorate=${governorate}&sort=updatedAt&order=desc&page=${page}&pageSize=20`,
    'filter',
  );
  get(`?search=Fixture%20Village&page=${page}&pageSize=20`, 'search');
  sleep(1);
}

export function handleSummary(data) {
  const duration = data.metrics.http_req_duration;
  const requests = data.metrics.http_reqs;
  const failures = data.metrics.http_req_failed;
  const routeMetrics = {};
  for (const route of ['list', 'detail', 'filter', 'search']) {
    const routeDuration = data.metrics[`http_req_duration{route:${route}}`];
    const routeFailures = data.metrics[`http_req_failed{route:${route}}`];
    routeMetrics[route] = {
      averageLatencyMs: routeDuration.values.avg,
      p95LatencyMs: routeDuration.values['p(95)'],
      p99LatencyMs: routeDuration.values['p(99)'],
      httpFailureRate: routeFailures.values.rate,
      k6ThresholdResults: {
        duration: routeDuration.thresholds,
        httpFailures: routeFailures.thresholds,
      },
    };
  }
  const result = {
    scenario: 'public_village_reads_with_search',
    virtualUsers: 50,
    duration: '5m',
    requests: requests.values.count,
    requestsPerSecond: requests.values.rate,
    averageLatencyMs: duration.values.avg,
    p95LatencyMs: duration.values['p(95)'],
    p99LatencyMs: duration.values['p(99)'],
    maxLatencyMs: duration.values.max,
    httpFailureRate: failures.values.rate,
    numericTargetsMet:
      duration.values['p(95)'] < 500 && failures.values.rate < 0.01,
    k6ThresholdResults: {
      duration: duration.thresholds,
      httpFailures: failures.thresholds,
    },
    routeMetrics,
    checks: data.root_group.checks,
  };

  return { stdout: `${JSON.stringify(result, null, 2)}\n` };
}
