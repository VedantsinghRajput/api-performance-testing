// Shared settings for every k6 script.
// Override on the command line, e.g. k6 run -e BASE_URL=http://localhost:3001 k6/smoke.js

export const BASE_URL = __ENV.BASE_URL || 'https://restful-booker.herokuapp.com';

// Public demo credentials published in the Restful-Booker docs (not a secret).
export const CREDENTIALS = {
  username: __ENV.API_USER || 'admin',
  password: __ENV.API_PASS || 'password123',
};

// Pause between iterations so each virtual user behaves like a person, not a loop.
export const THINK_TIME_SECONDS = 1;

// Quality-gate thresholds. If any is breached, k6 exits non-zero and CI fails.
// See METRICS.md for the baseline run these numbers come from.
export const THRESHOLDS = {
  http_req_failed: ['rate<0.01'],          // under 1% of requests may fail
  http_req_duration: ['p(95)<1500'],       // 95% of requests faster than 1.5 s
  checks: ['rate>0.99'],                   // 99% of checks must pass
  booking_create_duration: ['p(95)<1500'], // creating a booking stays fast too
};
