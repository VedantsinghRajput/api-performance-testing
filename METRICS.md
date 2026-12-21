# Metrics

Every row is a real run against `https://restful-booker.herokuapp.com`.
"CI" rows ran on GitHub-hosted `ubuntu-latest` runners; "local" rows ran from a
cloud dev container. Regenerate rows with `node scripts/summarize.js`.

## Newman

| Date | Where | Requests | Assertions | Failed | Avg response (ms) | Run |
|---|---|---|---|---|---|---|
| 2026-12-21 | local | 20 | 56 | 0 | 325 | first run on the live API |
| 2026-12-21 | CI | 20 | 56 | 0 | 37 | [50787656309](https://github.com/VedantsinghRajput/api-performance-testing/actions/runs/50787656309) |
| 2026-12-21 | local | 22 | 61 | 0 | n/a | after adding the invalid-dates case |
| 2026-12-21 | CI | 22 | 61 | 0 | 39 | [50788218821](https://github.com/VedantsinghRajput/api-performance-testing/actions/runs/50788218821) |
| 2026-12-21 | CI | 22 | 61 | 0 | 68 | [50788225844](https://github.com/VedantsinghRajput/api-performance-testing/actions/runs/50788225844) |
| 2026-12-21 | CI | 22 | 61 | 0 | 13 | [50789663056](https://github.com/VedantsinghRajput/api-performance-testing/actions/runs/50789663056) |

## k6

| Date | Where | Test | Peak VUs | Requests | req/s | p95 (ms) | avg (ms) | Error rate | Checks | Thresholds | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-21 | local | smoke | 1 | 26 | 4.0 | 39 | 35 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | local | load | 10 | 2737 | 25.8 | 44 | 54 | **17.24%** | 87.07% | p95<1500, err<1% | **FAIL**: token cleared mid-run (see below) |
| 2026-12-21 | local | smoke | 1 | 26 | 4.0 | 49 | 44 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | local | load | 10 | 2906 | 27.6 | 45 | 37 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | smoke | 1 | 26 | 4.6 | 22 | 21 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | load | 10 | 3038 | 28.6 | 32 | 26 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | smoke | 1 | 26 | 3.9 | 62 | 61 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | load | 10 | 2678 | 25.4 | 64 | 63 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | smoke | 1 | 26 | 5.1 | 5 | 4 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | load | 10 | 3302 | 31.2 | 5 | 4 | 0.00% | 100% | p95<1500, err<1% | pass |
| 2026-12-21 | CI | stress | 40 | 9966 | 73.6 | 5 | 22 | 0.00% | 100% | p95<5000, err<10% (abort) | pass |
| 2026-12-21 | CI | smoke | 1 | 26 | 5.0 | 8 | 7 | 0.00% | 100% | **p95<1 (deliberate)** | **FAIL** (gate proof, exit 99) |

### Thresholds and why

Baseline at 10 VUs across 3 CI runs: p95 between 5 and 64 ms, 0% errors.
Chosen gate (`k6/config.js`):

- `http_req_duration p(95) < 500 ms`: about 8x the slowest baseline. The API is a free
  shared Heroku app whose latency swings between runs (5 ms to 64 ms above), so a
  tight number would fail on noise. 500 ms still catches a real slowdown or a cold start.
- `http_req_failed rate < 1%` and `checks rate > 99%`: the baseline is 0% errors, so any
  real failure pattern breaks the build, while one stray network error does not.

### Stress result

Up to 40 VUs (about 74 req/s) the API showed no errors and no latency growth
(p95 5 ms). No breaking point was found within the limit we set for a public
service; the test was not pushed further on purpose.

## Findings log

- **Token cleared mid-test (2026-12-21, local load run).** 472 of 2737 requests
  failed: `PATCH`/`DELETE` started returning 403 partway through while using one
  token shared from `setup()`. Likely cause: Restful-Booker's periodic data reset.
  Fix: each VU keeps its own token and logs in again once on a 403
  (`token_refreshes` counter). The next local and CI load runs had 0% errors.

## Summary

- Newman: 22 requests, 61 assertions, 0 failures (latest CI run)
- k6 load (10 VUs): ~25-31 req/s, p95 5-64 ms, 0% errors in CI
- k6 stress: peak 40 VUs, 73.6 req/s, p95 5 ms, 0% errors
- API defects documented: 5 (README) + 1 test-design finding above
- Flaky tests found/fixed: 1 (token expiry under load)
