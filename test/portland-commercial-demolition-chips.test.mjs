// Portland commercial DEMOLITION: Type chips, and the 20 Apartments/Condos demolitions the shared residential gate DROPS (founder ruling 2026-12-04).
// Run: node test/portland-commercial-demolition-chips.test.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d === undefined ? '' : '  ' + JSON.stringify(d))); } };
global.window = { HS: {}, HS_CONFIG: {}, supabase: { createClient: () => ({}) } };
for (const f of ['templates', 'project-type', 'residential-qualify', 'map']) await import(join(ROOT, 'lib', f + '.js'));
const HS = global.window.HS;
const reg = JSON.parse(readFileSync(join(ROOT, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const e = reg.arcgis.find((x) => x.registry_id === 'portland-commercial-demolition-permits');
const fx = JSON.parse(readFileSync(join(ROOT, 'fixtures/portland-commercial/demo-sample.json'), 'utf8')).features.map((f) => f.attributes);
const CHIP = { 'Business': 'commercial', 'Mercantile': 'commercial', 'Hotel/Motel': 'commercial', 'Factory/Industrial': 'industrial', 'Storage': 'industrial', 'Hazardous': 'industrial', 'Institutional': 'civic', 'Educational': 'civic', 'Assembly': 'other' };
const titleOf = (a) => ['Demolition', a.TYPE, a.DESCRIPTION].filter(Boolean).join(' ').slice(0, 120);
const marker = (a) => HS.resolveTrackerMarker({ use_type: e.type_map[a.TYPE], label: titleOf(a), title: titleOf(a), type_raw: a.TYPE, source_registry_id: e.registry_id, bucket: 'approved', type: 'approved' }, (s) => (s && s.registry_id) || '');
for (const [src, want] of Object.entries(CHIP)) {
  const a = fx.find((x) => x.TYPE === src);
  if (!a) { console.log(`SKIP — ${src}: no in-window fixture row`); continue; }
  ok(marker(a).typeKey === want, `${src} -> ${e.type_map[src]} -> chip "${want}"`, marker(a).typeKey);
}
const CUT = Date.parse('2026-12-04') - 730 * 864e5; // window as measured at capture
const apts = fx.filter((a) => a.TYPE === 'Apartments/Condos (3 or more units)' && (a.ISSUED || a.INTAKECOMPLETEDATE) >= CUT);
ok(apts.length === 20, 'fixture holds all 20 in-window Apartments/Condos demolitions', apts.length);
const verdicts = apts.map((a) => HS.residentialActivity({ name: titleOf(a), type_raw: a.TYPE, source_registry_id: e.registry_id }).verdict);
ok(verdicts.every((v) => v === 'ROUTINE'), 'all 20 are dropped by the shared gate (ROUTINE) — pinned, not forced through', [...new Set(verdicts)]);
ok(!Object.keys(HS.RESIDENTIAL_FAMILY_RULES || {}).includes(e.registry_id) && !readFileSync(join(ROOT, 'lib/residential-qualify.js'), 'utf8').includes('portland-commercial-demolition-permits'), 'no family rule exists for the demolition source');
const cons = reg.arcgis.find((x) => x.registry_id === 'portland-commercial-construction-permits');
for (const [nm, en] of [['construction', cons], ['demolition', e]]) {
  const cs = (en.coverage || []).map((c) => c.state + '/' + c.county);
  ok(['OR/Multnomah', 'OR/Washington', 'OR/Clackamas'].every((c) => cs.includes(c)), `${nm} coverage names Multnomah, Washington and Clackamas (97222 holds Portland permits; founder 2026-12-07)`, cs);
}
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
