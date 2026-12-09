// verify-zip-universe.mjs — the ZIP universe must equal the approved Gold Master, exactly.
//
// WHY THIS EXISTS: on 2026-08-11 a 12,723rd ZIP page (Denver 80249, CO) appeared in
// production. It was created by migration 20260811133957
// `evidence_phase6_evidence_only_zip_routing`, which carried a hardcoded single-ZIP INSERT
// into public.communities to make one Denver parcel routable. Nothing noticed for two days,
// and when it was noticed it was first read as a legitimate row with a bad state code and
// "fixed" into passing the coverage gates — which is what published it. Founder ruling
// 2026-08-13: that is unauthorized production-registry drift. The Gold Master registry is the
// source of truth for which ZIP pages exist; production must not expand the ZIP universe
// independently, and a row appearing in the DB is never evidence that it should exist.
//
// The DB-level guard (docs/canonical-zip-registry-guard.sql) makes the creation impossible.
// This verifier is the second half: it proves the guard is still installed and still armed,
// and that the three public ZIP surfaces have not drifted by any other route (a direct
// service-role write, a disabled trigger, a restored backup).
//
// ASSERTS:
//   1. canonical_zip_registry holds exactly the approved count.
//   2. communities.zip_codes (EVERY level, not just level='zip' — ?zip= resolves via
//      zip_codes @> [zip], so a ZIP in a county row's array is routable with no ZIP page)
//      == the registry, in BOTH directions.
//   3. app_community_meta == the registry, both directions.
//   4. development_reports == the registry, both directions.
//   5. canonical_zip_guard_selftest() returns all-passed — including its own positive
//      control, so a blanket-deny guard cannot score green here.
//
// Env: EXPECTED_ZIPS (default: 12,752 (12,745 on 2026-11-11 plus the 7 hand-added since) plus the ZIPs public.zip_request_builds built automatically; 12,722 until the founder's 2026-10-26 Alaska expansions, 12,726 after the first, 12,743 after the second, 12,744 with 99519 on 2026-10-27, 12,745 with 97149 on 2026-11-11), SUPABASE_URL / SUPABASE_ANON_KEY (default: read from
// config.js, the one place the app config lives).

import { readFileSync } from 'node:fs';
import { surfaceBanner } from './lib/surface-banner.mjs';

surfaceBanner('verify-zip-universe');

const cfg = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
const grab = (name) => {
  const m = cfg.match(new RegExp(`${name}\\s*:\\s*'([^']+)'`));
  if (!m) throw new Error(`Could not read ${name} from config.js`);
  return m[1];
};
const SUPABASE_URL = process.env.SUPABASE_URL || grab('SUPABASE_URL');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || grab('SUPABASE_ANON_KEY');
// Since 2026-11-11 a Tab 14 area request builds its ZIP page automatically (docs/zip-request-autobuild.sql),
// so the approved count is the 12,745 of 2026-11-11 (97149 included, recorded as code 'hand_built') PLUS every
// ZIP that queue built itself. Its audit table is the only way the registry may grow, so a production-only ZIP
// with no build record still fails.
// 2026-12-07: the baseline also counts every ZIP added BY HAND since 2026-11-11 (a Gold Master manifest and a
// docs/*.sql seed, never the queue): 78521 (2026-11-12), 80026 / 80027 / 80310 / 80021 (2026-11-19, BOLO) and
// 80033 / 80465 (2026-12-07). Without them this job read 12,746 against a registry of 12,751 and failed daily.
// 12,745 + 7 = 12,752. The next hand-added ZIP moves this number in the same change as its seed.
const BASELINE_ZIPS = 12752;
let EXPECTED = process.env.EXPECTED_ZIPS ? parseInt(process.env.EXPECTED_ZIPS, 10) : null;

const HEAD = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };

async function rest(path, extraHeaders = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { ...HEAD, ...extraHeaders },
  });
  if (!res.ok) throw new Error(`Supabase read failed (${path}): ${res.status} ${await res.text()}`);
  return res;
}

// RPC MUST go over POST. PostgREST serves GET /rpc/… inside a READ-ONLY transaction, and the
// guard self-test works by attempting INSERTs (each in a subtransaction it always aborts) —
// under GET every one of them dies with "cannot execute INSERT in a read-only transaction"
// before the guard is ever consulted. That is how this shipped, and the first live run caught
// it: the three REJECT cases went red, and the ALLOW case went GREEN on the same error,
// because it inferred "allowed" from "not blocked". POST here, affirmative pass signals in
// the function.
async function rpc(fn) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { ...HEAD, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) throw new Error(`Supabase rpc failed (${fn}): ${res.status} ${await res.text()}`);
  return res.json();
}

// The exact row count, straight from PostgREST's Content-Range. This is the CONTROL for the
// paginated read below: without it, a keyset page that stops early is indistinguishable from
// a table that really is that size. That is not hypothetical here — a keyset page once
// returned only the first 5,000 ZIPs and NV's 89xxx range sorted past the end.
async function exactCount(table, select = 'zip') {
  const res = await rest(`${table}?select=${select}&limit=1`, { Prefer: 'count=exact' });
  const cr = res.headers.get('content-range') || '';
  const total = parseInt(cr.split('/')[1], 10);
  if (!Number.isFinite(total)) throw new Error(`no exact count for ${table} (content-range: ${cr})`);
  return total;
}

