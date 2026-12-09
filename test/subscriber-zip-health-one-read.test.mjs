// Tab 2 makes ONE hs_subscriber_zip_health read per page load, shared by Subscriber ZIP Health and Chip population.
// Why: one call costs ~2 s of database time and the signed-in role stops a statement at 8 s; two modules x several auth
// reloads put 6-7 calls on the database at once and they all timed out (2026-12-05). Run: node test/subscriber-zip-health-one-read.test.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };
const szh = readFileSync(join(root, 'lib/acq-subscriber-zip-health.js'), 'utf8');
const chip = readFileSync(join(root, 'lib/acq-zip-chip-health.js'), 'utf8');

const ctx = { window: {}, document: {}, console };
ctx.window.HS = {}; ctx.HS = ctx.window.HS; vm.createContext(ctx);
vm.runInContext(szh, ctx);
const read = ctx.HS.subscriberZipHealthRead;
ok(typeof read === 'function', '1: the shared reader exists on HS');

// A client whose rpc() returns a supabase-js-style builder: it runs a request EVERY time .then is called.
function client(answer) {
  const c = { requests: 0, rpc(name) { return { then(res, rej) { c.requests++; return Promise.resolve(answer()).then(res, rej); } }; } };
  return c;
}
{
  const c = client(() => ({ data: { zips: [{ zip: '07001' }] }, error: null }));
  const a = read(c, 1000), b = read(c, 1001), d = read(c, 1002);
  await Promise.all([a, b, d]);
  ok(c.requests === 1, '2: three readers in one page load send ONE request, not one each (' + c.requests + ')');
  ok(a === b && b === d, '2b: they get the same answer object');
  read(c, 1000 + 59999); await 0;
  ok(c.requests === 1, '3: a reload inside 60 s reuses it');
  read(c, 1000 + 60001); await 0;
  ok(c.requests === 2, '4: after 60 s a new read is made');
}
{
  let n = 0; const c = client(() => (++n === 1 ? { data: null, error: { message: 'canceling statement due to statement timeout' } } : { data: { zips: [] }, error: null }));
  const first = await read(c, 5000);
  ok(first.error && c.requests === 1, '5: a failed read is returned to its callers');
  await new Promise((r) => setTimeout(r, 0));
  await read(c, 5100);
  ok(c.requests === 2, '6: a failed read is NOT kept: the next caller retries at once (' + c.requests + ')');
}
{
  const c = { rpc() { return Promise.reject(new Error('network')); } };
  let threw = false; try { await read(c, 1); } catch (e) { threw = true; }
  await new Promise((r) => setTimeout(r, 0));
  ok(threw && c.__szhRead === null, '7: a rejected read is dropped too');
}
// Structure: neither module calls the function on its own any more.
const direct = (src) => (src.match(/client\.rpc\('hs_subscriber_zip_health'\)/g) || []).length;
ok(direct(szh) === 1 && /Promise\.resolve\(client\.rpc\('hs_subscriber_zip_health'\)\)/.test(szh), '8: Subscriber ZIP Health calls the function only inside the shared reader, through Promise.resolve');
ok(/HS\.subscriberZipHealthRead\(client\)\.then/.test(szh), '9: Subscriber ZIP Health mount uses the shared reader');
ok(/HS\.subscriberZipHealthRead \? HS\.subscriberZipHealthRead\(client\)/.test(chip), '10: Chip population mount uses the shared reader');
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
