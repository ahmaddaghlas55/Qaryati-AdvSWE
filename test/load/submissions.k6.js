import { check } from 'k6';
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

export const options = {
  scenarios: {
    authenticated_village_proposals: {
      executor: 'constant-vus',
      vus: 50,
      duration: '5m',
    },
  },
  discardResponseBodies: true,
  maxRedirects: 0,
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const response = http.post(
    `${baseUrl}/api/v1/auth/login`,
    JSON.stringify({
      email: 'benchmark@example.test',
      password: 'benchmark-only-password',
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      responseType: 'text',
    },
  );
  if (response.status !== 200) {
    throw new Error(`Benchmark login failed with HTTP ${response.status}.`);
  }

  const accessToken = response.json('data.accessToken');
  if (typeof accessToken !== 'string' || accessToken.length === 0) {
    throw new Error('Benchmark login response did not contain an access token.');
  }
  return { accessToken };
}

export default function ({ accessToken }) {
  const slug = `load-${__VU}-${__ITER}`;
  const response = http.post(
    `${baseUrl}/api/v1/villages`,
    JSON.stringify({
      slug,
      governorateId: '900001',
      overview: 'Synthetic authenticated load-test proposal',
    }),
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      responseCallback: http.expectedStatuses(201),
      tags: { route: 'authenticated-village-proposal' },
    },
  );
  check(response, {
    'proposal returns HTTP 201': (result) => result.status === 201,
  });
}

export function handleSummary(data) {
  const duration = data.metrics.http_req_duration;
  const requests = data.metrics.http_reqs;
  const errors = data.metrics.http_req_failed;
  const summary = {
    scenario: 'authenticated_village_proposals',
    virtualUsers: 50,
    duration: '5m',
    requests: requests.values.count,
    throughputPerSecond: requests.values.rate,
    averageLatencyMs: duration.values.avg,
    p95LatencyMs: duration.values['p(95)'],
    p99LatencyMs: duration.values['p(99)'],
    maxLatencyMs: duration.values.max,
    errorRate: errors.values.rate,
    numericTargetsMet:
      duration.values['p(95)'] < 500 && errors.values.rate < 0.01,
    k6ThresholdResults: {
      duration: duration.thresholds,
      httpFailures: errors.thresholds,
    },
    checks: data.root_group.checks,
  };

  return { stdout: `${JSON.stringify(summary, null, 2)}\n` };
}