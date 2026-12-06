// The workflow's shell quarter (date +%j with 10# so 008/099 are not octal) must equal walk-select's dayOfYearUTC % 4.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dayOfYearUTC } from '../scripts/lib/walk-select.mjs';

for (const j of [8, 9, 18, 99, 340]) {
  const d = new Date(Date.UTC(2026, 0, j));
  const pad = String(dayOfYearUTC(d)).padStart(3, '0');
  const sh = execFileSync('bash', ['-c', `echo $(( 10#${pad} % 4 ))`]).toString().trim();
  assert.equal(Number(sh), dayOfYearUTC(d) % 4, `day ${j}`);
}
const wf = readFileSync(new URL('../.github/workflows/verify-communities.yml', import.meta.url), 'utf8');
assert.ok(wf.includes('10#$(date -u +%j) % 4'), 'quarter uses 10#');
assert.ok(wf.includes('-lt 540') && wf.includes('-gt 630'), 'window 09:00-10:30 UTC');
assert.ok(wf.includes('::warning title=verify-communities skipped::') && wf.includes('GITHUB_STEP_SUMMARY'));
console.log('verify-communities quiet-window: ok');
