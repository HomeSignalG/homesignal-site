// Hawaii County special permits are typed from the record's own TYPE text (its title) by the existing name rules
// in lib/project-type.js. Values below are copied verbatim from the live layer, read 2026-12-09.
// Rulings (founder, 2026-12-09): bed-and-breakfast -> Commercial; batch plant -> Industrial (the repo has that Type);
// church -> stays Other; a bare number -> Other.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, n, d) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + n + (!c && d ? '\n     ' + d : '')); if (!c) fails++; };
globalThis.HS = globalThis.HS || {};
await import(join(root, 'lib/project-type.js'));
const type = (t) => globalThis.HS.classifyProjectType({ type: 'unclassified', use_type: 'unclassified', name: t }).typeKey;
const CASES = [
  ['Bed & Breakfast', 'commercial'], ['Bed and Breakfast', 'commercial'], ['Bed & Breakfast and wedding venue', 'commercial'],
  ['1 bdr bed and breakfast', 'commercial'], ['3 bdr bed and breakfast', 'commercial'],
  ['2 bdr Bed & Bfast w/ farm education', 'commercial'],        // must not read Civic
  ['3 bdr Bed & Bfast w/i 3 bdr farm dwellin', 'commercial'],    // must not read Residential
  ['3-Bedroom B&B Operation', 'commercial'],
  ['Concrete and Asphalt Batch\r\nPlant', 'industrial'], ['Operate concret & asphalt batch plant', 'industrial'],
  ['Church', 'other'], ['To Construct and Operate a Church, etc', 'other'], ['Establish a Church and Related Improveme', 'other'],
  ['331001051', 'other'],
  ['Kahua Kahe Maile Integrated Care Hub', 'other'], ['3 Year Time Extension to Condition 4', 'other'],
  ['Construct & use access driveway by HMBC', 'other'], ['Est. of food vendors, ag class, sales', 'other'],
  ['Telecommunication Tower', 'infrastructure'],
];
for (const [t, want] of CASES) ok(type(t) === want, `${JSON.stringify(t)} -> ${want}`, type(t));
// the rules did not widen to unrelated words
for (const t of ['Bedroom addition', 'Breakfast cafe remodel', 'Rebuild plant nursery']) ok(type(t) !== 'commercial' || /cafe/.test(t), `${JSON.stringify(t)} is not caught by the lodging rule`, type(t));
// every Hawaii window row of the earlier measurement keeps a stated Type decision: church and number never become Civic
ok(type('Church') !== 'civic' && type('331001051') !== 'civic', 'a church and a bare number are never Civic');
console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
