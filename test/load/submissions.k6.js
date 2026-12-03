import { check } from 'k6';
import http from 'k6/http';
import { benchmarkScenario, benchmarkSummary, benchmarkThresholds } from './summary.js';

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
    authenticated_village_proposals: benchmarkScenario(),
  },
  discardResponseBodies: true,
  maxRedirects: 0,
  thresholds: benchmarkThresholds(['authenticated-village-proposal']),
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
  const slug = 'load-' + (__ENV.BENCH_WARMUP === '1' ? 'warmup' : 'measured') + '-' + __VU + '-' + __ITER;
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
      tags: { name: 'proposal', route: 'authenticated-village-proposal', phase: 'workload' },
    },
  );
  check(response, {
    'proposal returns HTTP 201': (result) => result.status === 201,
  });
}

export function handleSummary(data) {
  return benchmarkSummary(data, 'authenticated_village_proposals', ['authenticated-village-proposal']);
}
