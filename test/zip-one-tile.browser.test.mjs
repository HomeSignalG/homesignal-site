// Each subscriber ZIP is exactly ONE tile on Tab 2: the Subscriber ZIP Health tile, with its 11-cell chip strip and PASS / FAIL line inside it.
// Fails if any ZIP appears in more than one tile. Run: node test/zip-one-tile.browser.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadModules, inputFor, fixture, root } from './lib/zip-chip-fixture.mjs';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP — playwright is not available'); process.exit(0); }
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };

const HS0 = loadModules();
const zips = Object.keys(fixture.zips);
const data = { health: { zips: zips.map((z) => inputFor(HS0, z).health) }, byZip: {} };
zips.forEach((z) => { const i = inputFor(HS0, z); data.byZip[z] = { auth: i.auth, stamped: i.stamped || { projects: [], markers: [] }, report: i.report, dc: fixture.zips[z].dc || [] }; });
const libs = ['project-type.js', 'residential-qualify.js', 'map.js', 'n5-radius.js', 'zip-authoritative.js', 'data.js', 'acq-subscriber-zip-health.js', 'acq-zip-chip-health.js'];

// The detector: how many tiles carry each ZIP. A "tile" is anything with a ZIP header (.szh-zip in a card) or a ZIP's chip block (.zch-zip[data-zip]) or a chip strip.
export async function tilesPerZip(page) {
  return page.evaluate(() => {
    const out = { cards: {}, blocks: {}, strips: 0, stripsOutsideCards: 0, blocksOutsideOwnCard: 0, headersAnywhere: {} };
    document.querySelectorAll('#tab-feed .szh-card').forEach((c) => { const z = c.querySelector('.szh-zip').textContent; out.cards[z] = (out.cards[z] || 0) + 1; });
    document.querySelectorAll('#tab-feed .zch-zip[data-zip]').forEach((b) => {
      const z = b.getAttribute('data-zip'); out.blocks[z] = (out.blocks[z] || 0) + 1;
      const card = b.closest('.szh-card');
      if (!card || card.querySelector('.szh-zip').textContent !== z) out.blocksOutsideOwnCard++;
    });
    document.querySelectorAll('#tab-feed .zch-strip').forEach((s) => { out.strips++; if (!s.closest('.szh-card')) out.stripsOutsideCards++; });
    document.querySelectorAll('#tab-feed .szh-zip, #tab-feed .zch-zipn').forEach((h) => { const z = h.textContent; out.headersAnywhere[z] = (out.headersAnywhere[z] || 0) + 1; });
    return out;
  });
}
export function verdict(t, zipList) {
  const bad = [];
  zipList.forEach((z) => {
    if (t.cards[z] !== 1) bad.push(z + ': ' + (t.cards[z] || 0) + ' Subscriber ZIP Health tiles');
    if (t.blocks[z] !== 1) bad.push(z + ': ' + (t.blocks[z] || 0) + ' chip blocks');
    if (t.headersAnywhere[z] !== 1) bad.push(z + ': ZIP header appears ' + (t.headersAnywhere[z] || 0) + ' times');
  });
  if (t.blocksOutsideOwnCard) bad.push(t.blocksOutsideOwnCard + ' chip block(s) outside their own ZIP tile');
  if (t.stripsOutsideCards) bad.push(t.stripsOutsideCards + ' chip strip(s) outside any ZIP tile');
  if (t.strips !== zipList.length) bad.push(t.strips + ' chip strips for ' + zipList.length + ' ZIPs');
  return bad;
}

async function build(browser, order) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.setContent('<!doctype html><html><body><div id="tab-feed"><div id="zch-host" class="zch"></div><div id="szh-host" class="szh"></div></div></body></html>');
  await page.evaluate((d) => {
    window.__d = d;
    window.hsClient = { rpc: function (name, args) {
      var D = window.__d, ok = function (x) { return Promise.resolve({ data: x, error: null }); };
      if (name === 'hs_subscriber_zip_health') return ok(D.health);
      if (name === 'hs_zip_chip_causes') return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'function not found' } });
      var z = D.byZip[args.p_zip];
      if (name === 'app_zip_projects_markers') return ok(args.p_authoritative ? z.auth : z.stamped);
      if (name === 'zip_mode_report_sites') return ok(z.report);
      if (name === 'map1_dc_zip_members') return ok(z.dc);
      return Promise.resolve({ data: null, error: { message: 'unexpected rpc ' + name } });
    } };
  }, data);
  for (const f of libs) await page.addScriptTag({ content: readFileSync(join(root, 'lib', f), 'utf8') });
  for (const k of order) await page.evaluate((n) => window.HS[n].mount(window.hsClient, document.getElementById('tab-feed')), k === 's' ? 'acqSubscriberZipHealth' : 'acqZipChipHealth');
  await page.waitForFunction((n) => document.querySelectorAll('#szh-host .szh-card details.zch-zip').length === n && document.querySelector('#zch-host .zch-score'), zips.length, { timeout: 15000 });
  return page;
}

const browser = await chromium.launch();
try {
  for (const order of ['sc', 'cs']) {
    const page = await build(browser, order);
    const t = await tilesPerZip(page);
    const bad = verdict(t, zips);
    ok(bad.length === 0, '1: every ZIP is exactly one tile (mount order ' + order + ')' + (bad.length ? ' — ' + bad.join('; ') : ''));
    ok(Object.keys(t.cards).length === zips.length, '2: ' + zips.length + ' tiles for ' + zips.length + ' ZIPs');
    // Keep every existing row: each tile still carries its original sections.
    const rows = await page.$$eval('#szh-host .szh-card', (cs) => cs.map((c) => ({ head: !!c.querySelector('.szh-head .szh-chip'), table: !!c.querySelector('.szh-tbl'), rows: c.querySelectorAll('.szh-rows > div').length })));
    ok(rows.every((r) => r.head && r.table && r.rows >= 5), '3: every tile keeps its header, verdict badge, feeds/sources table and detail rows');
    // The summary block: scorecard + freshness note, above the tiles, with no ZIP tile of its own.
    const sum = await page.$eval('#zch-host', (el) => ({ score: !!el.querySelector('.zch-score'), fresh: /Fresh means/.test(el.textContent), before: !!(el.compareDocumentPosition(document.getElementById('szh-host')) & Node.DOCUMENT_POSITION_FOLLOWING) }));
    ok(sum.score && sum.fresh && sum.before, '4: scorecard and freshness note are one summary block above the tiles');
    await page.close();
  }
  // Negative controls: the detector must catch a second tile for a ZIP, in each way it could come back.
  const p = await build(browser, 'sc');
  await p.evaluate(() => { const b = document.querySelector('#szh-host details.zch-zip').cloneNode(true); document.getElementById('zch-host').appendChild(b); });
  ok(verdict(await tilesPerZip(p), zips).length > 0, '5a: control — a separate per-ZIP chip tile in the summary block is caught');
  await p.close();
  const p2 = await build(browser, 'sc');
  await p2.evaluate(() => { document.getElementById('szh-host').appendChild(document.querySelector('#szh-host .szh-card').cloneNode(true)); });
  ok(verdict(await tilesPerZip(p2), zips).length > 0, '5b: control — a ZIP shown in two Subscriber ZIP Health tiles is caught');
  await p2.close();
} finally { await browser.close(); }
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
