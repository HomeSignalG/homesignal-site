// Tab 2 card order is fixed by the page's own markup, whatever order the scripts load or answer in.
// Run: node test/acquisition-tab2-order.browser.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS' : 'FAIL') + ' — ' + name); if (!c) fails++; };
const html = readFileSync(join(root, 'acquisition.html'), 'utf8');

// 1. The markup: the four cards then the snapshot, in that order, each with reserved space.
const m = html.match(/<div class="tab" id="tab-feed">([\s\S]*?)\n    <\/div>\n    <div class="tab" id="tab-projects">/);
ok(!!m, '1a: #tab-feed markup found');
const markup = m ? m[1] : '';
const ids = [...markup.matchAll(/<div id="([a-z-]+)"/g)].map((x) => x[1]);
ok(JSON.stringify(ids) === JSON.stringify(['zch-host', 'szh-host', 'zfh-host', 'feed-inv-slot', 'feed-snapshot']), '1b: fixed order is Chip population, Subscriber ZIP Health, ZIP-feed roll-up, Feed Inventory, snapshot (' + ids.join(', ') + ')');
['zch-host', 'szh-host', 'zfh-host', 'feed-inv-slot'].forEach((id) => ok(new RegExp('#' + id + '\\{min-height:\\d+px\\}').test(html), '1c: ' + id + ' reserves space'));
ok(/if\(id==='feed' && \$\('feed-snapshot'\)\) el=\$\('feed-snapshot'\);/.test(html), '1d: the snapshot render writes into its own slot, so it cannot wipe the cards');
ok(/slot\.appendChild\(card\)/.test(html), '1e: the Feed Inventory card is placed in its slot, not at the top');
for (const lib of ['acq-subscriber-zip-health', 'acq-zip-feed-health', 'acq-zip-chip-health']) {
  const src = readFileSync(join(root, 'lib', lib + '.js'), 'utf8');
  ok(/querySelector\('#(szh|zfh|zch)-host'\)/.test(src), '1f: ' + lib + ' reuses the host that is already in the page');
}

// 2. Executed: mount the three modules in every order, with answers arriving in different orders; the card order must not move.
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP 2 — playwright is not available'); process.exit(fails ? 1 : 0); }
const libs = ['project-type.js', 'residential-qualify.js', 'map.js', 'n5-radius.js', 'zip-authoritative.js', 'data.js', 'acq-subscriber-zip-health.js', 'acq-zip-feed-health.js', 'acq-zip-chip-health.js'];
const mounts = { s: 'acqSubscriberZipHealth', f: 'acqZipFeedHealth', c: 'acqZipChipHealth' };
const orders = ['scf', 'sfc', 'csf', 'cfs', 'fsc', 'fcs'];
const want = ['zch-host', 'szh-host', 'zfh-host', 'feed-inv-slot', 'feed-snapshot'];
const browser = await chromium.launch();
try {
  for (const order of orders) {
    for (const delays of [[0, 0, 0], [60, 5, 30], [5, 60, 5]]) {
      const page = await browser.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
      await page.setContent('<!doctype html><html><body><div id="tab-feed">' + markup + '</div></body></html>');
      await page.evaluate((d) => {
        window.hsClient = { rpc: function (name) {
          var i = name === 'hs_subscriber_zip_health' ? 0 : name === 'hs_zip_feed_health_monitor' ? 1 : 2;
          return new Promise(function (res) { setTimeout(function () { res({ data: name === 'hs_subscriber_zip_health' ? { zips: [] } : null, error: name === 'hs_subscriber_zip_health' ? null : { message: 'stub' } }); }, d[i]); });
        } };
      }, delays);
      for (const f of libs) await page.addScriptTag({ content: readFileSync(join(root, 'lib', f), 'utf8') });
      for (const k of order) await page.evaluate((n) => window.HS[n].mount(window.hsClient, document.getElementById('tab-feed')), mounts[k]);
      await page.waitForTimeout(250);
      const got = await page.$$eval('#tab-feed > div', (els) => els.map((e) => e.id));
      ok(JSON.stringify(got) === JSON.stringify(want), '2: mount order ' + order + ', answer delays ' + delays.join('/') + ' -> ' + got.join(', '));
      ok(errors.length === 0, '2: no page errors (' + errors.join('; ') + ')');
      await page.close();
    }
  }
} finally { await browser.close(); }
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
