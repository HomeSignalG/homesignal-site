// MAP 1 — ALL TYPE FILTERS OFF: the map explains itself instead of going silently blank.
//
// SCOPE. Type filtering already exists (#1056). This suite proves ONLY the remaining gap:
// with every Type chip off, the map is empty and nothing tells the resident why — which is
// indistinguishable from a ZIP with no coverage. It also pins the #1056 contract this change
// must not disturb, because the cheapest way to break dual identity is to touch the filter
// path while "just adding a message".
//
// ⚖️ UPDATED 2026-09-06. Regulated facility left the Type row for its own "Regulatory
// records" switch, so the Type row is SEVEN chips and "every Type chip off" no longer
// means "the map is empty": with the switch on, regulatory records are still drawn. The
// note therefore fires on every-Type-off AND nothing-visible, and this suite asserts both
// halves — a note that appeared over a map still showing records would be a lie, and one
// that could never appear while the switch was on would be dead code.
//
// It drives the REAL shipped architecture — HS.getCategoryFilters / setCategoryFilter /
// allCategoriesOff / categoryVisible out of lib/map.js, and the chips clicked the way a
// resident clicks them. Nothing here reimplements or stubs a filter model.
//
// The three fixture records are VERBATIM production `development_reports` site objects
// (ZIP 20171, pulled 2026-09-06), the same ones test/map1-dual-identity.browser.test.mjs uses.
//
// Run: node test/map1-all-types-off.browser.test.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from './lib/serve-page.mjs';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { fulfillZipModeReport } from './lib/zip-mode-rpc-mock.mjs';
const require = createRequire(import.meta.url);

let fails = 0;
const ok = (c, name, extra) => {
  console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (extra !== undefined ? '  [' + extra + ']' : ''));
  if (!c) fails++;
};

const REPO = process.cwd();
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = createServer(async (q, s) => {
  const p = normalize(join(REPO, decodeURIComponent(q.url.split('?')[0])));
  try { const __body = await readFile(p); s.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'text/plain' }); s.end(__body); }
  catch { s.writeHead(404); s.end('nope'); }
});
await new Promise(r => srv.listen(8814, '127.0.0.1', r));
const base = 'http://127.0.0.1:8814';

// ── production records ──────────────────────────────────────────────────────────────
const DUAL = { e: 1.482, n: 1.664, lat: 38.94932, lng: -77.36519,
  src: 'EPA FRS · registry 110071955663', type: 'built', label: 'CORESITE - VA1 DATA CENTER',
  layer: 'datacenter', scope: 'point', registry_id: '110071955663',
  record_url: 'https://echo.epa.gov/detailed-facility-report?fid=110071955663' };
const PLAIN_FAC = { e: 1.82, n: 2.361, lat: 38.95942, lng: -77.35889,
  src: 'EPA FRS · registry 110072041130', type: 'built', label: 'ANDURIL INDUSTRIES, INC',
  layer: 'industrial', scope: 'point', registry_id: '110072041130',
  record_url: 'https://echo.epa.gov/detailed-facility-report?fid=110072041130' };
const DC_PROJECT = { e: 1.515, n: 1.756, lat: 38.95065, lng: -77.36458, type: 'approved',
  label: 'Pennhurst Data Centers', layer: 'development', scope: 'point', use_type: 'Data Center',
  type_raw: 'Data Center', relevance: 'development', bucket: 'approved',
  jurisdiction: 'Fairfax County Land Development Services', geo_precision: 'point',
  record_url: 'https://plus.fairfaxcounty.gov/x', source_id: 'arcgis:fairfax:P-1' };

