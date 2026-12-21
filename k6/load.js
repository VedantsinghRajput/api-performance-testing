// Load test: ramp up to the expected number of users, hold, ramp down.
// 10 VUs is a modest, realistic load for a shared public demo API.
import { sleep } from 'k6';
import { THRESHOLDS, THINK_TIME_SECONDS } from './config.js';
import { getToken, bookingJourney } from './helpers.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 }, // ramp up
    { duration: '1m', target: 10 },  // hold
    { duration: '15s', target: 0 },  // ramp down
  ],
  thresholds: THRESHOLDS,
};

export function setup() {
  return { token: getToken() };
}

export default function (data) {
  bookingJourney(data.token);
  sleep(THINK_TIME_SECONDS);
}
