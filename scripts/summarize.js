// Turns the JSON reports in /reports into Markdown rows for METRICS.md
// and for the GitHub Actions job summary.
// Usage: node scripts/summarize.js              -> Markdown tables
//        node scripts/summarize.js --annotate   -> one GitHub Actions notice per row,
//                                                  visible on the run page and via the API
const fs = require('fs');
const path = require('path');

const REPORTS = path.join(__dirname, '..', 'reports');
const read = (file) => {
  const full = path.join(REPORTS, file);
  return fs.existsSync(full) ? JSON.parse(fs.readFileSync(full, 'utf8')) : null;
};
const today = new Date().toISOString().slice(0, 10);
const lines = [];

const newman = read('newman-summary.json');
if (newman) {
  const s = newman.run.stats;
  lines.push('### Newman');
  lines.push('| Date | Suite | Requests | Assertions | Failed assertions | Avg response (ms) |');
  lines.push('|---|---|---|---|---|---|');
  lines.push(`| ${today} | newman | ${s.requests.total} | ${s.assertions.total} | ${s.assertions.failed} | ${Math.round(newman.run.timings.responseAverage)} |`);
  lines.push('');
}

const k6Rows = [];
for (const test of ['smoke', 'load', 'stress']) {
  const summary = read(`k6-${test}-summary.json`);
  if (!summary) continue;
  const m = summary.metrics;
  // A threshold value of true means it was breached.
  const breached = Object.values(m).some((metric) =>
    Object.values(metric.thresholds || {}).some((failed) => failed === true));
  k6Rows.push(`| ${today} | ${test} | ${m.vus_max.max} | ${m.http_reqs.count} | ${m.http_reqs.rate.toFixed(1)} | ` +
    `${Math.round(m.http_req_duration['p(95)'])} | ${Math.round(m.http_req_duration.avg)} | ` +
    `${(m.http_req_failed.value * 100).toFixed(2)}% | ${(m.checks.value * 100).toFixed(2)}% | ${breached ? 'FAIL' : 'pass'} |`);
}
if (k6Rows.length) {
  lines.push('### k6');
  lines.push('| Date | Test | Peak VUs | Requests | req/s | p95 (ms) | avg (ms) | Error rate | Checks passed | Thresholds |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  lines.push(...k6Rows);
}

if (process.argv.includes('--annotate')) {
  // Data rows start with the date; headers and separators are skipped.
  for (const row of lines.filter((l) => l.startsWith(`| ${today}`))) {
    console.log(`::notice title=Test results::${row}`);
  }
} else {
  console.log(lines.join('\n'));
}
