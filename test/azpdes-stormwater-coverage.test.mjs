// Arizona ADEQ construction stormwater (AZPDES CGP + De Minimis) — founder ruling 2026-12-11.
//   every record is stage "approved" from the registry's own status_const (ADEQ's A / I letter is never read);
//   a termination date is written as "Stormwater coverage ended on <date>" and never as completed / built / finished;
//   a facility name is kept only with an organisation or project marker; a private home drops the record; ADDRESS and PHONE are never requested.
// Run: node test/azpdes-stormwater-coverage.test.mjs
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const ok = (name, cond, detail) => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.error(`  ✗ ${name}${detail ? '\n     ' + detail : ''}`); } };

const { facilityNameVerdict, coverageTitle, humanDay } = await import('../supabase/functions/get-address-report/sources/stormwater-coverage.ts');
const { arcgisForZip } = await import('../supabase/functions/get-address-report/sources/arcgis.ts');
const reg = JSON.parse(readFileSync(new URL('../supabase/functions/get-address-report/jurisdiction-registry.json', import.meta.url), 'utf8'));
const ids = ['azpdes-cgp-construction-stormwater', 'azpdes-dmgp-de-minimis-stormwater'];
const entries = ids.map(id => reg.arcgis.find(e => e.registry_id === id));

console.log('1. the name rule');
ok('"Crabtree Residence" is a private home', facilityNameVerdict('Crabtree Residence') === 'private_home');
ok('"Lindbergh Arena at Crabtree Residence" is a private home (home marker wins)', facilityNameVerdict('Lindbergh Arena at Crabtree Residence') === 'private_home');
ok('"Pyramid Peak WTP" carries a project marker, kept', facilityNameVerdict('Pyramid Peak WTP') === 'keep');
ok('"Center Pointe Vistoso" kept', facilityNameVerdict('Center Pointe Vistoso') === 'keep');
ok('"The Residences at Vistoso Phase 2" (plural, multi-unit) is not a home', facilityNameVerdict('The Residences at Vistoso Phase 2') === 'keep');
ok('"Residence Inn" is not a home', facilityNameVerdict('Residence Inn Oro Valley Project') === 'keep');
ok('"TSMC" has no marker: name withheld, record stays', facilityNameVerdict('TSMC') === 'withhold');
ok('an id-like name "219-47-018A" is withheld', facilityNameVerdict('219-47-018A') === 'withhold');
ok('blank name is withheld', facilityNameVerdict('  ') === 'withhold' && facilityNameVerdict(null) === 'withhold');
ok('"Smith Family Trust" is a private home', facilityNameVerdict('Smith Family Trust') === 'private_home');

console.log('2. the text');
ok('humanDay formats an ISO day', humanDay('2026-05-26') === 'May 26, 2026');
ok('humanDay never invents', humanDay('garbage') === null && humanDay(null) === null);
const t = coverageTitle('Pyramid Peak WTP', 'g', '2026-05-26');
ok('ended text is exact', t === 'Pyramid Peak WTP · Stormwater coverage ended on May 26, 2026', t);
ok('no termination date: no ended text', coverageTitle('Pyramid Peak WTP', 'g', null) === 'Pyramid Peak WTP');
ok('a withheld name uses the generic title', coverageTitle(null, 'Construction stormwater permit (AZPDES CGP)', null) === 'Construction stormwater permit (AZPDES CGP)');
ok('a long name is cut, the date text survives the 120-character label cut', coverageTitle('X '.repeat(200), 'g', '2026-05-26').endsWith('Stormwater coverage ended on May 26, 2026') && coverageTitle('X '.repeat(200), 'g', '2026-05-26').length <= 120);
ok('the words completed / built / finished never appear', !/completed|built|finished/i.test(t));

console.log('3. end to end through the shipped connector (stubbed ADEQ server)');
const feat = (id, name, activity, term, extra = {}) => ({ attributes: { OBJECTID: id, AZNPDES_NUMBER: 'AZG2020-00' + id, FACILITY_NAME: name, ACTIVITY: activity,
  APPROVAL_DATE: Date.UTC(2025, 3, 2), TERM_CANCEL_DATE: term, ZIP_CODE: '85083', ADDRESS: '1 SECRET ST', PHONE: '6025551212', ...extra },
  geometry: { x: -112.17, y: 33.7 } });
const feats = [
  feat(1, 'Pyramid Peak WTP', 'A', null),                              // an A row, no termination date
  feat(2, 'Roche Tucson Project Phase 2', 'I', Date.UTC(2026, 4, 26)),  // an I row with a termination date
  feat(3, 'Crabtree Residence', 'A', null),                            // a private home: dropped
  feat(4, 'TSMC', 'I', null),                                          // no marker: name withheld
];
const seen = [];
const stub = async (url, init) => { seen.push(String(url) + ' ' + (init?.body ? String(init.body) : ''));
  return new Response(JSON.stringify({ objectIdFieldName: 'OBJECTID', geometryType: 'esriGeometryPoint', fields: [], features: feats, exceededTransferLimit: false }), { status: 200, headers: { 'content-type': 'application/json' } }); };
