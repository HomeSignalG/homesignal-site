#!/usr/bin/env node
// scripts/zip-polygon-dry-run.mjs — LIVE-FETCH DRY RUN of the polygon filter (sources/polygon-filter.ts).
//
// This change decides ZIP membership by the polygon boundary only.
//
// WHAT IT DOES: fetches the candidate records of ONE ZIP through the SHIPPED connectors (the same code the engine runs,
// legacy radius scope, no widening), classifies each record's own point against the ZIP's polygon, and reports per
// source: rows inside, rows outside, rows with no usable point (with the reason) and whether each would be stored when
// the flag is on. It stores nothing.
//
// WRITES NOTHING, AT EVERY LAYER:
//   * network: every request goes through a guard that allows only GET, and POST only to an ArcGIS/Socrata `.../query`
//     URL (the connectors use a form POST for long queries; it is a read). Anything else throws. Requests are counted.
//   * geocoder: replaced by a function that returns null and counts the call. No geocode cache row can be written
//     (that is what noteFence / resolveGeocode do in the engine); a record that needed a geocode is NOT a candidate here
//     and is counted `address_rows_not_geocoded` from the connector's own quarantine.
//   * database: membership is decided by the canonical SQL (public.zip_scope_members -> geo.zip_membership_boundary +
//     geo.zip_point_membership_in) in a session that is READ ONLY: `--psql` runs it with
//     `default_transaction_read_only=on` and `BEGIN READ ONLY`, and first proves the session refuses a write.
//     Use a read-only role/URL. `--emit-sql` prints the statement (it starts with `set local transaction_read_only = on`)
//     for a person to run in a read-only tool and feed back with `--verdicts`.
//   * files: only the output directory given by --out, never the repository.
//
// USAGE
//   node scripts/zip-polygon-dry-run.mjs --zip 97222 --state Oregon --county Clackamas --out /tmp/dry --emit-sql
//   node scripts/zip-polygon-dry-run.mjs --zip 97222 --state Oregon --county Clackamas --out /tmp/dry --verdicts "mmooon..."
//   DRYRUN_DATABASE_URL=postgres://readonly... node scripts/zip-polygon-dry-run.mjs --zip 97222 ... --psql
// --candidates FILE re-uses a candidate set saved by an earlier run (no fetch).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'supabase/functions/get-address-report/sources');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const zip = String(arg('zip', ''));
if (!/^\d{5}$/.test(zip)) { console.error('--zip must be 5 digits'); process.exit(2); }
const state = arg('state', ''), county = arg('county', '');
const out = arg('out', ''); if (!out || out === true) { console.error('--out DIR is required (the only place this script writes)'); process.exit(2); }
mkdirSync(out, { recursive: true });

const pf = await import(join(SRC, 'polygon-filter.ts'));