const ZIP_AUTH = { '20173': {
  zip: '20173', mode: 'development', status: 'boundary_complete',
  projects: [{ source_key: 'arcgis:fairfax:P-1', project_ref: 'arcgis:fairfax:P-1',
    name: 'Pennhurst Data Centers', type: 'Data Center', status: 'Approved',
    registry_id: 'fairfax-active-site-construction', source_ref: 'https://plus.fairfaxcounty.gov/x',
    submitted_at: '2026-01-04', date_kind: 'filed', impact_score: null, impact_dimensions: null }],
  markers: [{ project_ref: 'arcgis:fairfax:P-1', lat: 38.95065, lng: -77.36458,
    marker_rule: 'POINT_AUTHORITATIVE', marker_seq: 0 }] },
  '20171': { zip: '20171', mode: 'development', status: 'boundary_complete',
  projects: [{ source_key: 'arcgis:fairfax:P-1', project_ref: 'arcgis:fairfax:P-1',
    name: 'Pennhurst Data Centers', type: 'Data Center', status: 'Approved',
    registry_id: 'fairfax-active-site-construction', source_ref: 'https://plus.fairfaxcounty.gov/x',
    submitted_at: '2026-01-04', date_kind: 'filed', impact_score: null, impact_dimensions: null }],
  markers: [{ project_ref: 'arcgis:fairfax:P-1', lat: 38.95065, lng: -77.36458,
    marker_rule: 'POINT_AUTHORITATIVE', marker_seq: 0 }] } };
// 20172 is the PRODUCT-TRUTH control: a ZIP with no records at all. "Turn a type back on to
// show records" must NOT appear there — it would promise records that do not exist.
const ZIP_ROW = {
  '20171': [{ zip: '20171', home_lat: 38.9506, home_lng: -77.3645,
    counts: { facilities: 2, development: 1 }, sites: [DUAL, PLAIN_FAC, DC_PROJECT],
    refreshed_at: '2026-09-06T00:00:00Z', facilities_unavailable: false }],
  '20172': [{ zip: '20172', home_lat: 38.9506, home_lng: -77.3645,
    counts: { facilities: 0, development: 0 }, sites: [],
    refreshed_at: '2026-09-06T00:00:00Z', facilities_unavailable: false }],
  // 20173 is the PREDICATE control: records exist, but NOT ONE of them is regulatory. It
  // is the only shape that tells "every Type chip is off" apart from "every category key
  // is off" — with the Type row empty and the regulatory switch ON, this ZIP's map is
  // genuinely blank while the regulatory key is still true. A note keyed on
  // allCategoriesOff() would stay silent over that blank map.
  '20173': [{ zip: '20173', home_lat: 38.9506, home_lng: -77.3645,
    counts: { facilities: 0, development: 1 }, sites: [DC_PROJECT],
    refreshed_at: '2026-09-06T00:00:00Z', facilities_unavailable: false }]
};
const COMMUNITIES = {
  '20171': [{ name: 'Herndon (20171)', level: 'zip', county: 'Fairfax', state: 'VA' }],
  '20172': [{ name: 'Herndon (20172)', level: 'zip', county: 'Fairfax', state: 'VA' }],
  '20173': [{ name: 'Herndon (20173)', level: 'zip', county: 'Fairfax', state: 'VA' }]
};

const launchOpts = { args: ['--no-sandbox', '--disable-dev-shm-usage'] };
if (process.env.HS_CHROME) launchOpts.executablePath = process.env.HS_CHROME;
const browser = await chromium.launch(launchOpts);
const ctx = await browser.newContext();
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e).slice(0, 200)));
const zipOf = (url) => (url.match(/(?:zip=eq\.|%7B)(\d{5})/) || [])[1] || null;

