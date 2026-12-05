// Tab 2 starts its four heavy reads ONE AFTER ANOTHER (subscriber ZIP health first), and the Feed Inventory refresh PAUSES while it fails
// and says so on the card. Why: on 2026-12-05 one load fired hs_subscriber_zip_health, hs_feed_inventory_summary, hs_feed_inventory_live and
// hs_zip_behavior together and all four were cancelled at 8.1-8.5 s; hs_feed_inventory_live also failed all 65 of its once-a-minute refreshes in the
// last hour, silently. Run: node test/acq-tab2-load.test.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };
const lib = readFileSync(join(root, 'lib/acq-tab2-load.js'), 'utf8');
const html = readFileSync(join(root, 'acquisition.html'), 'utf8');

function load() {
  const ctx = { window: {}, console, setTimeout, clearTimeout, setInterval, clearInterval, Date, Promise };
  ctx.window.HS = {}; ctx.HS = ctx.window.HS; vm.createContext(ctx); vm.runInContext(lib, ctx);
  return ctx.HS.acqTab2Load;
}
const T = load();
const tick = () => new Promise((r) => setImmediate(r));
function deferred() { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; }

// ---- 1. Call order: each read starts only after the previous one has answered or failed ----
{
  const started = [], d = [deferred(), deferred(), deferred(), deferred()];
  const names = ['hs_subscriber_zip_health', 'hs_feed_inventory_summary', 'hs_feed_inventory_live', 'hs_zip_behavior'];
  const steps = names.map((n, i) => ({ name: n, start: () => { started.push(n); return d[i].p; } }));
  const done = T.run(steps, { maxWaitMs: 60000 });
  await tick();
  ok(JSON.stringify(started) === JSON.stringify([names[0]]), '1a: only hs_subscriber_zip_health is started at first (' + started.join(',') + ')');
  d[0].res({ data: 1 }); await tick();
  ok(started.length === 2 && started[1] === names[1], '1b: the feed inventory summary starts only after the subscriber read answers');
  d[1].rej(new Error('canceling statement due to statement timeout')); await tick();
  ok(started.length === 3 && started[2] === names[2], '1c: a FAILED read still lets the next one start (a failure must not stall the page)');
  d[2].res({ data: [] }); await tick(); d[3].res({});
  const log = await done;
  ok(JSON.stringify(log) === JSON.stringify(names), '1d: the final order is subscriber health, summary, live inventory, ZIP behavior');
}
{
  // a read that never answers is released by the cap, so the rest of the page still loads
  const started = []; let fire = null;
  const fakeSet = (fn) => { fire = fn; return 1; };
  const steps = [
    { name: 'a', start: () => { started.push('a'); return new Promise(() => {}); } },
    { name: 'b', start: () => { started.push('b'); } }
  ];
  const done = T.run(steps, { maxWaitMs: 12000, setTimeout: fakeSet, clearTimeout: () => {} });
  await tick();
  ok(JSON.stringify(started) === '["a"]', '2a: a hung read holds the next step...');
  fire(); await done;
  ok(JSON.stringify(started) === '["a","b"]', '2b: ...until the cap releases it');
}
{
  // a newer render supersedes an older run
  const started = [], d = deferred();
  const first = T.run([{ name: 'x1', start: () => { started.push('x1'); return d.p; } }, { name: 'x2', start: () => { started.push('x2'); } }], { maxWaitMs: 60000 });
  await tick();
  const second = T.run([{ name: 'y1', start: () => { started.push('y1'); } }], { maxWaitMs: 60000 });
  d.res(); await first; await second;
  ok(started.join(',') === 'x1,y1', '3: a re-render (auth fires more than once) cancels the older run, so reads are not started twice (' + started.join(',') + ')');
}
{
  const started = [];
  await T.run([{ name: 'bad', start: () => { throw new Error('boom'); } }, { name: 'next', start: () => { started.push('next'); } }], { maxWaitMs: 50 });
  ok(started[0] === 'next', '4: a step that throws does not stop the others');
}

