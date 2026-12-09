// verify-communities.mjs — live end-to-end check of the NEW-layout community page.
//
// WHY THIS EXISTS: the build sandbox has no network egress to Supabase / homesignal.net,
// so the go-live can only be verified by data + code inspection, never an actual browser
// load. This script closes that gap by running where egress works — GitHub Actions — and
// driving the REAL site with a headless browser.
//
// The site was switched to the new layout (community.html reads the app_* tables via the
// public anon key + RLS and the data-quality gate). This walks community.html?zip= — the
// LEGACY DYNAMIC surface — and asserts, live, for EVERY materialized page in any state:
//   1. data_quality=pass          ⇒ the page renders REAL, sourced content (stat strip +
//      record cards); coverage_coming ⇒ the honest coverage state, never a PASS layout.
//   2. the page is NEVER indexable ⇒ robots stays noindex whatever the database says, and
//      a sample of never-materialized ZIPs renders without error, noindexed.
//   3. Anti-fabrication: every "View public record" link is a real http URL.
//   4. Phase 0: the cross-state ZIP modeling guard (browser-free).
//
// ⚖️ WHAT THIS FILE DOES *NOT* ASSERT, AND WHY — corrected 2026-09-11 after 12 consecutive
// red runs. It used to require `app_community_meta.indexable=true ⇒ robots=index` HERE. Two
// separate things made that wrong the moment #1023 landed (2026-09-04; last green run
// 2026-09-03):
//   * WRONG DOCUMENT. The canonical crawlable community page is /community/<zip>/, whose
//     robots is written into the INITIAL HTML at build time from RULE F by
//     scripts/gen_zip_pages.py. community.html hardcodes `noindex, nofollow` and
//     lib/community-page.js has zero robots writes — #1023 deleted the inline
//     setIndexable() that used to promote this page client-side, deliberately: "a crawler
//     that does not execute JS must see the same decision as one that does."
//   * WRONG FLAG. app_community_meta.indexable is the DEVELOPMENT / Map 1 gate, not this
//     page's. gen_zip_pages.py reads it into `dev_indexable` and never uses it.
// The canonical page's robots IS verified, by scripts/prove-zip-pages-live.mjs
// (verify-zip-pages-live.yml): index,follow on a Rule F pass, noindex,follow on a fail,
// UA-invariant, and /community/00000/ never indexable. It is not duplicated here.
//
// Config via env: SITE_BASE (default https://jodytracks.com), SAMPLE (cap walked ZIPs for
// a quick smoke run), CONCURRENCY (default 8), DELAY_MS (pause after each page per worker, default 0),
// ROTATE=quarter (one quarter of the ZIPs by day-of-year mod 4 + the fixed canary set; QUARTER=0..3 overrides the day).

import { readFileSync } from 'node:fs';
import { selectWalk } from './lib/walk-select.mjs';
import { canaryLine } from './lib/canary-line.mjs';
import { chromium } from 'playwright';
import { assertCommunityRow, indexable } from './lib/verify-communities-assert.mjs';
import { surfaceBanner } from './lib/surface-banner.mjs';
import { loadDeployedCoverage, readCoverageInPage, judgeCoverage } from './lib/zip-coverage-live.mjs';
import {
  loadZipStateCrosswalk,
  assertQuarantineIsHonest,
  checkZipStateIntegrity,
  QUARANTINED_ZCTA_ONLY,
} from './lib/zip-state-crosswalk.mjs';

// ── Single source of truth for the anon key + URL: read them out of config.js (the ONE
//    place the app config lives now). Format: `SUPABASE_URL: 'https://…'`. ──
const cfg = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
const grab = (name) => {
  const m = cfg.match(new RegExp(`${name}\\s*:\\s*'([^']+)'`));
  if (!m) throw new Error(`Could not read ${name} from config.js`);
  return m[1];
};
const SUPABASE_URL = grab('SUPABASE_URL');
const SUPABASE_ANON_KEY = grab('SUPABASE_ANON_KEY');
const SITE_BASE = (process.env.SITE_BASE || 'https://jodytracks.com').replace(/\/$/, '');
const SAMPLE = process.env.SAMPLE ? parseInt(process.env.SAMPLE, 10) : 0;
const CONCURRENCY = Math.max(1, process.env.CONCURRENCY ? parseInt(process.env.CONCURRENCY, 10) : 8);
// Pause after each page, per worker (ms). 0 = none (the old behaviour). Added 2026-12-04 to keep the walk from flooding production.
const DELAY_MS = Math.max(0, process.env.DELAY_MS ? parseInt(process.env.DELAY_MS, 10) : 0);
// ROTATE=quarter: walk one quarter of the ZIPs (day-of-year mod 4, or QUARTER=0..3) plus the fixed canary set. Empty = every ZIP.
const ROTATE = process.env.ROTATE || '';

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!res.ok) throw new Error(`Supabase read failed (${path}): ${res.status} ${await res.text()}`);
  return res.json();
}