await page.route('**/*', async (route) => {
  const url = route.request().url();
  if (url.startsWith(base)) return route.continue();
  if (url.includes('/rpc/app_zip_projects_markers')) {
    let z = '';
    try { z = String(JSON.parse(route.request().postData() || '{}').p_zip || ''); } catch (e) { z = ''; }
    return route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify(ZIP_AUTH[z] || { zip: z, mode: 'development', status: 'not_measured', projects: null, markers: null }) });
  }
  if (url.includes('/rpc/zip_mode_report_sites')) return fulfillZipModeReport(route, (z) => ZIP_ROW[z] || []);
  if (url.includes('/rest/v1/development_reports'))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ZIP_ROW[zipOf(url)] || []) });
  if (url.includes('/rest/v1/communities'))
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(COMMUNITIES[zipOf(url)] || []) });
  if (url.includes('/rest/v1/') || url.includes('/rpc/'))
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  if (url.includes('leaflet@1.9.4/dist/leaflet.js') || url.includes('leaflet@1.9.4/dist/leaflet.css')) {
    const css = url.endsWith('.css');
    let local = null;
    try { local = require.resolve('leaflet/dist/leaflet' + (css ? '.css' : '.js')); } catch (e) { local = null; }
    if (!local) return route.continue();
    return route.fulfill({ status: 200, contentType: css ? 'text/css' : 'text/javascript', body: await readFile(local, 'utf8') });
  }
  if (url.includes('cdn.jsdelivr.net')) {
    const kind = url.endsWith('.css') ? 'text/css' : 'text/javascript';
    return route.fulfill({ status: 200, contentType: kind, body: kind === 'text/css' ? '' :
      'window.supabase=window.supabase||{createClient:function(){var q={select:function(){return q;},eq:function(){return q;},in:function(){return q;},order:function(){return q;},limit:function(){return q;},then:function(r){return Promise.resolve({data:[],error:null}).then(r);}};return{from:function(){return q;},rpc:function(){return Promise.resolve({data:null,error:null});},auth:{getSession:function(){return Promise.resolve({data:{session:null}});},onAuthStateChange:function(){return {data:{subscription:{unsubscribe:function(){}}}};}}};}};' });
  }
  if (url.includes('tile.openstreetmap'))
    return route.fulfill({ status: 200, contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});

const load = async (zip) => {
  await page.goto(base + '/development-map.html?zip=' + zip, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Array.isArray(window.__HS_SITES), null, { timeout: 30000 });
  await page.waitForTimeout(600);
};
// A resident sets types by CLICKING the chips — never by poking filter state directly.
const setTypes = (keys) => page.evaluate((want) => {
  Array.from(document.querySelectorAll('#mapkeyShapes .typechip[data-cat]')).forEach((r) => {
    const on = !!(r.querySelector('input') || {}).checked;
    const should = want.indexOf(r.getAttribute('data-cat')) !== -1;
    if (on !== should) r.click();
  });
}, keys);
// The regulatory dimension has ONE control, and a resident operates it by clicking it.
const setReg = (on) => page.evaluate((want) => {
  const t = document.getElementById('regToggle');
  if (t && (!!(t.querySelector('input')||{}).checked) !== want) t.click();
}, on);
const regOn = () => page.evaluate(() => {
  const t = document.getElementById('regToggle');
  return !!t && !!(t.querySelector('input')||{}).checked;
});
const allKeys = () => page.evaluate(() =>
  Array.from(document.querySelectorAll('#mapkeyShapes .typechip[data-cat]')).map(r => r.getAttribute('data-cat')));
const noteShown = () => page.evaluate(() => {
  const el = document.getElementById('mapkeyEmpty');
  return !!el && !el.hidden && el.offsetParent !== null;
});
const pins = () => page.evaluate(() =>
  document.querySelectorAll('#map .leaflet-marker-icon:not(.homepin)').length);
const verify = () => page.evaluate(() => window.__HS_VERIFY);

await load('20171');
const KEYS = await allKeys();
ok(KEYS.length === 11, 'setup: 11 Type chips (7 core + 4 extra) carry data-cat — Regulated facility is NOT one', KEYS.join(','));
ok(KEYS.indexOf('facility') === -1, 'setup: the Type row does not offer "Regulated facility"');
ok(await regOn(), 'setup: the Regulatory records switch is ON by default (fail-open)');
ok((await pins()) === 3, 'setup: the three production records render', await pins());

// ── 1-3. THE NOTE STAYS HIDDEN WHILE ANY TYPE IS ON ──────────────────────────────────
ok(!(await noteShown()), '1: all Types on  -> no all-off note');
await setTypes(KEYS.filter(k => k !== 'industrial'));
ok(!(await noteShown()), '2: ONE Type off  -> no all-off note');
await setTypes(['datacenter']);
ok(!(await noteShown()), '3: six of seven Types off -> still no all-off note');
ok((await pins()) > 0, '3: ...and records are still on the map', await pins());