const az = [{ state: 'AZ', county: 'Maricopa' }];
const deps = { fetch: stub, zipCentroid: { lat: 33.7, lng: -112.17 } };
const run = await arcgisForZip('85083', az, [entries[0]], deps);
const rep = run.reports[0], recs = run.sites;
const by = n => recs.find(r => r.case_number === 'AZG2020-00' + n);
ok('the A row is emitted at stage approved', by(1)?.bucket === 'approved' && by(1)?.type === 'approved', JSON.stringify(by(1)));
ok('the I row is emitted at stage approved too (the letter is never read)', by(2)?.bucket === 'approved' && by(2)?.type === 'approved');
ok('neither row is operating / built', recs.every(r => r.bucket !== 'operating' && r.type !== 'built'));
ok('the I row text ends "Stormwater coverage ended on May 26, 2026"', by(2)?.title === 'Roche Tucson Project Phase 2 · Stormwater coverage ended on May 26, 2026', by(2)?.title);
ok('the A row has no ended text', by(1)?.title === 'Pyramid Peak WTP');
ok('the Crabtree record is not emitted', !recs.some(r => /crabtree/i.test(JSON.stringify(r))) && by(3) === undefined);
ok('...and the drop is counted, never named', rep.private_home_dropped === 1 && !JSON.stringify(rep).toLowerCase().includes('crabtree'));
ok('the no-marker name is withheld: generic title, counted', by(4)?.title === 'Construction stormwater permit (AZPDES CGP)' && rep.name_withheld === 1, by(4)?.title);
ok('no record text carries the withheld name', !JSON.stringify(by(4)).includes('TSMC'));
ok('the stage status is the registry constant, shown as the publisher_stage_unpublished kind (status_raw = "approved")', recs.every(r => r.status_raw === 'ADEQ stormwater permit coverage approved'));
ok('Development type and the ADEQ dataset link, dataset precision', recs.every(r => r.use_type === 'Development' && r.record_url_precision === 'dataset' && /azdeq\.gov/.test(r.record_url)));
ok('every row read is accounted for: fetched = emitted + dropped', rep.fetched === rep.emitted + rep.private_home_dropped + rep.blank_status + rep.no_record_url + (rep.excluded_by_status.reduce((a, x) => a + x.count, 0)) + (rep.unmapped_statuses.reduce((a, x) => a + x.count, 0)), JSON.stringify({ f: rep.fetched, e: rep.emitted, p: rep.private_home_dropped }));
const reqs = seen.join('\n');
ok('the request never asks for ADDRESS, PHONE or ACTIVITY', !/ADDRESS|PHONE|ACTIVITY/.test(reqs), reqs.slice(0, 400));
ok('the request is scoped by the ZIP prefix', /ZIP_CODE\+LIKE\+%2785083%25%27|ZIP_CODE%20LIKE|ZIP_CODE LIKE '85083%'/i.test(decodeURIComponent(reqs).replace(/\+/g, ' ')) , decodeURIComponent(reqs).slice(0, 300));
ok('no record carries an ADDRESS or PHONE value', !JSON.stringify(recs).includes('SECRET') && !JSON.stringify(recs).includes('6025551212'));
const off = await arcgisForZip('85083', az, [{ ...entries[0], stormwater_coverage: undefined }], deps);
ok('option absent ⇒ nothing dropped, no ended text (inert for every other entry)', off.reports[0].private_home_dropped === 0 && off.sites.length === 4 && off.sites.every(r => !/ended on/.test(r.title)));

console.log('4. the registry entries');
for (const e of entries) {
  ok(`${e.registry_id}: Arizona only`, e.coverage.length === 1 && e.coverage[0].state === 'AZ' && !e.coverage[0].county);
  ok(`${e.registry_id}: stage is the registry constant approved, not a publisher word`, e.status_const === 'ADEQ stormwater permit coverage approved' && e.status_to_bucket.approved.includes(e.status_const) && !e.column_map.status_raw);
  ok(`${e.registry_id}: ACTIVITY, ADDRESS and PHONE are not requested or mapped`, !JSON.stringify(e.column_map).match(/ACTIVITY|ADDRESS|PHONE/) && !e.out_fields.some(c => /ACTIVITY|ADDRESS|PHONE|RCO_|DRO_/.test(c)));
  ok(`${e.registry_id}: the termination date column is read`, e.stormwater_coverage.terminated === 'TERM_CANCEL_DATE' && e.out_fields.includes('TERM_CANCEL_DATE'));
  ok(`${e.registry_id}: the option is declared on the arcgis connector`, /stormwater_coverage\?:/.test(readFileSync(new URL('../supabase/functions/get-address-report/sources/arcgis.ts', import.meta.url), 'utf8')));
}
const others = reg.arcgis.filter(e => e.stormwater_coverage && !ids.includes(e.registry_id));
ok('no other entry uses the option (Arizona only; another state needs a new ruling)', others.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
