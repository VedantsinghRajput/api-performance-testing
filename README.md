# api-performance-testing

[![API and performance tests](https://github.com/VedantsinghRajput/api-performance-testing/actions/workflows/api-perf.yml/badge.svg)](https://github.com/VedantsinghRajput/api-performance-testing/actions/workflows/api-perf.yml)

Functional API tests (Postman + Newman) and performance tests (k6) for a public
practice API, wired into GitHub Actions as a **quality gate**: if an API test fails
or a k6 threshold is breached, the build fails.

## Target API

**[Restful-Booker](https://restful-booker.herokuapp.com/apidoc/index.html)**
(`https://restful-booker.herokuapp.com`), a free hotel-booking API published for
testing practice. It has token auth, Basic auth and full CRUD, which gives real
positive and negative cases. It is a shared public service, so all load is kept
small and short (see [Known limitations](#known-limitations)).

## What is tested

**Postman / Newman** (`postman/`), 22 requests, 61 assertions, grouped by feature:

| Folder | Covers |
|---|---|
| 01 Health | `GET /ping` is up |
| 02 Auth | token for valid credentials; wrong password and empty body get no token |
| 03 Bookings - Create | valid booking (schema, headers, echoed body); missing field; malformed JSON; invalid dates and negative price |
| 04 Bookings - Read | list (schema, contains new id), get by id (schema, business rule checkout > checkin), filter by name, unknown id → 404 |
| 05 Bookings - Update | `PUT` with token cookie, `PATCH` with Basic auth, no auth → 403, bad token → 403, rejected updates changed nothing |
| 06 Bookings - Delete | no auth → 403, delete, deleted booking → 404, delete again |

Every request also checks response time against `maxResponseTime` (collection-level test).

**k6** (`k6/`): one user journey, *create → read → patch → delete*, so test data is cleaned up.

| Script | Load | Purpose |
|---|---|---|
| `smoke.js` | 1 VU, 5 iterations | scripts and API work |
| `load.js` | ramp to 10 VUs, hold 1 min | expected load |
| `stress.js` | 10 → 20 → 30 → 40 VUs | find where it degrades; aborts if errors pass 10% |

Checks on status and body, custom metrics `booking_create_duration` (Trend),
`bookings_created` and `token_refreshes` (Counters), thresholds in `k6/config.js`.

## Tech stack

Postman (collection v2.1), Newman 6, newman-reporter-htmlextra, k6 1.x, Node.js 22, GitHub Actions.

## Setup and run

Needs Node.js 22+ and [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/).

```bash
git clone https://github.com/VedantsinghRajput/api-performance-testing.git && cd api-performance-testing
npm ci
npm run test:api      # Newman: HTML report in reports/newman-report.html
npm run perf:smoke    # k6 smoke (also perf:load, perf:stress)
node scripts/summarize.js   # Markdown result rows for METRICS.md
```

The collection can also be imported into the Postman app together with
`postman/restful-booker.postman_environment.json`. Run the folders in order.

## CI quality gate

`.github/workflows/api-perf.yml` runs on every push and pull request:

1. **Newman** runs the collection. Any failed assertion fails the job.
2. **k6** runs only if Newman passed: smoke, then load. A breached threshold makes
   k6 exit non-zero, which fails the build.
3. Stress runs on demand (*Run workflow* → *run_stress*).

Reports are uploaded as artifacts, and result rows appear in the run summary and as annotations.

**Gate proven once:** the p95 threshold was set to an impossible 1 ms in commit
`d342690`. [Run 50789663056](https://github.com/VedantsinghRajput/api-performance-testing/actions/runs/50789663056)
failed on the k6 smoke test (exit code 99, thresholds crossed) and the load test never
ran. The threshold was then restored to 500 ms. See `METRICS.md` for how the
thresholds were chosen.

## API defects found

The tests assert the API's **actual** behaviour so the suite stays green, and the
test names flag each one. Observed on the live API:

| # | Request | Expected | Actual |
|---|---|---|---|
| 1 | `POST /auth` with wrong password | 401 | 200 with `{"reason":"Bad credentials"}` |
| 2 | `POST /booking` missing `firstname` | 400 | 500 Internal Server Error |
| 3 | `POST /booking` checkout before checkin, price -50 | 400 | 200, stored as sent |
| 4 | `DELETE /booking/:id` success | 200 / 204 | 201 Created |
| 5 | `DELETE` an already-deleted booking | 404 | 405 Method Not Allowed |
| 6 | Long load test with one shared token | token stays valid | in one 10-VU run, `PATCH`/`DELETE` began returning 403 partway through (472 of 2737 requests failed). Likely the API's periodic data reset clearing tokens. The k6 helpers now re-login once on 403 and count it in `token_refreshes`. |

## Sample reports

![Newman HTML report: 22 requests, 61 assertions, 0 failures](docs/newman-report.png)

Example outputs from a real run are in [`reports/examples/`](reports/examples/):
the Newman HTML report (`newman-report.html`, open in a browser) and the k6 JSON summaries.

## Folder structure

```
postman/      collection + environment (public demo credentials only)
k6/           config.js (URL, thresholds), helpers.js (journey, metrics), smoke/load/stress
scripts/      summarize.js: turns JSON reports into METRICS.md rows
reports/      generated reports (gitignored); real example outputs in reports/examples/
.github/workflows/api-perf.yml
METRICS.md    results of every recorded run
```

## Known limitations

- Shared public API: other people's traffic and Heroku's hosting affect latency,
  and the data is reset periodically. Numbers vary between runs.
- Load is kept deliberately small (10 VUs load, 40 VUs max stress, under 3 minutes)
  to be polite to a free service, so this measures the test setup more than the
  real capacity of a production system.
- CI runners and the API are both in the US, so CI latency is lower than from India.
- `GET /booking` returns every booking in the database, so it is in the Newman suite but not in the k6 journey.