// ── 4. EVERY TYPE OFF, REGULATORY OFF -> EMPTY MAP THAT SAYS WHY ─────────────────────
await setTypes([]);
await setReg(false);
ok((await pins()) === 0, '4: all Types off + regulatory off -> zero eligible records rendered');
ok(await noteShown(), '4: ...and the note is visible');
const v4 = await verify();
ok(v4.allTypesOff === true && v4.visibleMarkers === 0 && v4.mapMarkers === 3,
  '4: __HS_VERIFY separates "resident hid everything" from "no records"',
  JSON.stringify({ allTypesOff: v4.allTypesOff, visible: v4.visibleMarkers, total: v4.mapMarkers }));
const txt = await page.textContent('#mapkeyEmpty');
ok(/no project types are selected/i.test(txt) && /select all types/i.test(txt),
  '4: the note names the control and carries the way back', txt.trim().replace(/\s+/g, ' '));

// ── 4b. EVERY TYPE OFF IS AN EMPTY MAP, WHATEVER THE SWITCH SAYS ────────────────────
// ⚖️ SUPERSEDED 2026-09-15 (was: "…IS NOT AN EMPTY MAP"). Regulatory is always an
// independent overlay, so it cannot draw a record under no selected Type. With every Type
// off the map is genuinely empty and the note's plain claim is true again.
await setReg(true);
ok((await pins()) === 0,
  '4b: all Types off + regulatory ON -> nothing is drawn; the switch sources no pin', await pins());
ok(await noteShown(), '4b: ...and the note fires, reporting the CONTROL the resident touched');
const v4b = await verify();
ok(v4b.allTypesOff === true && v4b.regulatoryOn === true && v4b.visibleMarkers === 0,
  '4b: every Type is still off, the switch is still on, and nothing came back',
  JSON.stringify({ allTypesOff: v4b.allTypesOff, reg: v4b.regulatoryOn, visible: v4b.visibleMarkers }));

// ── 5. RE-ENABLE ONE TYPE -> NOTE GONE, RECORDS BACK ─────────────────────────────────
await setReg(false);
await setTypes(['residential']);
ok(!(await noteShown()), '5: re-enabling one Type hides the note immediately');
await setTypes(['datacenter']);
ok((await pins()) === 2 && !(await noteShown()),
  '5: ...and the eligible records return', await pins());

// ── 6. DUAL IDENTITY — THE #1056 CONTRACT, UNCHANGED ─────────────────────────────────
// CORESITE - VA1 DATA CENTER carries categories ['datacenter','facility'] and must survive
// either qualifying category staying on. Only the CONTROL for the second one moved.
const labels = () => page.evaluate(() => (window.__HS_SITES || [])
  .filter(s => window.__HS_RESOLVE_TRACKER && window.__HS_CATEGORY_FILTERS &&
    (window.HS.markerCategories(window.__HS_RESOLVE_TRACKER(s))
      .some(k => window.__HS_CATEGORY_FILTERS[k])))
  .map(s => s.label));
await setTypes([]); await setReg(true);            // Data center OFF, regulatory ON
ok((await labels()).indexOf('CORESITE - VA1 DATA CENTER') !== -1,
  '6: dual record VISIBLE with Data center OFF + regulatory ON');
await setTypes(['datacenter']); await setReg(false);   // regulatory OFF, Data center ON
ok((await labels()).indexOf('CORESITE - VA1 DATA CENTER') !== -1,
  '6: dual record VISIBLE with regulatory OFF + Data center ON');
await setTypes(KEYS.filter(k => k !== 'datacenter'));  // both OFF
ok((await labels()).indexOf('CORESITE - VA1 DATA CENTER') === -1,
  '6: dual record HIDDEN only when BOTH of its categories are off');
