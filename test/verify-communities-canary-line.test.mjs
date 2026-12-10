import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canaryLine } from '../scripts/lib/canary-line.mjs';

const canary = new Set(['84302', '78617', '99501']);
const walked = [{ zip: '84302' }, { zip: '78617' }, { zip: '01002' }];
assert.equal(canaryLine(walked, [], canary), '- Canary ZIPs walked: **2** of 3; canary failures: **0**');
assert.equal(
  canaryLine(walked, ['UT 84302 (Brigham City): bad', 'MA 01002 (Amherst): bad', 'TX 78617 (Del Valle): a', 'unmaterialized 78617: b'], canary),
  '- Canary ZIPs walked: **2** of 3; canary failures: **3** (78617, 84302)');
assert.equal(canaryLine(walked, ['MA 01002 (Amherst): 184302 is not a zip'], canary).includes('failures: **0**'), true);
// wired into the summary, quarter mode only
const src = readFileSync(new URL('../scripts/verify-communities.mjs', import.meta.url), 'utf8');
assert.ok(src.includes("ROTATE === 'quarter' ? [canaryLine(walked, fails, canaryZips)] : []"));
console.log('canary-line: ok');