// A single transient Playwright nav timeout among thousands of materialized pages must
// not fail the whole run — retry once at a longer budget before giving up (mirrors the
// same guard in verify-development.mjs).
//
// NOT `networkidle` (changed 2026-08-02). This job went red daily with
// "page.goto: Timeout 45000ms exceeded" on many community.html?zip= URLs — both the 30s
// attempt AND the 45s retry, so not transient. `networkidle` waits for a 500ms quiet window
// across the WHOLE page; a community page issues several Supabase reads and runs 8 of these
// concurrently, so as the DB grew the network stopped going quiet inside the budget.
//
// It was also redundant. readPage() already waits on the precise readiness signal — #commPage
// having rendered text, which by construction only happens AFTER the async data reads resolve.
// Waiting for the document, then for the thing we actually need, is both faster and correct;
// a global quiet-network heuristic is neither.
async function gotoWithRetry(page, target) {
  try {
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 30000 });
  } catch (e) {
    if (!String(e && e.message).includes('Timeout')) throw e;
    console.log(`  ~ nav timeout, retrying once: ${target}`);
    await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45000 });
  }
}

// Read the rendered community page state: which gate branch rendered, whether it's
// indexable, the H1, and the record links (for the anti-fabrication check).
async function readPage(page, zip) {
  const target = `${SITE_BASE}/community.html?zip=${zip}`;
  await gotoWithRetry(page, target);
  // The loader renders into #commPage after the async data reads resolve. Wait for content.
  // This is now the ONLY readiness gate (goto stops at domcontentloaded), so it carries the
  // budget the nav used to hold. A failure here is also a far better diagnostic than an opaque
  // nav timeout: it says the page loaded but never rendered, naming the ZIP.
  try {
    await page.waitForFunction(() => {
      const p = document.getElementById('commPage');
      return !!document.getElementById('hs-zip-coverage')   // the ZIP coverage panel (lib/zip-coverage.json)
        || !!(p && p.textContent && p.textContent.trim().length > 0);
    }, { timeout: 45000 });
  } catch (e) {
    throw new Error(`community.html?zip=${zip}: #commPage never rendered within 45s (${String(e && e.message).slice(0, 80)})`);
  }
  const wh = await page.evaluate(readCoverageInPage);
  if (wh.panel) return { ...wh, coveragePanel: true };
  return page.evaluate(() => {
    const p = document.getElementById('commPage');
    const robots = (document.getElementById('robots-meta') || {}).getAttribute
      ? document.getElementById('robots-meta').getAttribute('content') : '';
    const txt = p.textContent || '';
    const h1 = (p.querySelector('h1') || {}).textContent || '';
    const isPass = !!p.querySelector('.strip');                      // pass renders the stat strip
    const isCoverage = /Coverage coming/i.test(txt);
    const isNotCovered = /isn.?t covered yet/i.test(txt);
    const recordLinks = [...p.querySelectorAll('a')]
      .filter(a => /public record/i.test(a.textContent || ''))
      .map(a => a.getAttribute('href') || '');
    return { robots: robots || '', h1, isPass, isCoverage, isNotCovered, recordLinks };
  });
}

// `indexable` + the whole per-row comparison now live in the pure core so the RACE GUARD is
// unit-testable offline (see scripts/lib/verify-communities-assert.mjs and its suite).
// eslint-disable-next-line no-unused-vars


