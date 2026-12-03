import { check, sleep } from 'k6';
import { scenario } from 'k6/execution';
import http from 'k6/http';

import { benchmarkScenario, benchmarkSummary, benchmarkThresholds } from './summary.js';

const baseUrl = __ENV.BASE_URL || 'http://127.0.0.1:53000';
if (!/^http:\/\/(127\.0\.0\.1|localhost|host\.docker\.internal):53000$/.test(baseUrl)) {
  throw new Error('BASE_URL must point to the local benchmark server on port 53000.');
}

const routes = ['list', 'detail', 'filter', 'search'];
const ok = http.expectedStatuses(200);
const villages = baseUrl + '/api/v1/villages';
const addedVillages = Number(__ENV.BENCH_ADDED_VILLAGES || 0);
const pageCount = Math.ceil((1000 + addedVillages) / 20);
const governors = ['fixture-north', 'fixture-south'];
const search = addedVillages ? 'Synthetic Village' : 'Fixture Village';

export const options = {
  scenarios: { public_village_reads: benchmarkScenario() },
  discardResponseBodies: true,
  maxRedirects: 0,
  thresholds: benchmarkThresholds(routes),
};

export function setup() {
  const fixture = http.get(villages + '/fixture-village-0001', {
    responseCallback: ok,
    responseType: 'text',
    tags: { name: 'fixture preflight' },
  });
  if (fixture.status !== 200 || fixture.json('data.overview') !== 'Synthetic village overview') {
    throw new Error('The benchmark requires the seeded local fixture dataset.');
  }

  const found = http.get(villages + '?search=' + encodeURIComponent(search) + '&pageSize=1', {
    responseCallback: ok,
    responseType: 'text',
    tags: { name: 'search preflight' },
  });
  const expectedSlug = addedVillages ? 'synthetic-village-00001' : 'fixture-village-0001';
  if (found.status !== 200 || found.json('meta.totalItems') !== (addedVillages || 999)
    || found.json('data.0.slug') !== expectedSlug) {
    throw new Error('The configured searchable benchmark dataset was not found.');
  }
}

function get(path, route) {
  const response = http.get(villages + path, {
    responseCallback: ok,
    tags: { name: route, route, phase: 'workload' },
  });
  check(response, { 'returns HTTP 200': (result) => result.status === 200 });
}

export default function () {
  const iteration = scenario.iterationInTest;
  const index = (iteration % (1000 + addedVillages)) + 1;
  const slug = index <= 1000
    ? 'fixture-village-' + String(index).padStart(4, '0')
    : 'synthetic-village-' + String(index - 1000).padStart(5, '0');
  const governorate = governors[iteration % governors.length];
  const page = (iteration % (addedVillages ? 50 : 5)) + 1;
  const listPage = ((iteration * 37) % pageCount) + 1;
  get('?page=' + listPage + '&pageSize=20', 'list');
  get('/' + slug, 'detail');
  get('?governorate=' + governorate + '&sort=updatedAt&order=desc&page=' + page + '&pageSize=20', 'filter');
  get('?search=' + encodeURIComponent(search) + '&page=' + page + '&pageSize=20', 'search');
  sleep(1);
}

export function handleSummary(data) {
  return benchmarkSummary(data, 'public_village_reads_with_search', routes);
}
