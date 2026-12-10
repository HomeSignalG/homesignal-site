// Offline checks for scripts/zip-polygon-dry-run.mjs: the dry run of the polygon-only membership.
// This change decides ZIP membership by the polygon boundary only.
// No network (candidates are supplied from a fixture), no database (verdicts are supplied). What it proves: the table it prints, that it
// refuses to run without an output directory, that the SQL it emits is read-only and asks the canonical function, that it writes only
// under --out, and that its fetch guard refuses everything but a read.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/zip-polygon-dry-run.mjs');
let fails = 0;
const ok = (c, name, detail) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name + (!c && detail ? '\n     ' + detail : '')); if (!c) fails++; };
const run = (...a) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8' });

const out = mkdtempSync(join(tmpdir(), 'dry-'));
const cand = [
  { group: 'arcgis', source_registry_id: 'src-a', lat: 10.5, lng: 11, geo_precision: 'point', scope: 'point' },      // m
  { group: 'arcgis', source_registry_id: 'src-a', lat: 10.5, lng: 15, geo_precision: 'point', scope: 'point' },      // o
  { group: 'arcgis', source_registry_id: 'src-a', lat: 10, lng: 10, geo_precision: 'point', scope: 'point' },       // m (boundary)
  { group: 'socrata', source_registry_id: 'src-s', lat: null, lng: null, geo_precision: 'jurisdiction', scope: 'area' }, // no point
  { group: 'socrata', source_registry_id: 'src-s', lat: 10.2, lng: 10.2, geo_precision: 'point', scope: 'point' },  // o in this fixture's verdicts
];
const file = join(out, 'candidates-90001.json');
writeFileSync(file, JSON.stringify({ zip: '90001', candidates: cand, notes: {} }));

// 1 needs --out; needs a 5-digit ZIP
ok(run('--zip', '90001').status === 2, '1a refuses to run without --out (the only place it writes)');
ok(run('--zip', '9001', '--out', out).status === 2, '1b refuses a ZIP that is not five digits');
// 2 without verdicts it emits the read-only SQL and exits 10 (verdicts needed)
const r = run('--zip', '90001', '--out', out, '--candidates', file, '--emit-sql');
const sql = readFileSync(join(out, 'classify-90001.sql'), 'utf8');
ok(r.status === 10 && /need membership verdicts/.test(r.stderr), '2a without verdicts it stops and says what to run', r.stderr);
ok(sql.startsWith('set local transaction_read_only = on;'), '2b the SQL it emits starts by making the transaction READ ONLY');
ok(/from public\.zip_scope_members\('90001'/.test(sql) && !/\b(insert|update|delete|create|drop|alter|truncate)\b/i.test(sql.replace(/'[^']*'/g, "''")), '2c it asks public.zip_scope_members (the canonical membership) and contains no write statement');
ok((sql.match(/\[\d/g) || []).length === 4 + 0 && !/null/.test(sql), '2d only the four usable points are sent (the no-point row is classified in the script, never sent)', String((sql.match(/\[\d/g) || []).length));
// 3 with verdicts it prints one table per source
const v = run('--zip', '90001', '--out', out, '--candidates', file, '--verdicts', 'mo');   // 4 usable points, 2 codes
ok(v.status === 3, '3a a verdict string of the wrong length is refused', v.stderr);
// usable order: src-a(10.5,11)=m, src-a(10.5,15)=o, src-a(10,10)=m, src-s(10.2,10.2)=o
const w2 = run('--zip', '90001', '--out', out, '--candidates', file, '--verdicts', 'mom' + 'o');
ok(w2.status === 0, '3b with one verdict per usable point it succeeds', w2.stderr);
ok(/\| src-a \| 3 \| 2 \| 1 \| 0 \| 0 \| 2 \|/.test(w2.stdout), '3c table: src-a 3 candidates, 2 inside, 1 outside, 0 no point, 2 would be stored', w2.stdout);
ok(/\| src-s \| 2 \| 0 \| 1 \| 1 \(no_point_in_source: 1\) \| 0 \| 0 \|/.test(w2.stdout), '3d table: src-s 2 candidates, 0 inside, 1 outside, 1 no point with its reason, 0 would be stored', w2.stdout);
ok(/\*\*total\*\* \| 5 \| 2 \| 2 \| 1 \| 0 \| 2 \|/.test(w2.stdout), '3e totals add up: 5 candidates = 2 inside + 2 outside + 1 no point; 2 would be stored');
const json = JSON.parse(readFileSync(join(out, 'dry-run-90001.json'), 'utf8'));
ok(json.rows.every((x) => x.would_store_no_point === 0), '3f no no-point row is ever counted as storable');
// 4 a ZIP with no polygon: every verdict n
const nz = run('--zip', '90001', '--out', out, '--candidates', file, '--verdicts', 'nnnn');
ok(nz.status === 0 && /polygon: NO — nothing would be stored/.test(nz.stdout) && /\*\*total\*\* \| 5 \| 0 \| 0 \| 1 \| 4 \| 0 \|/.test(nz.stdout), '4a no polygon ⇒ the table says nothing would be stored (4 no-polygon rows, 0 stored)', nz.stdout);
// 5 it wrote only under --out
const written = readdirSync(out).sort();
ok(written.every((f) => /^(candidates|classify|dry-run)-90001\.(json|sql)$/.test(f)), '5a it wrote only its own three files under --out', written.join(','));
ok(!existsSync(join(root, 'classify-90001.sql')) && !existsSync(join(root, 'dry-run-90001.json')), '5b nothing was written into the repository');
// 6 the fetch guard and the offline-database guarantees, read from the source
const src = readFileSync(script, 'utf8');
ok(/m !== 'GET' && !\(m === 'POST' && \/\\\/query\(\\\?\|\$\)\/i\.test\(url\)\)/.test(src) && /dry run refuses/.test(src), '6a the fetch guard refuses everything except GET and a POST to a .../query URL');
ok(/geocode: async \(\) => \{ calls\.geocode\+\+; return null; \}/.test(src) && /noteFence: async \(\) => \{\}/.test(src), '6b the geocoder always answers null (no cache row can be written) and noteFence does nothing');
ok(/default_transaction_read_only=on/.test(src) && /begin read only/.test(src) && /read-only transaction/.test(src), '6c --psql runs in a READ ONLY session and first proves the session refuses a write');
ok(/filterByPolygon/.test(src) && !/ST_|ray|haversine/i.test(src.replace(/\/\/.*$/gm, '').replace(/zip_scope_members|zip_membership_boundary|zip_point_membership_in/g, '')), '6d it classifies with the shipped polygon-filter.ts and holds no geometry code of its own');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