// ── PHASE 0: cross-state ZIP modeling guard (data-only, no browser) ────────────
// Reads every communities row and asserts the geographic model against the
// authoritative USPS crosswalk. This runs BEFORE the browser walk because it is
// cheap, deterministic, and catches a class the page walk cannot see: a ZIP page
// modeled under the wrong state renders perfectly — it just inherits a foreign
// state's government and anchors that state's content. See
// scripts/lib/zip-state-crosswalk.mjs for the invariant and the quarantine list.
async function verifyZipStateModel() {
  const crosswalk = loadZipStateCrosswalk(new URL('../docs/zip-state-v3.csv', import.meta.url));
  assertQuarantineIsHonest(crosswalk);

  let rows = [];
  for (let last = ''; ;) {
    const page = await rest(
      `communities?select=id,name,slug,level,state,county,parent_id,zip_codes&order=id.asc&limit=1000` +
      (last ? `&id=gt.${encodeURIComponent(last)}` : '')
    );
    rows.push(...page);
    if (page.length < 1000) break;
    last = page[page.length - 1].id;
  }

  const violations = checkZipStateIntegrity(rows, crosswalk);
  const zipPages = rows.filter((r) => r.level === 'zip').length;
  const quarantined = Object.keys(QUARANTINED_ZCTA_ONLY);
  console.log(
    `Cross-state ZIP guard: ${zipPages} ZIP page(s) checked against docs/zip-state-v3.csv ` +
    `(${crosswalk.size} authoritative ZIPs; ${quarantined.length} quarantined: ${quarantined.join(', ')}) ` +
    `→ ${violations.length} violation(s)`
  );
  for (const v of violations) console.log(`  ✗ [${v.rule}] ${v.zip}: ${v.detail}`);
  if (!violations.length) console.log('  ✓ every modeled ZIP agrees with the authoritative USPS state');
  return violations.map((v) => `cross-state ZIP model [${v.rule}] ${v.zip}: ${v.detail}`);
}