// ── 1. candidates ─────────────────────────────────────────────────────────────────────────────────────────────
let candidates, fetchNotes = {};
if (arg('candidates')) {
  ({ candidates, notes: fetchNotes } = JSON.parse(readFileSync(arg('candidates'), 'utf8')));
} else {
  const registry = JSON.parse(readFileSync(join(root, 'supabase/functions/get-address-report/jurisdiction-registry.json'), 'utf8'));
  const [arcgis, socrata, ckan, csv, carto, cc] = await Promise.all(['arcgis', 'socrata', 'ckan', 'csv', 'carto', 'county-cases'].map((m) => import(join(SRC, m + '.ts'))));
  const cent = (() => { const l = readFileSync(join(root, 'docs/zip-centroids-v3.csv'), 'utf8').split('\n').find((x) => x.startsWith(zip + ',')); if (!l) return null; const [, la, lo] = l.split(','); return { lat: +la, lng: +lo }; })();
  if (!cent) { console.error('no pinned centroid for ' + zip); process.exit(2); }
  const calls = { http: 0, geocode: 0, hosts: new Set() };
  const guardedFetch = async (input, init = {}) => {
    const url = String(input?.url ?? input); const m = String(init.method ?? input?.method ?? 'GET').toUpperCase();
    if (m !== 'GET' && !(m === 'POST' && /\/query(\?|$)/i.test(url))) throw new Error(`dry run refuses ${m} ${url}`);
    calls.http++; calls.hosts.add(new URL(url).host);
    return fetch(input, init);
  };
  const comm = [{ state, county }];
  const common = { fetch: guardedFetch, zipCentroid: cent, geocode: async () => { calls.geocode++; return null; }, noteFence: async () => {}, zipBounds: null, zipMembers: null };
  const run = async (name, fn) => { try { return await fn(); } catch (e) { fetchNotes[name] = 'FAILED: ' + e.message; return { sites: [], reports: [] }; } };
  const results = {
    socrata: await run('socrata', () => socrata.socrataForZip(zip, comm, registry.socrata ?? [], { ...common, appToken: process.env.SOCRATA_APP_TOKEN || undefined })),
    arcgis: await run('arcgis', () => arcgis.arcgisForZip(zip, comm, registry.arcgis ?? [], { ...common, zipGeomMembers: null, identityAliases: {} })),
    ckan: await run('ckan', () => ckan.ckanForZip(zip, comm, registry.ckan ?? [], common)),
    csv: await run('csv', () => csv.csvForZip(zip, comm, registry.csv ?? [], common)),
    carto: await run('carto', () => carto.cartoForZip(zip, comm, registry.carto ?? [], common)),
    county_cases: await run('county_cases', () => cc.countyCasesForZip(zip, comm, registry.county_cases ?? [], { fetch: guardedFetch, zipCentroid: cent, zipMembers: null })),
  };
  candidates = [];
  for (const [group, r] of Object.entries(results)) {
    for (const s of r.sites) if (String(s.record_url || '').trim() !== '') candidates.push({ group, source_registry_id: s.source_registry_id, key: s.source_id ?? s.case_number ?? null, lat: s.lat ?? null, lng: s.lng ?? null, geo_precision: s.geo_precision ?? null, scope: s.scope ?? null });
    const q = (r.reports ?? []).flatMap((x) => x.quarantined ?? []);
    fetchNotes[group + '_reports'] = (r.reports ?? []).map((x) => ({ source: x.source_registry_id ?? x.registry_id, fetched: x.fetched ?? x.rows_fetched ?? null, emitted: x.emitted ?? null, quarantined: (x.quarantined ?? []).length, ...(x.scope_fallback ? { scope_fallback: x.scope_fallback } : {}) }));
    if (q.length) fetchNotes[group + '_quarantine_samples'] = q.slice(0, 3);
  }
  fetchNotes.http_requests = calls.http; fetchNotes.hosts = [...calls.hosts]; fetchNotes.geocode_calls_refused = calls.geocode;
  writeFileSync(join(out, `candidates-${zip}.json`), JSON.stringify({ zip, state, county, candidates, notes: fetchNotes }));
}

// ── 2. the SQL that asks the canonical function (read-only) ───────────────────────────────────────────────────────
const usable = [];
candidates.forEach((c, i) => { if (pf.noPointReason(c, null) === null) usable.push([i, c.lat, c.lng]); });
const CHUNK = 1000;
const chunks = []; for (let s = 0; s < usable.length; s += CHUNK) chunks.push(usable.slice(s, s + CHUNK));
const sql = ['set local transaction_read_only = on;',
  ...(chunks.length ? [chunks.map((ch, k) => `select ${k + 1} as chunk, string_agg(case verdict when 'member' then 'm' when 'outside' then 'o' when 'not_measured' then 'n' else 'c' end, '' order by ord) as v from public.zip_scope_members('${zip}', '${JSON.stringify(ch.map((u) => [u[1], u[2]]))}'::jsonb)`).join('\nunion all\n') + ' order by chunk;'] : ['select 1 as chunk, \'\'::text as v;'])].join('\n');
writeFileSync(join(out, `classify-${zip}.sql`), sql);
if (arg('emit-sql')) { console.log(sql.length > 4000 ? sql.slice(0, 4000) + '\n-- … (full file: ' + join(out, `classify-${zip}.sql`) + ')' : sql); }

