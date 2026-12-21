// Stress test: keep adding users past the load level to see where the API degrades.
// Stops early (abortOnFail) once errors pass 10%, so we don't keep hammering a
// public service after it has already broken.
import { sleep } from 'k6';
import { THINK_TIME_SECONDS } from './config.js';
import { getToken, bookingJourney } from './helpers.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '30s', target: 20 },
    { duration: '30s', target: 30 },
    { duration: '30s', target: 40 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: [{ threshold: 'rate<0.10', abortOnFail: true, delayAbortEval: '10s' }],
    // Recorded, not enforced: the point of a stress test is to see how latency grows.
    http_req_duration: ['p(95)<5000'],
  },
};

export function setup() {
  return { token: getToken() };
}

export default function (data) {
  bookingJourney(data.token);
  sleep(THINK_TIME_SECONDS);
}
