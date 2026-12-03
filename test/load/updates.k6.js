import { check } from 'k6';
import http from 'k6/http';
import { benchmarkScenario, benchmarkSummary, benchmarkThresholds } from './summary.js';

const baseUrl = 'http://127.0.0.1:53000';
const stage = __ENV.BENCH_WARMUP === '1' ? 'warmup' : 'measured';
const scenario = benchmarkScenario();
const route = 'authenticated-pending-village-update';

export const options = {
  scenarios: { authenticated_pending_village_updates: scenario },
  discardResponseBodies: true,
  maxRedirects: 0,
  thresholds: { ...benchmarkThresholds([route]), checks: ['rate==1'] },
};

function submission(response) {
  try {
    return response.json('data');
  } catch {
    return null;
  }
}

export function setup() {
  const login = http.post(baseUrl + '/api/v1/auth/login', JSON.stringify({
    email: 'benchmark@example.test', password: 'benchmark-only-password',
  }), { headers: { 'Content-Type': 'application/json' }, responseType: 'text' });
  const actor = login.status === 200 ? submission(login) : null;
  if (!actor?.accessToken || !actor.user?.id) throw new Error('Benchmark login failed');

  const headers = { Authorization: 'Bearer ' + actor.accessToken, 'Content-Type': 'application/json' };
  const drafts = [];
  for (let index = 0; index < scenario.vus; index++) {
    const slug = 'update-' + stage + '-' + (index + 1);
    const response = http.post(baseUrl + '/api/v1/villages', JSON.stringify({
      slug, governorateId: '900001', sourceId: '900001',
    }), { headers, responseType: 'text' });
    const draft = submission(response);
    if (response.status !== 201 || !draft?.id || draft.data?.slug !== slug
        || draft.createdBy !== actor.user.id || draft.status !== 'proposed') {
      throw new Error('Could not create the benchmark VU draft');
    }
    drafts.push(draft.id);
  }
  const anonymous = http.patch(baseUrl + '/api/v1/submissions/villages/' + drafts[0],
    JSON.stringify({ slug: 'update-' + stage + '-1', governorateId: '900001', overview: 'unauthorized' }), {
      headers: { 'Content-Type': 'application/json' },
      responseCallback: http.expectedStatuses(401),
    });
  if (anonymous.status !== 401) throw new Error('Anonymous update must be denied');
  return { drafts, accessToken: actor.accessToken, userId: actor.user.id };
}

export default function ({ drafts, accessToken, userId }) {
  const id = drafts[__VU - 1];
  const overview = 'update-' + stage + '-' + __VU + '-' + __ITER;
  const response = http.patch(baseUrl + '/api/v1/submissions/villages/' + id,
    JSON.stringify({
      slug: 'update-' + stage + '-' + __VU, governorateId: '900001', sourceId: '900001', overview,
    }), {
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      responseCallback: http.expectedStatuses(200),
      responseType: 'text',
      tags: { name: 'pending village update', route, phase: 'workload' },
    });
  check(response, {
    'owned draft returns 200 and updated values': (result) => {
      const draft = submission(result);
      return result.status === 200 && draft?.id === id && draft.createdBy === userId
        && draft.status === 'proposed' && draft.sourceId === '900001'
        && draft.supersedesId === null && draft.data?.overview === overview;
    },
  });
}

export function handleSummary(data) {
  return benchmarkSummary(data, 'authenticated_pending_village_updates', [route]);
}