async function main() {
  surfaceBanner('verify-communities');
  // NATIONWIDE SUBSTANCE GATE (PLAN.md §11, founder-approved threshold c): every
  // materialized page is verified against its materializer-stamped `indexable` flag —
  // pass AND (dev-backed OR >=3 facilities), ONE rule computed in SQL and read by the
  // pages, the sitemap generator, and this verifier. Assertions:
  //   indexable=true  ⇒ page renders real records AND robots=index
  //   indexable=false ⇒ robots=noindex (pass-but-thin AND coverage-coming both prove it)
  // KEYSET-paginated: PostgREST caps un-paginated reads at 1,000 rows — a bare
  // limit=100000 silently truncated the walk once WA pushed the meta table past 1,000
  // (the 99xxx ZIPs were never checked). zip=gt.<last> pages cover every row.
  //
  // Phase 0 first: the model check is cheap and browser-free, so a geographic
  // modeling defect is reported even if the page walk later has trouble.
  const modelFails = await verifyZipStateModel();
  // ZIP COVERAGE (founder, 2026-10-03): the model the live site serves.
  const WH = await loadDeployedCoverage(SITE_BASE);
  console.log('ZIP coverage panels: ' + WH.note);
  let withheldOk = 0;

  let walked = [];
  for (let last = ''; ;) {
    const page = await rest(`app_community_meta?select=zip,name,state,data_quality,indexable&order=zip.asc&limit=1000` + (last ? `&zip=gt.${encodeURIComponent(last)}` : ''));
    walked.push(...page);
    if (page.length < 1000) break;
    last = page[page.length - 1].zip;
  }
  let canaryZips = new Set();   // the fixed canary set (quarter mode only); summarised in the closing report
  {
    const canary = ROTATE === 'quarter'
      ? JSON.parse(readFileSync(new URL('./lib/verify-communities-canary.json', import.meta.url), 'utf8')).zips.map((z) => z.zip)
      : [];
    const sel = selectWalk(walked, { rotate: ROTATE, quarter: process.env.QUARTER === undefined || process.env.QUARTER === '' ? null : process.env.QUARTER, canary, sample: SAMPLE });
    walked = sel.walked;
    canaryZips = new Set(canary);
    if (ROTATE === 'quarter') {
      console.log(`Rotating walk: quarter ${sel.quarter} of 4 + ${sel.canary_in_run} canary ZIP(s) → ${walked.length} page(s)` +
        (sel.canary_missing.length ? `; CANARY ZIPs NOT IN THE REGISTRY (reported, not walked): ${sel.canary_missing.join(', ')}` : ''));
    }
  }
  // A sample of modeled-but-never-materialized ZIPs (no app_* row): must render the
  // honest not-covered state and stay noindexed. DERIVED DYNAMICALLY (not hardcoded)
  // so it never needs a manual swap when a state opens — a hardcoded list silently
  // rots the moment its ZIP materializes (44113 broke this the day Ohio opened; 97201
  // the day Oregon did). We pull modeled level=zip ZIPs and keep the first few that
  // have NO app_community_meta row, confirmed against the same meta set we just walked.
  const materializedZips = new Set();
  {
    let mlast = '';
    for (;;) {
      const page = await rest(`app_community_meta?select=zip&order=zip.asc&limit=1000` + (mlast ? `&zip=gt.${encodeURIComponent(mlast)}` : ''));
      if (!page.length) break;
      for (const r of page) materializedZips.add(r.zip);
      mlast = page[page.length - 1].zip;
    }
  }
  const nonUt = [];
  {
    // One page of modeled ZIP rows is plenty to find a handful with no meta row.
    const rows = await rest(`communities?select=zip_codes&level=eq.zip&order=id.asc&limit=4000`);
    for (const row of rows) {
      for (const z of (row.zip_codes || [])) {
        if (/^\d{5}$/.test(z) && !materializedZips.has(z) && !WH.zips.has(z) && !nonUt.includes(z)) { nonUt.push(z); break; }
      }
      if (nonUt.length >= 4) break;
    }
  }
  if (!nonUt.length) console.log('  (no unmaterialized modeled ZIP found to sample — every modeled ZIP is materialized)');

  console.log(`Verifying ${walked.length} materialized page(s) + ${nonUt.length} unmaterialized page(s) against ${SITE_BASE}`);

  const browser = await chromium.launch();
  const fails = [...modelFails];

  // --- Materialized pages: substance flag drives BOTH assertions ---
  let cursor = 0;
  let reReads = 0;
  async function walkWorker() {
    const page = await browser.newPage();
    for (;;) {
      const i = cursor++;
      if (i >= walked.length) break;
      const row = walked[i];
      try {
        const st = await readPage(page, row.zip);
        if (WH.modes.has(row.zip) || st.coveragePanel) {
          const wf = judgeCoverage(row.zip, WH.modes.get(row.zip), st);
          if (wf.length) fails.push(...wf);
          else { withheldOk++; console.log(`  ✓ ${row.zip} → ${WH.modes.get(row.zip)} coverage panel, noindex`); }
          continue;
        }
        const res = await assertCommunityRow(row, st, async (zip) =>
          (await rest(`app_community_meta?select=zip,data_quality,indexable&zip=eq.${encodeURIComponent(zip)}`))[0] || null);
        if (res.reRead) reReads++;
        for (const n of res.notes) console.log(n);
        fails.push(...res.fails);
      } catch (e) {
        fails.push(`${row.state} ${row.zip} (${row.name}): ${e.message.split('\n')[0]}`);
      } finally {
        // finally, not a trailing statement: the coverage-panel branch above `continue`s, and that must be paced too.
        if (DELAY_MS) await new Promise((r) => setTimeout(r, DELAY_MS));
      }
    }
    await page.close();
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, walked.length || 1) }, () => walkWorker()));

  // --- Unmaterialized pages: must render (no crash) AND be noindexed ---
  for (const zip of nonUt) {
    const page = await browser.newPage();
    try {
      const st = await readPage(page, zip);
      if (indexable(st.robots)) {
        fails.push(`unmaterialized ${zip}: page is INDEXABLE but has no substance flag (robots="${st.robots}")`);
      } else if (!(st.isPass || st.isCoverage || st.isNotCovered)) {
        fails.push(`unmaterialized ${zip}: page rendered an unrecognized state (possible error)`);
      } else {
        console.log(`  ✓ unmaterialized ${zip} → noindex · ${st.isPass ? 'pass(hidden)' : st.isCoverage ? 'coverage-coming' : 'not-covered'}`);
      }
    } catch (e) {
      fails.push(`unmaterialized ${zip}: ${e.message.split('\n')[0]}`);
    }
    await page.close();
  }

  await browser.close();

  const nIdx = walked.filter((r) => r.indexable).length;
  const summary = [
    `# Community page verification (nationwide substance gate)`,
    ``,
    `- Site: ${SITE_BASE}`,
    `- Materialized pages checked: **${walked.length}** (all must render their stamped state and stay noindex; `
      + `${nIdx} carry the development gate, which is /community/<zip>/'s business, not this page's)`,
    `- Rows re-read after a mid-walk materializer change: **${reReads}**`,
    `- ZIP coverage panels (lib/zip-coverage.json, as deployed): **${WH.modes.size}**, of which **${withheldOk}** were walked and showed the right panel on a noindex URL`,
    `- Unmaterialized pages checked: **${nonUt.length}** (must be noindexed)`,
    `- Cross-state ZIP model violations: **${modelFails.length}** (every ZIP page vs the authoritative USPS state)`,
    ...(ROTATE === 'quarter' ? [canaryLine(walked, fails, canaryZips)] : []),
    `- Failed: **${fails.length}**`,
    ...(fails.length ? [``, `## Failures`, ...fails.map((f) => `- ${f}`)] : [``, `Every page renders the state its row stamps, links only to real public records, and stays noindex — the dynamic page never promotes itself. ✓`]),
  ].join('\n');
  console.log('\n' + summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
  }
  if (fails.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
