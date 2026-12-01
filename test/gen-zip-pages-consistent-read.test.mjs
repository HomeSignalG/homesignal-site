// Issue #3158: the page builder reads app_changes in keyset pages with no shared snapshot, so a ZIP
// refresh that commits between two pages can leave a ZIP with some old and some new rows (live 80021
// showed 4 of its 9 notices after run #3566). Option (c2): read app_community_meta before the scan and
// once more after it, and re-read every ZIP whose updated_at moved, in one request per ZIP.
//
// The real fetch_data (scripts/gen_zip_pages.py) runs against a mock PostgREST on localhost. The mock
// plays a refresh that commits BETWEEN two app_changes pages: it deletes a ZIP's rows, inserts new rows
// with new ids, and moves that ZIP's app_community_meta.updated_at, exactly what app_refresh_zip does.
// Run: node test/gen-zip-pages-consistent-read.test.mjs
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

let fails = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + n); if (!c) fails++; };
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(root, 'scripts/gen_zip_pages.py'), 'utf8');

// ---------------------------------------------------------------- the mock PostgREST
const T0 = '2026-11-27 20:00:00.000001+00';
const T1 = '2026-11-27 22:10:32.522386+00';
const row = (id, zip) => ({ id, zip, community_id: 'c-' + zip, category: 'Government & civic', title: 'T' + id, source_ref: 'u' + id, occurred_at: '2026-11-19' });
const metaRow = (zip, ts = T0) => ({ zip, name: 'N ' + zip, county: 'C', state: 'CO', data_quality: 'pass', indexable: true, updated_at: ts });

function makeWorld(zips, changes) {
  return {
    tables: {
      canonical_zip_registry: zips.map((zip) => ({ zip })),
      app_community_meta: zips.map((z) => metaRow(z)),
      app_changes: changes,
    },
    counts: { app_changes_scan: 0, app_changes_zip: 0, meta_full: 0 },
    refresh(zip, newRows) {
      this.tables.app_changes = this.tables.app_changes.filter((r) => r.zip !== zip).concat(newRows);
      this.tables.app_community_meta.find((m) => m.zip === zip).updated_at = T1;
    },
    onScanPage: null,           // (n, world) => void, called before each unfiltered app_changes request
    metaSecond: null,           // 'fail' | 'incomplete' | 'empty' on the second full meta read
    rereadFail: null,           // a zip whose re-read answers HTTP 500
    rereadStray: null,          // a zip whose re-read answers rows of ANOTHER zip
  };
}

function serve(world) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      const table = u.pathname.replace('/rest/v1/', '');
      const q = u.searchParams;
      const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
      const order = (q.get('order') || 'id.asc').split('.')[0];
      let rows = (world.tables[table] || []).slice();
      for (const [k, v] of q.entries()) {
        if (['select', 'order', 'limit'].includes(k)) continue;
        const [op, ...rest] = v.split('.'); const val = rest.join('.');
        rows = rows.filter((r) => {
          const x = r[k];
          if (op === 'eq') return String(x) === val;
          if (op === 'gt') return String(x) > val;
          if (op === 'gte') return String(x) >= val;
          if (op === 'is') return String(x) === val;
          return true;
        });
      }
      rows.sort((a, b) => (String(a[order]) < String(b[order]) ? -1 : String(a[order]) > String(b[order]) ? 1 : 0));
      rows = rows.slice(0, Number(q.get('limit') || 1000));

      if (table === 'app_changes') {
        const zipFiltered = q.has('zip');
        if (zipFiltered) {
          world.counts.app_changes_zip++;
          const z = q.get('zip').replace('eq.', '');
          if (world.rereadFail === z) return send(500, { message: 'boom' });
          if (world.rereadStray === z) return send(200, [row('999', '99999')]);
        } else {
          world.counts.app_changes_scan++;
          if (world.onScanPage) world.onScanPage(world.counts.app_changes_scan, world);
          // recompute after the hook may have changed the table
          return (function again() {
            let r2 = world.tables.app_changes.slice();
            const gt = q.get('id');
            if (gt) r2 = r2.filter((r) => String(r.id) > gt.replace('gt.', ''));
            r2.sort((a, b) => (a.id < b.id ? -1 : 1));
            return send(200, r2.slice(0, Number(q.get('limit'))));
          })();
        }
      }
      if (table === 'app_community_meta' && !q.has('zip')) {
        world.counts.meta_full++;
        if (world.counts.meta_full >= 2) {
          if (world.metaSecond === 'fail') return send(500, { message: 'boom' });
          if (world.metaSecond === 'empty') return send(200, []);
          if (world.metaSecond === 'incomplete') return send(200, rows.map(({ zip }) => ({ zip })));
        }
      }
      send(200, rows);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