ok(!(await noteShown()), '6: ...and that is not an all-off state, so no note');
const v6 = await verify();
ok(v6.dualIdentityMarkers === 1, '6: still exactly ONE dual-identity marker object', v6.dualIdentityMarkers);

// ── 7. STAGE x TYPE STILL COMPOSES ───────────────────────────────────────────────────
await setTypes(KEYS); await setReg(true);
const before = await pins();
await page.click('#mapkey span:has-text("Approved")');      // hides the approved DC project
const afterStage = await pins();
ok(afterStage === before - 1, '7: a Stage chip still filters independently of Type',
  before + ' -> ' + afterStage);
await setTypes([]); await setReg(false);                     // now ALSO all types off
ok((await pins()) === 0 && await noteShown(), '7: Stage off + all Types off -> note still correct');
await setTypes(KEYS); await setReg(true);
await page.click('#mapkey span:has-text("Approved")');       // restore stage
ok((await pins()) === before && !(await noteShown()), '7: both dimensions restored', await pins());

// ── 8. PERSISTENCE (sessionStorage) SURVIVES A RELOAD, AND SO DOES THE NOTE ──────────
await setTypes([]); await setReg(false);
await load('20171');
const persisted = await page.evaluate(() =>
  Array.from(document.querySelectorAll('#mapkeyShapes .typechip[data-cat]'))
    .every(r => !(r.querySelector('input') || {}).checked));
ok(persisted, '8: every Type chip is still OFF after a reload (sessionStorage preserved)');
ok(!(await regOn()), '8: ...and so is the Regulatory records switch');
ok((await pins()) === 0 && await noteShown(), '8: ...and the note is shown on load, not only on click');

// ── 8b. THE NOTE MUST TRACK THE MAP, NOT THE FILTER KEYS ────────────────────────────
// 20173 carries one record and it is not regulatory. Every Type off + regulatory ON is
// therefore a genuinely blank map, and the note has to say so — this is exactly the state
// a predicate over ALL category keys reports as "not all off", leaving the blank map
// unexplained. Nothing here changes the §4b promise: the note follows what is DRAWN.
await load('20173');
await setTypes([]); await setReg(true);
const v8b = await verify();
ok(v8b.mapMarkers === 1 && v8b.regulatoryOn === true,
  '8b: control — this ZIP has a record and the regulatory switch is ON',
  JSON.stringify({ total: v8b.mapMarkers, reg: v8b.regulatoryOn }));
ok((await pins()) === 0, '8b: ...and with every Type off, none of it is drawn', await pins());
ok(await noteShown(),
  '8b: the note fires over the blank map — it tracks what is DRAWN, not which keys are set');
ok(v8b.regulatoryBadges === 0, '8b: ...and no badge is painted over an empty map', v8b.regulatoryBadges);

// ── 9. AN EMPTY ZIP: the note reports the CONTROL, so it fires there too ─────────────
// ⚖️ ALSO INVERTED, and for the same reason as 4b. The old note promised records ("tap a
// type to show records again"), so showing it on a ZIP with nothing to reveal would have
// promised absent data — the product-truth rule — and it was suppressed there. The new
// note promises nothing: it states that no types are selected, which is equally true on an
// empty ZIP, and it is still the only thing on screen explaining why nothing can appear.
await load('20172');
const v9 = await verify();
ok(v9.allTypesOff === true, '9: control — the all-off filter state carried into the empty ZIP');
ok(v9.mapMarkers === 0, '9: control — that ZIP genuinely has no records', v9.mapMarkers);
ok(await noteShown(), '9: the note reports the control state, so it fires on an empty ZIP too');
const txt9 = await page.textContent('#mapkeyEmpty');
ok(!/record/i.test(txt9),
  '9: ...and it promises no records — nothing on screen implies data that is not there',
  txt9.trim().replace(/\s+/g, ' '));

await browser.close();
srv.close();
console.log('\n' + (fails ? fails + ' FAILED' : 'map1-all-types-off: all checks passed'));
process.exit(fails ? 1 : 0);