// ── 3. verdicts: from the read-only session, or supplied ──────────────────────────────────────────────────────────
let codes = arg('verdicts');
if (arg('psql')) {
  const url = process.env.DRYRUN_DATABASE_URL; if (!url) { console.error('DRYRUN_DATABASE_URL (a READ-ONLY role URL) is required with --psql'); process.exit(2); }
  const base = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', url];
  const env = { ...process.env, PGOPTIONS: '-c default_transaction_read_only=on' };
  // positive control: the session must REFUSE a write and report read-only, or nothing below runs
  const ro = spawnSync('psql', [...base, '-c', 'begin read only; show transaction_read_only; create temp table dry_run_probe(i int); rollback;'], { env, encoding: 'utf8' });
  if (!/on/.test(ro.stdout) || !/read-only transaction/i.test(ro.stderr)) { console.error('ABORT: the session did not prove read-only\n' + ro.stdout + ro.stderr); process.exit(3); }
  const r = spawnSync('psql', [...base, '-c', 'begin read only;', '-c', sql.replace('set local transaction_read_only = on;', ''), '-c', 'rollback;'], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) { console.error(r.stderr); process.exit(3); }
  codes = r.stdout.split('\n').filter((l) => /^\d+\|/.test(l)).map((l) => l.split('|')[1]).join('');
}
if (!codes && usable.length) { console.error(`\n${usable.length} candidates need membership verdicts. Run the SQL (read-only), then re-run with --candidates ${join(out, `candidates-${zip}.json`)} --verdicts "<concatenated v strings>".`); process.exit(usable.length ? 10 : 0); }
codes = String(codes || '');
if (codes.length !== usable.length) { console.error(`expected ${usable.length} verdict codes, got ${codes.length}`); process.exit(3); }

// ── 4. classify with the SHIPPED polygon-filter.ts (dry_run mode) and print one table per source ───────────────────
const verdictOf = new Map(usable.map((u, k) => [u[0], { m: 'member', o: 'outside', n: 'not_measured', c: 'no_coordinates' }[codes[k]]]));
let cursor = 0;
const replay = async (pts) => pts.map(() => verdictOf.get(usable[cursor++][0]));
const rep = pf.newReport('dry_run', zip);
const rows0 = candidates.map((c) => ({ ...c, source_registry_id: c.source_registry_id ?? c.source }));
const kept = await pf.filterByPolygon(rows0, replay, 'dry_run', rep, null);
const noPoly = rep.status === 'no_polygon';
const srcs = [...new Set(rows0.map((r) => r.source_registry_id))];
const rows = srcs.map((source) => {
  const n = rows0.filter((r) => r.source_registry_id === source).length;
  const c = rep.by_source[source] ?? { would_store: 0, would_drop: 0, no_point: 0 };
  return { zip, source, candidates: n, inside: noPoly ? 0 : c.would_store, outside: noPoly ? 0 : c.would_drop, no_point: noPoly ? rows0.filter((r) => r.source_registry_id === source && pf.noPointReason(r, null)).length : c.no_point,
    no_point_reasons: rep.no_point_reasons[source] ?? {}, no_polygon: noPoly ? n - rows0.filter((r) => r.source_registry_id === source && pf.noPointReason(r, null)).length : 0, would_store: noPoly ? 0 : c.would_store, would_store_no_point: 0 };
});
const total = rows.reduce((t, r) => { for (const k of ['candidates', 'inside', 'outside', 'no_point', 'no_polygon', 'would_store']) t[k] += r[k]; return t; }, { candidates: 0, inside: 0, outside: 0, no_point: 0, no_polygon: 0, would_store: 0 });
const result = { zip, status: rep.status, reason: rep.reason, polygon: rep.polygon, totals: total, rows, fetch: fetchNotes, rows_returned_unchanged: kept.length === rows0.length };
writeFileSync(join(out, `dry-run-${zip}.json`), JSON.stringify(result, null, 1));
console.log(`\nZIP ${zip}  polygon: ${rep.status === 'membership_error' ? 'COULD NOT BE READ — ' + rep.reason : noPoly ? 'NO — nothing would be stored' : 'yes'}`);
console.log('| source | candidates | inside | outside | no point (reason) | no polygon | would store |');
console.log('|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.source} | ${r.candidates} | ${r.inside} | ${r.outside} | ${r.no_point}${r.no_point ? ' (' + Object.entries(r.no_point_reasons).map(([k, n]) => `${k}: ${n}`).join(', ') + ')' : ''} | ${r.no_polygon} | ${r.would_store} |`);
console.log(`| **total** | ${total.candidates} | ${total.inside} | ${total.outside} | ${total.no_point} | ${total.no_polygon} | ${total.would_store} |`);