const DRIVER = `
import sys, os, json
sys.path.insert(0, 'scripts')
import gen_zip_pages as g
g.SUPA = 'http://127.0.0.1:' + os.environ['PORT']
g.STEP = int(os.environ['STEP'])
g.time.sleep = lambda s: None
if os.environ.get('CEIL'): g.MOVED_ZIP_CEILING = int(os.environ['CEIL'])
if os.environ.get('NOREREAD'): g.reread_moved_zips = lambda key, meta, ch: ch
d = g.fetch_data('k', '2026-11-27T00:00:00Z')
out = {}
for c in d['changes']: out.setdefault(c['zip'], []).append(c['id'])
print('RESULT ' + json.dumps({z: sorted(v) for z, v in out.items()}))
`;

async function run(world, env = {}) {
  const srv = await serve(world);
  const port = srv.address().port;
  const child = spawn('python3', ['-c', DRIVER], { cwd: root, env: { ...process.env, PORT: String(port), STEP: '3', ...env } });
  let out = '', err = '';
  child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (err += d));
  const code = await new Promise((r) => child.on('close', r));
  srv.close();
  const m = out.match(/^RESULT (.*)$/m);
  return { code, out, err, result: m ? JSON.parse(m[1]) : null, log: (out.match(/app_changes consistency:.*/) || [''])[0] };
}
const ids = (r, z) => (r.result && r.result[z]) || [];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- the 80021-shaped case
// STEP 3. Page 1 = 010, 020, 030 (cursor 030). Before page 2 the refresh replaces A's rows:
// 015 lands BEHIND the cursor (never read), 055/075/090 land AHEAD of it (read).
const A = '80021', B = '80026';
const OLD_A = ['010', '030', '050', '070'], NEW_A = ['015', '055', '075', '090'], B_IDS = ['020', '040', '060', '080'];
function worldMidScanRefresh() {
  const w = makeWorld([A, B], [...OLD_A.map((i) => row(i, A)), ...B_IDS.map((i) => row(i, B))]);
  w.onScanPage = (n, world) => { if (n === 2) world.refresh(A, NEW_A.map((i) => row(i, A))); };
  return w;
}

{
  const bare = await run(worldMidScanRefresh(), { NOREREAD: '1' });
  ok(bare.code === 0, 'control: the scan alone completes');
  const got = ids(bare, A);
  ok(!same(got, OLD_A) && !same(got, NEW_A), 'WITHOUT the re-read a refresh between pages leaves a MIXED set for the ZIP (' + got.join(',') + ')');
  ok(got.includes('010') && got.includes('055') && !got.includes('015'), 'the mix is one old row read before the refresh plus new rows read after it, and one new row never read');
  ok(same(ids(bare, B), B_IDS), 'control: a ZIP that was not refreshed is complete either way');
}
{
  const w = worldMidScanRefresh();
  const fixed = await run(w);
  ok(fixed.code === 0, 'with the re-read the build completes');
  ok(same(ids(fixed, A), NEW_A), 'the refreshed ZIP ends with exactly its NEW rows: ' + ids(fixed, A).join(','));
  ok(same(ids(fixed, B), B_IDS), 'the other ZIP keeps its rows untouched');
  ok(/1 ZIP\(s\) re-read after the scan; first 10: 80021/.test(fixed.log), 'one log line: count and the ZIP codes (' + fixed.log.trim() + ')');
  ok(w.counts.app_changes_zip === 2, 'only the one moved ZIP was re-read (its 4 new rows take 2 pages at STEP 3; a real ZIP holds far fewer than 1000 rows, so 1 request)');
  ok(w.counts.meta_full === 2, 'app_community_meta was read twice (before the scan and after it)');
}

// ---------------------------------------------------------------- no ZIP moved
{
  const w = makeWorld([A, B], [...OLD_A.map((i) => row(i, A)), ...B_IDS.map((i) => row(i, B))]);
  const r = await run(w);
  ok(r.code === 0 && same(ids(r, A), OLD_A) && same(ids(r, B), B_IDS), 'no ZIP moved: every row is kept as scanned');
  ok(/0 ZIP\(s\) re-read after the scan/.test(r.log) && !/first 10/.test(r.log), 'no ZIP moved: the one log line says 0 and lists no ZIPs');
  ok(w.counts.app_changes_zip === 0, 'no ZIP moved: no per-ZIP re-read request at all');
}

// ---------------------------------------------------------------- many ZIPs moved
{
  const zips = Array.from({ length: 12 }, (_, i) => String(10001 + i));
  const oldRows = zips.flatMap((z, i) => [row(String(100 + i * 10), z), row(String(101 + i * 10), z)]);
  const newOf = (z, i) => [row('5' + String(i).padStart(2, '0') + 'a', z), row('5' + String(i).padStart(2, '0') + 'b', z)];
  const w = makeWorld(zips, oldRows);
  w.onScanPage = (n, world) => { if (n === 2) zips.forEach((z, i) => world.refresh(z, newOf(z, i))); };
  const r = await run(w);
  ok(r.code === 0, 'many ZIPs moved: the build completes');
  ok(zips.every((z, i) => same(ids(r, z), newOf(z, i).map((x) => x.id).sort())), 'many ZIPs moved: every refreshed ZIP ends with exactly its new rows');
  ok(/12 ZIP\(s\) re-read after the scan; first 10: 10001, 10002, 10003, 10004, 10005, 10006, 10007, 10008, 10009, 10010$/.test(r.log.trim()), 'many ZIPs moved: the log names the count and only the first 10 ZIPs');
  ok(w.counts.app_changes_zip === 12, 'many ZIPs moved: one re-read request per moved ZIP');
}

