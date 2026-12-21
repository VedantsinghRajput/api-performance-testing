// Request helpers and the user journey shared by smoke, load and stress tests.
import http from 'k6/http';
import { check, group } from 'k6';
import { Trend, Counter } from 'k6/metrics';
import { BASE_URL, CREDENTIALS } from './config.js';

// Custom metrics: how long "create booking" takes, and how many bookings we made.
export const bookingCreateDuration = new Trend('booking_create_duration', true);
export const bookingsCreated = new Counter('bookings_created');

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

// Called once in setup(): every virtual user shares this token.
export function getToken() {
  const res = http.post(`${BASE_URL}/auth`, JSON.stringify(CREDENTIALS), {
    headers: JSON_HEADERS,
    tags: { name: 'POST /auth' },
  });
  const ok = check(res, {
    'auth: status 200': (r) => r.status === 200,
    'auth: token returned': (r) => typeof r.json('token') === 'string',
  });
  if (!ok) {
    throw new Error(`Could not get a token: ${res.status} ${res.body}`);
  }
  return res.json('token');
}

// A unique booking per virtual user and iteration, so data never collides.
export function bookingPayload() {
  return {
    firstname: `K6vu${__VU}`,
    lastname: `iter${__ITER}`,
    totalprice: 100 + (__ITER % 50),
    depositpaid: true,
    bookingdates: { checkin: '2027-03-01', checkout: '2027-03-04' },
    additionalneeds: 'Breakfast',
  };
}

export function ping() {
  const res = http.get(`${BASE_URL}/ping`, { tags: { name: 'GET /ping' } });
  check(res, { 'ping: status 201': (r) => r.status === 201 });
}

// One realistic journey: create -> read -> partial update -> delete.
// Deleting at the end keeps the public database from filling up with test data.
export function bookingJourney(token) {
  const authHeaders = { ...JSON_HEADERS, Cookie: `token=${token}` };
  let bookingId;

  group('create booking', () => {
    const payload = bookingPayload();
    const res = http.post(`${BASE_URL}/booking`, JSON.stringify(payload), {
      headers: JSON_HEADERS,
      tags: { name: 'POST /booking' },
    });
    bookingCreateDuration.add(res.timings.duration);
    const ok = check(res, {
      'create: status 200': (r) => r.status === 200,
      'create: has bookingid': (r) => Number.isInteger(r.json('bookingid')),
      'create: firstname echoed': (r) => r.json('booking.firstname') === payload.firstname,
    });
    if (ok) {
      bookingId = res.json('bookingid');
      bookingsCreated.add(1);
    }
  });

  // Without an id the rest of the journey is meaningless, so stop here.
  if (!bookingId) return;

  group('read booking', () => {
    const res = http.get(`${BASE_URL}/booking/${bookingId}`, {
      headers: { Accept: 'application/json' },
      tags: { name: 'GET /booking/:id' },
    });
    check(res, {
      'read: status 200': (r) => r.status === 200,
      'read: dates present': (r) => r.json('bookingdates.checkin') === '2027-03-01',
    });
  });

  group('update booking', () => {
    const res = http.patch(
      `${BASE_URL}/booking/${bookingId}`,
      JSON.stringify({ additionalneeds: 'Late checkout' }),
      { headers: authHeaders, tags: { name: 'PATCH /booking/:id' } },
    );
    check(res, {
      'update: status 200': (r) => r.status === 200,
      'update: field changed': (r) => r.json('additionalneeds') === 'Late checkout',
    });
  });

  group('delete booking', () => {
    const res = http.del(`${BASE_URL}/booking/${bookingId}`, null, {
      headers: authHeaders,
      tags: { name: 'DELETE /booking/:id' },
    });
    // Restful-Booker answers a successful delete with 201.
    check(res, { 'delete: status 201': (r) => r.status === 201 });
  });
}
