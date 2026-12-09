// verify-zip-polygon-membership.mjs — fails if ANY row is stored under a ZIP while its point is outside that
// ZIP's polygon. CLAUDE.md, "ZIP SCOPE: BOUNDARY ONLY" (hard rule, founder, 2026-12-09).
//
// What it does: for each ZIP in ZIPS (default: 97222,97202), reads the ZIP's stored development rows from
// public.app_projects (anon, public select) and its polygon from public.app_zcta_boundary (anon EXECUTE), then
// counts how many stored points fall outside. It is bounded: only the listed ZIPs are read. There is no radius
// anywhere in it; the polygon is the only authority.
//
// `--self-test` proves the decision itself (positive and negative controls) with no network, then exits.
// Exit 1 on: a failed self-test, an unreadable read (never read as "clean"), a ZIP with rows outside its polygon,
// or a ZIP with rows and no usable polygon.
import { readFileSync } from 'node:fs';
import { evaluateZip, selfTest } from './lib/zip-polygon-membership.mjs';
import { surfaceBanner } from './lib/surface-banner.mjs';

surfaceBanner('verify-zip-polygon-membership');

const st = selfTest();
for (const r of st) console.log((r.ok ? 'PASS' : 'FAIL') + ' — self-test: ' + r.name);
if (st.some((r) => !r.ok)) { console.error('SELF-TEST FAILED: the check cannot be trusted. Nothing was read.'); process.exit(1); }
if (process.argv.includes('--self-test')) { console.log(`Self-test passed (${st.length} checks).`); process.exit(0); }

function getConfig() {
  const html = readFileSync(new URL('../development-map.html', import.meta.url), 'utf8');
  const grab = (name) => {
    const m = html.match(new RegExp(`var ${name}\\s*=\\s*["']([^"']+)["']`));
    if (!m) throw new Error(`Could not read ${name} from development-map.html`);
    return m[1];
  };
  return { SUPABASE_URL: grab('ENDPOINT').replace(/\/functions\/v1\/.*$/, ''), APIKEY: grab('APIKEY') };
}

export async function run({ zips, fetchImpl = fetch, config = getConfig(), log = console.log } = {}) {
  const { SUPABASE_URL, APIKEY } = config;
  const headers = { apikey: APIKEY, Authorization: `Bearer ${APIKEY}`, 'Content-Type': 'application/json' };
  let failed = 0;
  for (const zip of zips) {
    if (!/^\d{5}$/.test(zip)) throw new Error('not a 5-digit ZIP: ' + zip);
    const br = await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/app_zcta_boundary`, { method: 'POST', headers, body: JSON.stringify({ p_zip: zip }) });
    if (!br.ok) throw new Error(`could not read the polygon for ${zip}: HTTP ${br.status}. This is NOT a pass.`);
    const boundary = await br.json();
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const rr = await fetchImpl(`${SUPABASE_URL}/rest/v1/app_projects?select=registry_id,lat,lng&zip=eq.${zip}&record_kind=eq.development&order=id`, { headers: { ...headers, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } });
      if (!rr.ok) throw new Error(`could not read stored rows for ${zip}: HTTP ${rr.status}. This is NOT a pass.`);
      const page = await rr.json();
      rows.push(...page);
      if (page.length < 1000) break;
    }
    const ev = evaluateZip(zip, rows, boundary);
    log((ev.ok ? 'PASS' : 'FAIL') + ' — ' + ev.why);
    for (const [reg, s] of Object.entries(ev.by_registry)) if (s.outside) log(`    ${reg}: ${s.outside} of ${s.stored} outside`);
    if (rows.length === 0 && boundary.status === 'boundary_complete') log(`    NOTE: ${zip} has a polygon and no stored rows, so this proves nothing about it.`);
    if (!ev.ok) failed++;
  }
  return failed;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const zips = (process.env.ZIPS || '97222,97202').split(',').map((s) => s.trim()).filter(Boolean);
  run({ zips }).then((failed) => {
    if (failed) { console.error(`\nFAILED: ${failed} ZIP(s) hold rows outside their polygon. This breaks ZIP SCOPE: BOUNDARY ONLY.`); process.exit(1); }
    console.log('\nAll listed ZIPs hold only rows inside their polygon.');
  }).catch((e) => { console.error('ERROR: ' + e.message); process.exit(1); });
}
