// The ZIP page's "projects on record" link must not read a completed road project as a
// current development record (99128: one 2022 WSDOT chip seal beside "no development found").
// Runs the SHIPPED label function. Copy only: the link target, the list page and the build
// rules are untouched, and a ZIP with any other project keeps "All N projects on record".
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS —', m); } else { fail++; console.error('FAIL —', m); } };
const py = `
import sys, json
sys.path.insert(0, 'scripts')
import gen_zip_pages as g
cases = json.loads(sys.stdin.read())
print(json.dumps([g.completed_road_label(c) for c in cases]))
`;
const road = (o = {}) => ({ type: 'Roads & infrastructure', lifecycle: 'Operating / built', date: '2022-08-10',
  source: 'Washington State Department of Transportation (WSDOT)', ...o });
const cases = [
  [road()],                                                   // 0: the 99128 record
  [road(), road({ date: '2019-03-01' })],                     // 1: two, a span of years
  [road({ source: 'Hennepin County Public Works' })],         // 2: not a state DOT: no "state"
  [road(), road({ type: 'Residential' })],                    // 3: mixed type: unchanged
  [road({ lifecycle: 'Proposed' })],                          // 4: not completed: unchanged
  [road({ date: '' })],                                       // 5: no date: no parenthesis
  [],                                                         // 6: none
];
const r = spawnSync('python3', ['-I', '-c', py], { cwd: root, input: JSON.stringify(cases), encoding: 'utf8' });
ok(r.status === 0, 'the shipped function runs' + (r.status ? ': ' + r.stderr.slice(-300) : ''));
const out = JSON.parse(r.stdout || '[]');
ok(out[0] === '1 completed state road project (2022)', 'one completed state road project: ' + out[0]);
ok(out[1] === '2 completed state road projects (2019–2022)', 'two give a plural and a span: ' + out[1]);
ok(out[2] === '1 completed road project (2022)', 'a non-state source is not called "state": ' + out[2]);
ok(out[3] === null && out[4] === null && out[6] === null, 'any other mix keeps the standard wording');
ok(out[5] === '1 completed state road project', 'no date, no parenthesis: ' + out[5]);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