// Keyset pagination on the ordering column — PostgREST caps an un-paginated read at 1,000
// rows and does it SILENTLY, so every full-table read in this repo pages explicitly.
async function allValues(table, col) {
  const out = [];
  let cursor = '';
  for (;;) {
    const gt = cursor ? `&${col}=gt.${encodeURIComponent(cursor)}` : '';
    const rows = await (await rest(
      `${table}?select=${col}&order=${col}.asc&limit=1000${gt}`)).json();
    if (!rows.length) break;
    for (const r of rows) out.push(r[col]);
    cursor = rows[rows.length - 1][col];
  }
  return out;
}

// communities.zip_codes is an ARRAY column, so it needs unnesting client-side; page it on the
// primary key rather than on the array.
async function allCommunityZips() {
  const out = [];
  let cursor = '';
  for (;;) {
    const gt = cursor ? `&id=gt.${encodeURIComponent(cursor)}` : '';
    const rows = await (await rest(
      `communities?select=id,zip_codes&order=id.asc&limit=1000${gt}`)).json();
    if (!rows.length) break;
    for (const r of rows) for (const z of (r.zip_codes || [])) out.push(z);
    cursor = rows[rows.length - 1].id;
  }
  return out;
}

const fail = [];
const ok = [];
const check = (cond, msg) => (cond ? ok : fail).push(msg);

function compareSets(label, actual, registry) {
  const a = new Set(actual), r = new Set(registry);
  const extra = [...a].filter((z) => !r.has(z)).sort();
  const missing = [...r].filter((z) => !a.has(z)).sort();
  check(extra.length === 0,
    `${label}: ${extra.length} production-only ZIP(s)` +
    (extra.length ? ` — ${extra.slice(0, 10).join(', ')}${extra.length > 10 ? ' …' : ''}` : ''));
  check(missing.length === 0,
    `${label}: ${missing.length} registry-only ZIP(s)` +
    (missing.length ? ` — ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ' …' : ''}` : ''));
  return { extra, missing };
}

async function main() {
  let autoBuilt = [];
  if (EXPECTED === null) {
    autoBuilt = (await rpc('zip_request_built_zips'))
      .filter((r) => r.code !== 'hand_built').map((r) => r.zip);
    EXPECTED = BASELINE_ZIPS + autoBuilt.length;
  }
  console.log(`ZIP universe verification — expecting exactly ${EXPECTED} approved ZIPs\n`);
  if (autoBuilt.length) console.log(`  (12,752 hand-added through 2026-12-07 + ${autoBuilt.length} built from Tab 14 requests: ${autoBuilt.join(', ')})\n`);

  // 1 — the registry itself.
  const regCount = await exactCount('canonical_zip_registry');
  check(regCount === EXPECTED, `canonical_zip_registry holds ${regCount} ZIPs (expected ${EXPECTED})`);
  if (regCount === 0) {
    console.error('FAIL: canonical_zip_registry is EMPTY — the guard is failing closed and ' +
                  'every ZIP creation is blocked. Reseed it from the approved Gold Master.');
    process.exit(1);
  }
  const registry = await allValues('canonical_zip_registry', 'zip');
  check(registry.length === regCount,
    `registry read is complete: ${registry.length} of ${regCount} rows fetched`);
  const regSet = new Set(registry);
  const builtMissing = autoBuilt.filter((z) => !regSet.has(z));
  check(builtMissing.length === 0, `every ZIP built from a Tab 14 request is in the registry (${builtMissing.join(', ') || 'all'})`);

  // 2..4 — the three public surfaces, each against its own exact count first.
  const surfaces = [
    ['communities.zip_codes', await allCommunityZips(), null],
    ['app_community_meta', await allValues('app_community_meta', 'zip'), await exactCount('app_community_meta')],
    ['development_reports', await allValues('development_reports', 'zip'), await exactCount('development_reports')],
  ];
  for (const [label, values, total] of surfaces) {
    if (total !== null) {
      check(values.length === total,
        `${label}: read is complete (${values.length} of ${total} rows)`);
    }
    const uniq = new Set(values);
    check(uniq.size === EXPECTED, `${label}: ${uniq.size} distinct ZIPs (expected ${EXPECTED})`);
    compareSets(label, values, registry);
  }

  // 5 — the guard proves itself, including its own positive control.
  const selftest = await rpc('canonical_zip_guard_selftest');
  check(Array.isArray(selftest) && selftest.length >= 5,
    `guard self-test returned ${Array.isArray(selftest) ? selftest.length : 0} cases (expected >= 5)`);
  for (const c of (selftest || [])) {
    check(c.passed === true, `guard self-test [${c.case_name}] expected ${c.expected}: ${c.detail}`);
  }
  // An INCONCLUSIVE result is not a pass and not an ordinary failure — it means the test
  // could not run at all, which must never be reported as "the guard is fine". Named
  // separately so the log says which of the two happened.
  const inconclusive = (selftest || []).filter((c) => /INCONCLUSIVE/.test(c.detail || ''));
  check(inconclusive.length === 0,
    `guard self-test executed (${inconclusive.length} INCONCLUSIVE case(s))`);

  for (const m of ok) console.log(`  PASS  ${m}`);
  if (fail.length) {
    console.error('\nFAILURES:');
    for (const m of fail) console.error(`  FAIL  ${m}`);
    console.error(`\n${fail.length} failure(s). The ZIP universe has drifted from the approved ` +
                  `Gold Master, or the creation guard is no longer armed.`);
    process.exit(1);
  }
  console.log(`\nAll ${ok.length} checks passed — the ZIP universe is exactly the approved ${EXPECTED}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
