// Tab 2 · Chip population in a real browser (Chromium): the panel mounts, loads Map 1's modules the way acquisition.html does, reads through a stubbed
// signed-in client (the same RPC names Map 1 calls), and paints 11 cells per ZIP. Run: node test/zip-chip-health.browser.test.mjs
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
const libs = ['project-type.js', 'residential-qualify.js', 'map.js', 'n5-radius.js', 'zip-authoritative.js', 'data.js', 'acq-zip-chip-health.js'];

async function run(browser, withReader) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<!doctype html><html><body><div id="tab-feed"><div id="szh-host">existing section</div></div></body></html>');
  await page.evaluate((d) => {
    window.__d = d;
    window.hsClient = { rpc: function (name, args) {
      var D = window.__d, ok = function (x) { return Promise.resolve({ data: x, error: null }); };
      if (name === 'hs_subscriber_zip_health') return ok(D.health);
      if (name === 'hs_zip_chip_causes') return D.causes ? ok(D.causes) : Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'function not found' } });
      var z = D.byZip[args.p_zip];
      if (name === 'app_zip_projects_markers') return ok(args.p_authoritative ? z.auth : z.stamped);
      if (name === 'zip_mode_report_sites') return ok(z.report);
      if (name === 'map1_dc_zip_members') return ok(z.dc);
      return Promise.resolve({ data: null, error: { message: 'unexpected rpc ' + name } });
    } };
  }, { ...data, causes: withReader ? fixture.causes && { zips: fixture.causes } : null });
  for (const f of libs) await page.addScriptTag({ content: readFileSync(join(root, 'lib', f), 'utf8') });
  await page.evaluate(() => window.HS.acqZipChipHealth.mount(window.hsClient, document.getElementById('tab-feed')));
  await page.waitForFunction((n) => document.querySelectorAll('#zch-host details.zch-zip').length === n, zips.length, { timeout: 15000 });
  return { page, errors };
}

const browser = await chromium.launch();
try {
  const a = await run(browser, false);
  const q = (sel) => a.page.$$eval(sel, (els) => els.length);
  ok(await q('#zch-host details.zch-zip') === 9, '1: nine subscriber ZIPs painted');
  ok(await q('#zch-host .zch-cell') === 99, '2: 11 chip cells per ZIP (7 Type + 4 Stage)');
  ok(await a.page.$eval('#tab-feed', (el) => el.firstElementChild.id) === 'zch-host', '3: the panel sits first on the tab, above the existing section');
  ok((await a.page.$eval('#zch-host', (el) => el.textContent)).includes('Fresh means: this ZIP’s latest accepted refresh is within 72 h and the source has no failure row for this ZIP in the last 48 h.'), '4: the freshness wording is on screen');
  ok((await a.page.$eval('#zch-host', (el) => el.textContent)).includes('0 of 13'), '5: it shows that no source has a recorded schedule');
  const firstZip = await a.page.$eval('#zch-host details.zch-zip .zch-zipn', (el) => el.textContent);
  ok(['07001', '55024'].includes(firstZip), '6: the worst ZIP is first (' + firstZip + ': zero backed chips)');
  ok(await a.page.$eval('#zch-host details.zch-zip', (d) => !d.open && d.querySelector('.zch-body table') !== null), '7: detail is folded and holds the per-chip table');
  await a.page.click('#zch-host details.zch-zip summary');
  ok(await a.page.$eval('#zch-host details.zch-zip', (d) => d.open && d.querySelector('.zch-body').getBoundingClientRect().height > 40), '8: expanding a ZIP shows the per-chip detail');
  ok((await a.page.$eval('#zch-host', (el) => el.textContent)).includes('row-cause reader (hs_zip_chip_causes) is not applied'.replace('row-cause reader', 'Row-cause reader')), '9: with the reader absent the panel says so instead of guessing');
  ok(a.errors.length === 0, '10: no console or page errors with Map 1’s modules loaded outside Map 1 (' + a.errors.join(' | ') + ')');
  await a.page.close();

  const b = await run(browser, true);
  const t = await b.page.$eval('#zch-host', (el) => el.textContent);
  ok(!t.includes('Row-cause reader (hs_zip_chip_causes) is not applied') && /newer than the serving generation/.test(t) && /unresolved by it/.test(t), '11: with the reader answering, rows not drawn are split (newer than the serving generation / unresolved)');
  ok(b.errors.length === 0, '12: no errors with the reader present');
  await b.page.setViewportSize({ width: 390, height: 800 });
  ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '13: no horizontal page scroll at phone width');
  await b.page.close();
} finally { await browser.close(); }
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
process.exit(fails ? 1 : 0);
