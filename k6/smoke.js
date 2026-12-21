// Smoke test: 1 virtual user, a few iterations. Proves the scripts and the API work
// before spending time on bigger tests.
import { sleep } from 'k6';
import { THRESHOLDS, THINK_TIME_SECONDS } from './config.js';
import { getToken, ping, bookingJourney } from './helpers.js';

export const options = {
  vus: 1,
  iterations: 5,
  thresholds: THRESHOLDS,
};

export function setup() {
  return { token: getToken() };
}

export default function (data) {
  ping();
  bookingJourney(data.token);
  sleep(THINK_TIME_SECONDS);
}
