// The 12 Portland commercial-construction TYPE values land on exactly these Map 1 Type chips (founder condition, 2026-12-04).
// Drives the page's own resolver (HS.resolveTrackerMarker) with the registry's own type_map, no copy of either.
// Run: node test/portland-commercial-chips.test.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d === undefined ? '' : '  ' + JSON.stringify(d))); } };
global.window = { HS: {}, HS_CONFIG: {}, supabase: { createClient: () => ({}) } };
for (const f of ['templates', 'project-type', 'map']) await import(join(ROOT, 'lib', f + '.js'));
const HS = global.window.HS;
const reg = JSON.parse(readFileSync(join(ROOT, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
const e = reg.arcgis.find((x) => x.registry_id === 'portland-commercial-construction-permits');
const CHIP = {
  'Apartments/Condos (3 or more units)': 'residential', 'Rowhouse (3 or more units)': 'residential', 'Special Residential': 'residential',
  'Business': 'commercial', 'Mercantile': 'commercial', 'Hotel/Motel': 'commercial',
  'Factory/Industrial': 'industrial', 'Storage': 'industrial', 'Hazardous': 'industrial',
  'Institutional': 'civic', 'Educational': 'civic',
  'Assembly': 'other',                     // "Development" is the generic member: it draws as "Other project"
};
ok(Object.keys(e.type_map).length === 12 && Object.keys(CHIP).every((k) => k in e.type_map), 'the entry maps exactly the 12 TYPE values the layer publishes');
for (const [src, want] of Object.entries(CHIP)) {
  const name = src + ' NEW BUILDING';
  const m = HS.resolveTrackerMarker({ use_type: e.type_map[src], label: name, title: name, type_raw: src, source_registry_id: e.registry_id, bucket: 'approved', type: 'approved' }, (s) => (s && s.registry_id) || '');
  ok(m.typeKey === want, `${src} -> ${e.type_map[src]} -> chip "${want}"`, m.typeKey);
}
ok(!Object.values(CHIP).includes('facility') && !Object.values(CHIP).includes('datacenter'), 'no type lands on the regulated-facility or data-center chip');
console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