// ---------------------------------------------------------------- the ceiling
{
  const zips = ['10001', '10002', '10003'];
  const w = makeWorld(zips, zips.flatMap((z, i) => [row(String(100 + i * 10), z), row(String(101 + i * 10), z)]));
  w.onScanPage = (n, world) => { if (n === 1) zips.forEach((z, i) => world.refresh(z, [row('9' + i + '0', z)])); };
  const r = await run(w, { CEIL: '2' });
  ok(r.code !== 0 && /3 ZIPs were refreshed while app_changes was being read \(ceiling 2\)/.test(r.err), 'a ceiling breach fails the build with a clear message');
  ok(r.result === null, 'a ceiling breach produces no data');
  ok(w.counts.app_changes_zip === 0, 'a ceiling breach re-reads nothing');
  const atCeiling = makeWorld(zips, zips.flatMap((z, i) => [row(String(100 + i * 10), z), row(String(101 + i * 10), z)]));
  atCeiling.onScanPage = w.onScanPage;
  const r2 = await run(atCeiling, { CEIL: '3' });
  ok(r2.code === 0, 'exactly at the ceiling is allowed');
}
ok(/^MOVED_ZIP_CEILING = 500\b/m.test(SRC), 'the default ceiling is the constant MOVED_ZIP_CEILING = 500');

// ---------------------------------------------------------------- fail closed
{
  const w = worldMidScanRefresh(); w.metaSecond = 'fail';
  const r = await run(w);
  ok(r.code !== 0 && /app_community_meta failed after 5 attempts/.test(r.err), 'a failed second meta read fails the build loudly');
  ok(r.result === null, 'a failed second meta read produces no data');
}
for (const mode of ['incomplete', 'empty']) {
  const w = worldMidScanRefresh(); w.metaSecond = mode;
  const r = await run(w);
  ok(r.code !== 0 && /second app_community_meta read is incomplete/.test(r.err) && r.result === null, 'an ' + mode + ' second meta read fails the build (never read as "nothing moved")');
}
{
  const w = worldMidScanRefresh(); w.rereadFail = A;
  const r = await run(w);
  ok(r.code !== 0 && /app_changes failed after 5 attempts/.test(r.err) && r.result === null, 'a failed re-read fails the build loudly');
}
{
  const w = worldMidScanRefresh(); w.rereadStray = A;
  const r = await run(w);
  ok(r.code !== 0 && /returned 1 row\(s\) for another ZIP/.test(r.err) && r.result === null, 'a re-read that answers another ZIP\'s rows fails the build');
}

// ---------------------------------------------------------------- the comparison itself
{
  const py = `
import sys; sys.path.insert(0, 'scripts')
import gen_zip_pages as g
b=[{"zip":"1","updated_at":"2026-11-27 22:10:32.522386+00"},{"zip":"2","updated_at":"x"},{"zip":"3","updated_at":None}]
a=[{"zip":"1","updated_at":"2026-11-27 22:10:32.522387+00"},{"zip":"2","updated_at":"x"},{"zip":"3","updated_at":None},{"zip":"4","updated_at":"y"}]
print(g.moved_zips(b,a), g.moved_zips(b,b), g.moved_zips(b,a[:2]))
`;
  const c = spawn('python3', ['-c', py], { cwd: root }); let o = ''; c.stdout.on('data', (d) => (o += d));
  await new Promise((r) => c.on('close', r));
  ok(o.trim() === "['1', '4'] [] ['1', '3']", 'moved_zips: exact value compare (one microsecond counts), unchanged ZIPs and a null that stays null are not moved, a ZIP in only one read is (' + o.trim() + ')');
}

// ---------------------------------------------------------------- structure
{
  const fd = SRC.slice(SRC.indexOf('def fetch_data('), SRC.indexOf('def reread_moved_zips'));
  ok(/d\["changes"\] = reread_moved_zips\(key, d\["meta"\], d\["changes"\]\)/.test(fd), 'fetch_data hands the scanned rows through reread_moved_zips');
  ok(fd.indexOf('fetch_all("app_changes"') < fd.indexOf('reread_moved_zips(key'), 'the re-read comes after the app_changes scan');
  ok(/"zip,name,county,state,data_quality,indexable,updated_at"/.test(fd), 'the "before" meta read selects updated_at');
  const h = SRC.slice(SRC.indexOf('def reread_moved_zips'), SRC.indexOf('def fetch_dc_listings'));
  ok(!/except\b/.test(h), 'the helper swallows nothing (no try/except)');
  ok(!/(insert|update|delete)\b.*public\./i.test(h) && !/method=|POST|PATCH/.test(h), 'the helper only reads');
}

if (fails) { console.error(fails + ' FAILURE(S)'); process.exit(1); }
console.log('ALL PASS');
