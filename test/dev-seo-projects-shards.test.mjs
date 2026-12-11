// The projects object may be published as ONE document or as a manifest plus shards (2026-12-01).
// Pinned, against the SHIPPED reader, fetcher and page generator:
//   1. the reader returns the same one-document shape from either form (same keys, same order)
//   2. it refuses what could mix two runs or lose a page: a missing shard, a shard from another run,
//      a wrong shard index or count, a page count that is not the manifest's, a key in two shards,
//      an unsafe file name
//   3. a full build from the sharded form is BYTE-IDENTICAL to a build from the single form
//   4. the fetcher downloads the manifest and each shard it names, and stops on a missing one
//   5. the build workflows read the object through the fetcher/reader, not a bare curl + json.load
import { spawnSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GEN = join(root, 'scripts', 'gen_zip_pages.py');
const READER = join(root, 'scripts', 'dev_seo_projects.py');
const FETCH = join(root, 'scripts', 'fetch_dev_seo_projects.py');
const FIXDIR = join(root, 'test', 'fixtures', 'city-pages');
const ZIPS = readFileSync(join(FIXDIR, 'zip-pages.json'), 'utf8');
const BASE_PLANE = JSON.parse(readFileSync(join(FIXDIR, 'development_seo_plane.json'), 'utf8'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS —', m); } else { fail++; console.error('FAIL —', m); } };
const SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://jodytracks.com/</loc>\n  </url>\n</urlset>\n';

// ---- fixture: the same projects the project-pages test builds, from the city-pages fixture ----
const keyFor = (url) => `arcgis:town-permits:BLD-${createHash('sha256').update(url).digest('hex').slice(0, 6)}|1`;
function baseDocs() {
  const plane = JSON.parse(JSON.stringify(BASE_PLANE));
  const projects = {};
  const add = (e, zips) => {
    const k = keyFor(e.source_url);
    e.key = k;
    const prev = projects[k];
    projects[k] = { registry_id: 'town-permits', case: k.split(':')[2].split('|')[0], name: e.name, type: e.type,
      status: e.status, source_url: e.source_url,
      zips: [...new Set([...(prev ? prev.zips : []), ...zips])].sort(),
      ...(e.date ? { date: e.date, date_kind: 'filed' } : {}) };
  };
  for (const [z, rec] of Object.entries(plane.zips)) for (const e of rec.representative_entities || []) add(e, [z]);
  for (const c of Object.values(plane.cities)) for (const e of c.representative_entities || []) add(e, [e.zip]);
  const { cities, ...zipPlane } = plane;
  // The published single document is in codepoint key order (buildProjects sorts it).
  const sorted = {};
  for (const k of Object.keys(projects).sort()) sorted[k] = projects[k];
  return { zipPlane, cities, projects: sorted };
}
const N = 4;
const shardOf = (k) => createHash('sha256').update(k).digest().readUInt32BE(0) % N;
function shardedFiles(d, { gen = d.zipPlane.generated_at } = {}) {
  const buckets = Array.from({ length: N }, () => ({}));
  for (const k of Object.keys(d.projects).sort()) buckets[shardOf(k)][k] = d.projects[k];
  const files = {};
  const entries = buckets.map((projects, i) => {
    const file = `development-seo-projects-shard-${i}-of-${N}.json`;
    files[file] = { version: '1.1.0', identity: d.zipPlane.identity, generated_at: gen, shard: i, n_shards: N, projects };
    return { shard: i, file, page_n: Object.keys(projects).length, bytes: 0 };
  });
  files['development_seo_projects.json'] = { version: '1.1.0', identity: d.zipPlane.identity, generated_at: gen,
    scope: 'featured_and_kept', census: null, n_shards: N, shard_algo: 'sha256-u32be-mod-n',
    page_n: Object.keys(d.projects).length, shards: entries };
  return files;
}
const singleDoc = (d) => ({ version: '1.0.0', identity: d.zipPlane.identity, generated_at: d.zipPlane.generated_at,
  scope: 'featured_and_kept', census: null, projects: d.projects });
function writeDir(d, projectFiles) {
  const dir = mkdtempSync(join(tmpdir(), 'shardfix-'));
  writeFileSync(join(dir, 'zip-pages.json'), ZIPS);
  writeFileSync(join(dir, 'development_seo_plane.json'), JSON.stringify(d.zipPlane));
  writeFileSync(join(dir, 'development_seo_cities.json'), JSON.stringify({ version: '1.0.0',
    identity: d.zipPlane.identity, generated_at: d.zipPlane.generated_at, cities: d.cities }));
  for (const [name, doc] of Object.entries(projectFiles)) writeFileSync(join(dir, name), JSON.stringify(doc));
  return dir;
}
const readMerged = (dir) => spawnSync('python3', ['-I', '-c',
  `import sys,json; sys.path.insert(0,${JSON.stringify(join(root, 'scripts'))}); import dev_seo_projects as d;`
  + `print(json.dumps(d.load_projects_doc(${JSON.stringify(join(dir, 'development_seo_projects.json'))})))`], { encoding: 'utf8' });

const D = baseDocs();
ok(Object.keys(D.projects).length >= 5, `fixture has ${Object.keys(D.projects).length} projects`);
ok(new Set(Object.keys(D.projects).map(shardOf)).size >= 2, 'fixture projects land in more than one shard');

// ---- 1. same one-document shape from either form -------------------------------------------
const single = readMerged(writeDir(D, { 'development_seo_projects.json': singleDoc(D) }));
const sharded = readMerged(writeDir(D, shardedFiles(D)));
ok(single.status === 0 && sharded.status === 0, 'the reader accepts both forms');
const A = JSON.parse(single.stdout), B = JSON.parse(sharded.stdout);
ok(JSON.stringify(Object.keys(A.projects)) === JSON.stringify(Object.keys(B.projects)), 'same keys in the same (codepoint) order');
ok(JSON.stringify(A.projects) === JSON.stringify(B.projects), 'same records');
ok(!('shards' in B) && !('n_shards' in B), 'the merged document drops the manifest fields');

// ---- 2. refusals -----------------------------------------------------------------------------
function refuse(label, mutate, re) {
  const files = shardedFiles(D);
  mutate(files);
  const r = readMerged(writeDir(D, files));
  ok(r.status !== 0 && re.test(r.stderr), `${label} is refused (${(r.stderr || '').trim().split('\n').pop().slice(0, 110)})`);
}
const F0 = 'development-seo-projects-shard-0-of-4.json';
refuse('a missing shard', (f) => { delete f[F0]; }, /projects shard 0 is missing/);
refuse('a shard from another run', (f) => { f[F0].generated_at = '2020-01-01T00:00:00.000Z'; }, /mix two runs/);
refuse('a shard with the wrong index', (f) => { f[F0].shard = 3; }, /says shard 3 of 4/);
refuse('a shard with the wrong count', (f) => { f[F0].n_shards = 3; }, /says shard 0 of 3/);
refuse('a page count that differs from the manifest', (f) => { f['development_seo_projects.json'].shards[1].page_n += 1; }, /manifest says/);
refuse('a total that differs from the manifest', (f) => { f['development_seo_projects.json'].page_n += 1; }, /manifest says/);
refuse('a key in two shards', (f) => {
  // Swap one of shard 0's keys for a key shard 1 already holds, so every count still adds up and
  // only the duplicate check can catch it.
  const s0 = f[F0].projects, s1 = f['development-seo-projects-shard-1-of-4.json'].projects;
  const [dupK, dupV] = Object.entries(s1)[0];
  delete s0[Object.keys(s0)[0]];
  s0[dupK] = dupV;
}, /is in two shards/);
refuse('an unsafe file name', (f) => { f['development_seo_projects.json'].shards[0].file = '../x.json'; }, /unsafe or malformed/);
refuse('n_shards that disagrees with the list', (f) => { f['development_seo_projects.json'].n_shards = 5; }, /lists 4 shards but n_shards is 5/);

// ---- 3. byte-identical pages -----------------------------------------------------------------
function build(projectFiles) {
  const dir = writeDir(D, projectFiles);
  const out = mkdtempSync(join(tmpdir(), 'shardout-'));
  writeFileSync(join(out, 'sitemap.xml'), SITEMAP);
  const r = spawnSync('python3', [GEN, '--fixture', join(dir, 'zip-pages.json'), '--out', out, '--now', '2026-09-28T00:00:00'],
    { encoding: 'utf8' });
  return { r, out };
}
function tree(dir, base = dir, acc = []) {
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) tree(p, base, acc);
    else acc.push(`${p.slice(base.length)}:${createHash('sha256').update(readFileSync(p)).digest('hex')}`);
  }
  return acc;
}
const bs = build({ 'development_seo_projects.json': singleDoc(D) });
const bh = build(shardedFiles(D));
ok(bs.r.status === 0 && bh.r.status === 0, `both builds succeed (${(bs.r.stderr + bh.r.stderr).trim().slice(-160)})`);
const ts = tree(bs.out), th = tree(bh.out);
ok(ts.length > 20 && ts.some((x) => x.startsWith('/project/')), `the output holds ${ts.length} files incl. project pages`);
ok(JSON.stringify(ts) === JSON.stringify(th), 'every generated file is byte-identical between the single and the sharded form');

// ---- 4. the fetcher ---------------------------------------------------------------------------
async function fetchWith(files, hide = []) {
  const srv = createServer((q, s) => {
    const name = q.url.split('/').pop();
    const key = name === 'development-seo-projects.json' ? 'development_seo_projects.json' : name;
    if (hide.includes(name) || !files[key]) { s.statusCode = 404; s.end('no'); return; }
    s.end(JSON.stringify(files[key]));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const dest = mkdtempSync(join(tmpdir(), 'shardfetch-'));
  const child = spawn('python3', [FETCH, `http://127.0.0.1:${srv.address().port}/seo`, dest], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', (b) => { out += b; }); child.stderr.on('data', (b) => { err += b; });
  const code = await new Promise((r) => child.on('close', r));
  srv.close();
  return { code, out, err, dest };
}
const f1 = await fetchWith({ 'development_seo_projects.json': singleDoc(D) });
ok(f1.code === 0 && /1 file\(s\)/.test(f1.out), `the fetcher reads a single object (${f1.out.trim()})`);
const f2 = await fetchWith(shardedFiles(D));
ok(f2.code === 0 && /5 file\(s\)|4 file\(s\)/.test(f2.out) && readdirSync(f2.dest).filter((n) => n.includes('shard')).length === N,
  `the fetcher downloads the manifest and all ${N} shards (${f2.out.trim()})`);
const f3 = await fetchWith(shardedFiles(D), [F0]);
ok(f3.code === 1 && /could not fetch/.test(f3.err), 'a shard the manifest names but the server lacks stops the fetch');

// ---- 5. the workflows read it through the fetcher and the reader -----------------------------
const pages = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8');
const parity = readFileSync(join(root, '.github/workflows/jody-seo-parity.yml'), 'utf8');
ok(/fetch_dev_seo_projects\.py/.test(pages) && /load_projects_doc\("data\/development_seo_projects\.json"\)/.test(pages), 'pages.yml fetches and reads through the shared reader');
ok(!/-o data\/development_seo_projects\.json/.test(pages), 'pages.yml no longer curls the projects object directly');
ok(/fetch_dev_seo_projects\.py/.test(parity) && !/-o data\/development_seo_projects\.json/.test(parity), 'jody-seo-parity.yml fetches through the fetcher');

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