// ---- 5. The page itself: the four reads are started in that order, from the one place, and nowhere else ----
{
  const block = html.slice(html.indexOf('var tab2Steps=['), html.indexOf('wireAcqLive();', html.indexOf('var tab2Steps=[')));
  const order = ['hs_subscriber_zip_health', 'hs_feed_inventory_summary', 'hs_feed_inventory_live', 'hs_zip_behavior'].map((n) => block.indexOf("name:'" + n + "'"));
  ok(order.every((i) => i > 0) && order.every((v, i) => i === 0 || v > order[i - 1]), '5a: acquisition.html lists the four reads in the required order');
  ok(/H\.acqTab2Load\.run\(tab2Steps\)/.test(block), '5b: render() runs them through acqTab2Load.run');
  const outside = html.replace(block, '');
  ok(!/wireZipBehavior\(\)\s*;/.test(outside.replace(/async function wireZipBehavior\(\)\s*\{/, '')), '5c: wireZipBehavior() is not also called outside the sequence');
  ok(!/wireFeedInventory/.test(html), '5d: the old immediate Feed Inventory start is gone');
  ok(!/setInterval\(refreshFeedInv/.test(html), '5e: the page no longer owns an unconditional 60 s timer');
  ok(/id="feed-inv-note"[^>]*role="status"/.test(html) && /id="feed-inv-retry"/.test(readFileSync(join(root, 'lib/acq-tab2-load.js'), 'utf8')), '5f: the card has a visible status note and a Retry button');
  ok(/<script src="lib\/acq-tab2-load\.js\?v=[0-9a-f]{8}"><\/script>/.test(html), '5g: the module is loaded with a content key');
  const zfh = readFileSync(join(root, 'lib/acq-zip-feed-health.js'), 'utf8');
  ok(/return client\.rpc\('hs_zip_feed_health'\)/.test(zfh), '5h: ZIP feed health returns its promise, so the next read can wait for it');
}

// ---- 6. Feed Inventory refresh: pauses on a failed read, keeps the rows, says so, resumes only after a good read ----
function poller(reads) {
  const notes = [], rendered = [], timers = []; let t = 1000, i = 0;
  const p = T.feedPoller({
    read: () => Promise.resolve(reads[Math.min(i++, reads.length - 1)]()),
    render: (rows) => rendered.push(rows.length),
    note: (s) => notes.push(s),
    now: () => (t += 1000),
    setInterval: (fn) => { const h = { fn, cleared: false }; timers.push(h); return h; },
    clearInterval: (h) => { h.cleared = true; }
  });
  return { p, notes, rendered, timers, live: () => timers.filter((h) => !h.cleared).length, reads: () => i };
}
const good = (n) => () => ({ data: new Array(n).fill({}), error: null });
const bad = (m) => () => ({ data: null, error: { message: m || 'canceling statement due to statement timeout' } });
{
  const s = poller([good(3)]);
  await s.p.start();
  ok(s.rendered[0] === 3 && s.live() === 1 && !s.notes.at(-1).failedAt, '6a: a good read renders the rows and arms the 60 s timer');
}
{
  const s = poller([good(3), bad()]);
  await s.p.start(); s.timers[0].fn(); await tick(); await tick();
  const st = s.notes.at(-1);
  ok(s.live() === 0 && !s.p.isArmed(), '6b: the first failed read PAUSES the timer');
  ok(st.paused && st.failedAt && st.lastGoodAt && /statement timeout/.test(st.message), '6c: the state keeps when it failed, why, and when the rows on screen are from');
  ok(s.rendered.length === 1, '6d: the last good rows are not wiped by the failure');
  const note = T.feedNote(st, (x) => 't' + x);
  ok(/not updating/i.test(note) && /statement timeout/.test(note) && /from t\d+/.test(note) && /paused/.test(note) && /id="feed-inv-retry"/.test(note), '6e: the note says it is not updating, why, how old the rows are, that refresh is paused, and offers Retry');
  ok(T.feedNote({ failedAt: null }) === '', '6f: no note after a good read');
}
{
  // while paused, nothing polls: the database sees no calls
  const s = poller([bad()]);
  await s.p.start();
  const before = s.reads();
  for (let k = 0; k < 5; k++) { s.timers.forEach((h) => { if (!h.cleared) h.fn(); }); await tick(); }
  ok(s.reads() === before && before === 1, '6g: a paused poller makes no further calls (' + s.reads() + ' read in total)');
  ok(/Could not|No rows/.test(T.feedNote(s.notes.at(-1))) || /No rows have loaded/.test(T.feedNote(s.notes.at(-1))), '6h: a first-ever failure says no rows have loaded');
}
{
  // Retry: a failed Retry stays paused; a good one re-arms
  const s = poller([bad(), bad('again'), good(2)]);
  await s.p.start(); await s.p.retry();
  ok(s.live() === 0 && s.notes.at(-1).message === 'again', '6i: a failed Retry stays paused and shows the new error');
  await s.p.retry();
  ok(s.live() === 1 && !s.notes.at(-1).failedAt && s.rendered.at(-1) === 2, '6j: a good Retry renders, clears the note and re-arms the timer');
}
{
  // a thrown (network) error is a failure too, and two refreshes never overlap
  const s = poller([() => { throw new Error('Failed to fetch'); }]);
  const a = s.p.start(), b = s.p.start(); await a; await b;
  ok(s.reads() === 1, '6k: overlapping refreshes make one call');
  ok(s.notes.at(-1).paused && /Failed to fetch/.test(s.notes.at(-1).message), '6l: a thrown network error pauses and is shown, not swallowed');
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
