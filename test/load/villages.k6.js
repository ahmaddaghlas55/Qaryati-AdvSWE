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
    'http_req_failed{route:list}': ['rate<0.01'],
    'http_req_failed{route:detail}': ['rate<0.01'],
    'http_req_failed{route:filter}': ['rate<0.01'],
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
  sleep(1);
}
