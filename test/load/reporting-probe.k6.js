import { check } from 'k6';
import http from 'k6/http';

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: { http_req_failed: ['rate<0.9', 'rate<0.1'] },
};

export default function () {
  for (const expected of [200, 200, 200, 418]) {
    const response = http.get('http://127.0.0.1:53000/health', {
      responseCallback: http.expectedStatuses(expected),
    });
    check(response, { 'health returns 200': (result) => result.status === 200 });
  }
}

export function handleSummary({ metrics, root_group }) {
  return {
    '/out/reporting-probe-runtime.json': JSON.stringify({
      http_req_failed: metrics.http_req_failed,
      http_reqs: metrics.http_reqs,
      checks: root_group.checks,
    }, null, 2) + '\n',
  };
}
