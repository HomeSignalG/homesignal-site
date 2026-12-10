// TAB 2 · SUBSCRIBER ZIP HEALTH (2026-11-19). Run: node test/subscriber-zip-health.test.mjs
// The facts below are the reader's real output for the two subscriber ZIPs on 2026-11-19 (trimmed), so the verdicts are
// checked against production shapes, then each rule is flipped to prove it is load-bearing.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m); } };

const ctx = { console, Date }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(rd('../lib/acq-subscriber-zip-health.js'), ctx);
const H = ctx.HS.acqSubscriberZipHealth, verdict = ctx.HS.subscriberZipVerdict;
const NOW = Date.parse('2026-11-19T18:00:00Z');

const src = (o) => Object.assign({ registry_id: 'phoenix-building-permits', records: 2048, newest_filed: '2026-11-17', last_seen: '2026-11-18T18:45:29Z',
  cadence: null, connection: null, failures_48h: 0, last_failed: null, failure_reason: null }, o);
const z85083 = () => ({ zip: '85083', subscribers: 1, report: { refreshed_at: '2026-11-18T13:14:00Z', facilities_unavailable: false },
  sources: [src({}), src({ registry_id: 'adot-tip-fy2026-2030', records: 1, newest_filed: null })], failures_without_records: [],
  recent_live_records: 631, drawn_on_map1: 4, drawn_on_other_zip: 627, not_in_serving_generation: 0,
  posts: { draft: { n: 1 }, skipped: { n: 2 }, published: { n: 1 } }, government: { feeds_active: 8, feeds_total: 9, newest_item: '2026-11-17T20:44:40Z' },
  email: { published_posts: 1, deliveries: 2, duplicate_deliveries: 0 } });
const z64166 = () => ({ zip: '64166', subscribers: 1, report: { refreshed_at: '2026-11-18T04:28:00Z', facilities_unavailable: true },
  sources: [src({ registry_id: 'kcmo-development-cases', records: 71, newest_filed: '2026-11-09' })], failures_without_records: [],
  recent_live_records: 10, drawn_on_map1: 2, drawn_on_other_zip: 8, not_in_serving_generation: 0, posts: { skipped: { n: 1 } },
  government: { feeds_active: 8, feeds_total: 9, newest_item: '2026-11-17T01:02:36Z' }, email: { published_posts: 0, deliveries: 0, duplicate_deliveries: 0 } });

// 1 · verdicts on the production shapes
ok(verdict(z85083(), NOW).key === 'UNVERIFIED', '85083: schedule not recorded in the source registry -> UNVERIFIED, never captured/healthy');
ok(verdict(z64166(), NOW).reasons.some((r) => /EPA facility layer unavailable/.test(r)), '64166: unavailable EPA layer is named as a reason');
// 2 · with every instrument present, activity is judged from the newest filed date
const full = (z) => { z.sources.forEach((s) => { s.cadence = 'daily'; }); z.report.facilities_unavailable = false; return z; };
ok(verdict(full(z85083()), NOW).key === 'ACTIVITY_CAPTURED', 'instrumented + filed within 30 days -> activity captured');
const quiet = full(z85083()); quiet.sources.forEach((s) => { s.newest_filed = '2026-09-01'; });
ok(verdict(quiet, NOW).key === 'NO_NEW_DEVELOPMENT_ACTIVITY', 'instrumented + nothing in 30 days -> no new activity (distinct from failure/missing)');
// 3 · the four failure-ish states stay distinct and outrank the quiet ones
const f = full(z85083()); f.sources[0].failures_48h = 2; f.sources[0].failure_reason = '57014';
ok(verdict(f, NOW).key === 'FAILED_INGESTION', 'a failed read in 48 h -> failed ingestion');
const st = full(z85083()); st.report.refreshed_at = '2026-11-15T00:00:00Z';
ok(verdict(st, NOW).key === 'FAILED_INGESTION', 'report older than 72 h -> failed ingestion');
const none = full(z85083()); none.sources = [];
ok(verdict(none, NOW).key === 'MISSING_SOURCE_COVERAGE', 'no source ever stored a record -> missing source coverage');
const miss = full(z85083()); miss.not_in_serving_generation = 3;
ok(verdict(miss, NOW).key === 'RECORDS_MISSING_FROM_MAP1', 'records in no Map 1 -> missing from Map 1');
const other = full(z85083());
ok(verdict(other, NOW).key !== 'RECORDS_MISSING_FROM_MAP1', 'records drawn on a NEIGHBOURING ZIP are not counted as missing');
const nofail = full(z85083()); nofail.failures_without_records = [{ registry_id: 'x', failures_48h: 1, reason: 'r' }];
ok(verdict(nofail, NOW).key === 'FAILED_INGESTION', 'a failing source that stored nothing still fails the ZIP');
const noRep = full(z85083()); noRep.report = null;
ok(verdict(noRep, NOW).key === 'UNVERIFIED', 'no cached report -> unverified');

// 4 · rendering
const html = H.renderZips({ zips: [z85083(), z64166()] }, NOW);
ok(/85083/.test(html) && /64166/.test(html) && /Unverified coverage/.test(html), 'both ZIPs render with their verdict');
ok(/expected schedule not recorded/.test(html), 'the missing schedule is shown, not hidden');
ok(/Not instrumented/.test(html), 'every card states that official-record reconciliation is not standing');
ok(/no published MAPS post for this ZIP/.test(html), 'email readiness says why nothing can go out (64166)');
ok(/2 delivery row\(s\), no duplicates/.test(html), 'email readiness reports deliveries and no duplicates (85083)');
const dup = z85083(); dup.email.duplicate_deliveries = 1;
ok(/duplicate delivery row/.test(H.renderZips({ zips: [dup] }, NOW)), 'a duplicate delivery is flagged');
ok(/unverified state, not an all-clear/.test(H.renderZips({ zips: [] }, NOW)), 'an empty answer is unverified, not an all-clear');
const xss = z85083(); xss.sources[0].registry_id = '<img src=x onerror=alert(1)>';
ok(!/<img src=x/.test(H.renderZips({ zips: [xss] }, NOW)), 'source names are escaped');
ok(!/>Healthy</.test(html) && !/class="szh-st szh-st-ok"/.test(html), 'no Healthy badge is printed for a ZIP with no schedule evidence (the word appears only in the caveat)');
ok(/workbook\u2019s labels \(Healthy, Stale, Error, Verified zero, Unknown, N\/A, Paused\)/.test(html), 'the card names the workbook labels and the definition doc');

// 5 · wiring and SQL shape
const page = rd('../acquisition.html'), sql = rd('../docs/subscriber-zip-health.sql'), lib = rd('../lib/acq-subscriber-zip-health.js');
ok(/lib\/acq-subscriber-zip-health\.js\?v=[0-9a-f]{8}/.test(page), 'the page loads the module with a content key');
ok(/name:'hs_subscriber_zip_health', start:function\(\)\{[\s\S]{0,260}acqSubscriberZipHealth\.mount\(tab2Client, \$\('tab-feed'\)\)/.test(page) && page.indexOf("name:'hs_subscriber_zip_health'") < page.indexOf("name:'hs_feed_inventory_summary'"), 'it mounts on Tab 2 as the FIRST step of the ordered load (its read starts before the feed inventory and ZIP behavior reads; the card position is fixed by the page markup)');
ok(/hs_subscriber_zip_health/.test(lib) && !/\.from\(/.test(lib), 'the page reads one gated RPC and no table');
ok(/dashboard_admins/.test(sql) && /grant execute on function public\.hs_subscriber_zip_health\(\) to authenticated/.test(sql) && /revoke all on function public\.hs_subscriber_zip_health\(\) from public, anon/.test(sql), 'the reader is admin-gated and closed to anon');
ok(/revoke all on function public\._hs_subscriber_zip_health_core\(\) from public, anon, authenticated/.test(sql), 'the core function is not callable by any visitor role');
ok(!/\b(insert|update|delete)\b\s+(into\s+)?public\./i.test(sql.replace(/--[^\n]*/g, '')), 'the SQL writes nothing');
ok(/bsky_maps_priority_classification/.test(sql) && !/isEligible/.test(sql.replace(/--[^\n]*/g, '')), 'subscribers come from the ingest view; no eligibility rule is re-implemented');

// 6 · FEEDS COVERING THIS ZIP (2026-12-01). Rows are the reader's real output for 07001 / 46124 (trimmed), checked then flipped.
const FS = ctx.HS.feedStatus, sortFeeds = ctx.HS.sortFeeds;
const NOW2 = Date.parse('2026-12-01T16:00:00Z');
const REP = '2026-12-01T10:00:00Z'; // 6 h before NOW2
const dev = (o) => Object.assign({ kind: 'development_source', name: 'nj-stip-projects', coverage_level: 'state', declared: true, records: 2, newest_filed: '2015-01-21',
  last_read: '2026-11-20T20:31:28Z', zip_report_refreshed_at: REP, expected_interval_h: 53, stale_after_h: 72, cadence: null, failures_48h: 0, last_error: null }, o);
const gov = (o) => Object.assign({ kind: 'government_feed', name: 'mtg-middlesex-county-nj-elections-voting', coverage_level: 'county', community: 'Middlesex County',
  active: true, target_table: 'meetings', records: 0, newest_item: null, last_stored: null, host: 'middlesexcountynj.iqm2.com' }, o);
const hoursAgo = (h) => new Date(NOW2 - h * 36e5).toISOString();
ok(FS(dev({ failures_48h: 1, last_error: 'fetch failed: ArcGIS error: Token Required' }), NOW2).key === 'ERROR', 'a failed read in 48 h -> Failed, error carried');
ok(FS(dev({ failures_48h: 1, last_error: 'fetch failed: ArcGIS error: Token Required' }), NOW2).detail.indexOf('Token Required') >= 0, 'the Failed detail shows the error text');
ok(FS(dev({ failures_48h: 1, zip_report_refreshed_at: hoursAgo(1) }), NOW2).key === 'ERROR', 'a recent ZIP report refresh does not hide a failure: still Failed');
ok(FS(dev({ records: 0, zip_report_refreshed_at: null }), NOW2).key === 'UNKNOWN', 'declared, 0 records, no ZIP report time -> Unknown (not Verified zero)');
ok(FS(dev({ records: 0, failures_48h: 2 }), NOW2).key === 'ERROR', 'declared, 0 records WITH a failure -> Failed, not Declared but empty');
ok(FS(dev({ zip_report_refreshed_at: null }), NOW2).key === 'UNKNOWN', 'records but no ZIP report refresh recorded -> Never read');
ok(FS(dev({}), NOW2).key === 'HEALTHY', 'ZIP report refreshed within 72 h and no failure -> Healthy ');
ok(FS(dev({ expected_interval_h: null, stale_after_h: null }), NOW2).key === 'UNKNOWN', 'no schedule recorded -> Unverified, never Healthy');
ok(FS(dev({ expected_interval_h: undefined, stale_after_h: undefined }), NOW2).key === 'UNKNOWN', 'a reader that returns no schedule fields -> Unverified');
const { zip_report_refreshed_at: _drop, ...noRepFeed } = dev({});
ok(FS(noRepFeed, NOW2).key === 'UNKNOWN', 'a reader that does not return the ZIP report time -> Unverified, never judged on last_seen_at');
// boundaries on the 53 h expected interval and the 72 h stale limit
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(52.9) }), NOW2).key === 'HEALTHY', 'just inside 53 h -> Healthy ');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(53) }), NOW2).key === 'HEALTHY', 'exactly 53 h (the expected interval) -> Healthy ');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(53.1) }), NOW2).key === 'HEALTHY', 'past 53 h but inside the 72 h grace -> Healthy ');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(71.9) }), NOW2).key === 'HEALTHY', 'just inside 72 h -> Healthy ');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(72) }), NOW2).key === 'HEALTHY', 'exactly 72 h -> Healthy  (stale means OLDER than 72 h)');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(72.1) }), NOW2).key === 'STALE', 'just past 72 h -> Stale');
ok(FS(dev({ zip_report_refreshed_at: hoursAgo(200) }), NOW2).key === 'STALE', 'far past 72 h -> Stale');
ok(FS(dev({ last_read: hoursAgo(500), zip_report_refreshed_at: hoursAgo(2) }), NOW2).key === 'HEALTHY', 'an old app_projects write time does not make a freshly read source Stale');
ok(FS(dev({ stale_after_h: 100, zip_report_refreshed_at: hoursAgo(90) }), NOW2).key === 'HEALTHY', 'the stale limit comes from the stored rule, not a constant');
ok(FS(gov({ active: false }), NOW2).key === 'PAUSED', 'an inactive government feed is Inactive (not a failure)');
ok(FS(gov({}), NOW2).key === 'UNKNOWN', 'an active government meetings feed with 0 rows -> Unknown (no per-feed read time)');
ok(FS(gov({ records: null, target_table: 'alerts' }), NOW2).key === 'UNKNOWN', 'an alerts feed has no per-feed record count or read time -> Unverified');
ok(FS(gov({ records: 45, newest_item: '2026-12-29T07:00:00Z' }), NOW2).key === 'UNKNOWN', 'a government feed with stored rows but no recorded read time -> Unverified');
const mixed = [dev({ name: 'ok-src' }), gov({ active: false, name: 'off-feed' }), dev({ records: 0, name: 'empty-src' }), dev({ failures_48h: 1, name: 'bad-src', last_error: 'x' })];
ok(sortFeeds(mixed, NOW2).map((e) => e.f.name).join() === 'bad-src,empty-src,ok-src,off-feed', 'rows sort worst status first (Failed, Declared but empty, Unverified, Inactive)');
const withFeeds = () => { const z = z85083(); z.feeds_covering = [dev({ name: 'nj-stip-projects', failures_48h: 1, last_error: 'Token Required' }), dev({ name: 'declared-only', records: 0, last_read: null, coverage_level: 'county' }), gov({}), gov({ name: 'gov-x', target_table: 'alerts', records: null })]; return z; };
const fh = H.renderZips({ zips: [withFeeds()] }, NOW2);
ok(/Feeds covering this ZIP/.test(fh) && /declared-only/.test(fh) && /mtg-middlesex-county-nj-elections-voting/.test(fh) && /gov-x/.test(fh), 'the card lists development sources and every government feed, including the empty ones');
ok(/szh-st-info[^>]*>Verified zero/.test(fh) && /szh-st-bad[^>]*>Error/.test(fh), 'Verified zero and Error have different badge colours');
ok(/not recorded/.test(fh), 'a value nothing recorded reads "not recorded"');
ok(/Map 1<\/b>/.test(fh) && /ZIP report<\/b>/.test(fh) && /Bluesky MAPS posts<\/b>/.test(fh) && /Email alert<\/b>/.test(fh) && /Not instrumented<\/b>/.test(fh), 'the Map 1, ZIP report, Bluesky, Email and Not instrumented lines are kept');
ok(/each feed is listed in the table above/.test(fh) && /8 of 9 active/.test(fh), 'the government count stays as a one-line summary');
ok(/not a standing completeness check against each city/.test(fh), 'the header caveat is kept');
const oldHtml = H.renderZips({ zips: [z85083()] }, NOW2);
ok(/Development source/.test(oldHtml) && !/Feeds covering this ZIP/.test(oldHtml), 'a reader without feeds_covering (SQL not applied yet) still renders the old table');
ok(verdict(withFeeds(), NOW2).key === verdict(z85083(), NOW2).key, 'the per-ZIP verdict is unchanged by the new list');
ok(/\besc\(/.test(lib) && !/innerHTML\s*=\s*[^;]*\bf\.name\b/.test(lib), 'feed names go through esc()');
const evil = withFeeds(); evil.feeds_covering[0].name = '<img src=x onerror=1>';
ok(H.renderZips({ zips: [evil] }, NOW2).indexOf('<img src=x') < 0, 'a hostile feed name cannot inject markup');

// 6b · EXPECTED SCHEDULE COLUMN AND LIVE-SHAPED CARDS (2026-12-04)
const live46124 = () => { const z = z85083(); z.zip = '46124'; z.report.refreshed_at = hoursAgo(8); z.sources = [src({ registry_id: 'indot-spms-active-projects', records: 4, newest_filed: '2028-08-09' })];
  z.feeds_covering = [dev({ name: 'indot-spms-active-projects', records: 4, zip_report_refreshed_at: hoursAgo(8) }), gov({ name: 'mtg-johnson-county-in-commissioners', active: false, community: 'Johnson County' })]; return z; };
const html46 = H.renderZips({ zips: [live46124()] }, NOW2);
ok(/53 h \(rolling refresh\)/.test(html46), 'a development source shows "53 h (rolling refresh)" in the Expected schedule column');
ok(/szh-st-ok[^>]*>Healthy/.test(html46), 'a development source with records, read on schedule, shows Healthy');
ok(/<td>8 h ago<\/td>/.test(html46) && !/11 days ago/.test(html46), 'the Last read column shows the ZIP report refresh (8 h ago), not the old app_projects write time');
const govOnly = H.renderZips({ zips: [live46124()] }, NOW2);
ok((govOnly.match(/not recorded/g) || []).length >= 3, 'government feeds keep "not recorded" for schedule, read time and failures');
const njz = live46124(); njz.feeds_covering = [dev({ failures_48h: 1, last_error: 'fetch failed: ArcGIS error: Token Required' }), gov({ name: 'mtg-x', records: 45 })];
const njHtml = H.renderZips({ zips: [njz] }, NOW2);
ok(/szh-st-bad[^>]*>Error/.test(njHtml) && /Token Required/.test(njHtml), 'nj-stip-projects shape: still Failed with the Token Required error although the ZIP report is recent');
ok(!/szh-st-ok[^>]*>Healthy[\s\S]*mtg-x/.test(njHtml.replace(/<tr>/g, '\n<tr>')) || !/mtg-x[^\n]*szh-st-ok/.test(njHtml.replace(/<tr>/g, '\n<tr>')), 'a government feed is never Healthy');
ok(FS(gov({ records: 45, newest_item: '2026-12-29T07:00:00Z' }), NOW2).key !== 'HEALTHY' && FS(gov({ records: null, target_table: 'alerts' }), NOW2).key !== 'HEALTHY', 'government feeds are never Healthy, whatever their stored rows');
ok(verdict(live46124(), NOW2).key === 'ACTIVITY_CAPTURED' || verdict(live46124(), NOW2).key === 'NO_NEW_DEVELOPMENT_ACTIVITY', 'with the schedule rule recorded, the ZIP verdict no longer says the schedule is missing');
const noRule = live46124(); noRule.feeds_covering[0].expected_interval_h = null; noRule.feeds_covering[0].stale_after_h = null;
ok(verdict(noRule, NOW2).key === 'UNVERIFIED', 'without the rule the ZIP verdict stays Unverified');
const staleZip = live46124(); staleZip.report.refreshed_at = hoursAgo(80);
ok(verdict(staleZip, NOW2).key === 'FAILED_INGESTION', 'a ZIP report older than 72 h is still Failed ingestion');

// 7 · SQL shape of the union + the generated declared-coverage table
const cov = rd('../docs/source-declared-coverage.sql');
ok(/feeds_covering/.test(sql) && /source_declared_coverage/.test(sql) && /dev_ids as \(select registry_id from src union select registry_id from fail union select registry_id from decl\)/.test(sql), 'the list is the union of stored-record, failed-read and declared-coverage sources');
ok(/from public\.feeds fd join chaincom gc on gc\.id::text = fd\.community_id/.test(sql), 'every government feed on the ZIP community chain is listed individually');
ok(/d\.county = '' or lower\(/.test(sql), 'matching: state-only (statewide) or state + county');
ok(/'sources', coalesce/.test(sql) && /'failures_without_records'/.test(sql) && /'government', jsonb_build_object/.test(sql), 'the pre-existing keys are still returned unchanged');
ok(/enable row level security/.test(cov) && /revoke all on public\.source_declared_coverage from public, anon, authenticated/.test(cov), 'the declared-coverage table is closed to every visitor role');
const schedSql = rd('../docs/source-expected-schedule.sql');
ok(/'development_source', 53, 72/.test(schedSql) && /enable row level security/.test(schedSql) && /revoke all on public\.source_expected_schedule from public, anon, authenticated/.test(schedSql), 'the 53 h / 72 h rule is stored once, in a table closed to every visitor role');
ok(/stale_after_h >= expected_interval_h/.test(schedSql) && !/government/i.test(schedSql.split('\n').filter((l) => !/^--/.test(l)).join('\n')), 'the rule can never be tighter than the interval, and no government feed has a row');
ok(/'zip_report_refreshed_at', \(select refreshed_at from rep\)/.test(sql) && /source_expected_schedule/.test(sql), 'the reader returns the ZIP report time and the stored schedule');
ok(!/source_registry\.refresh_cadence\s*=/.test(schedSql) && !/update\s+public\.source_registry/i.test(schedSql + sql), 'the 6 source_registry rows are not written');
ok(/fingerprint mismatch/.test(cov) && /collate "C"/.test(cov), 'the generated table is fingerprinted after load with the collation pinned');
ok(/\.szh-st-info\{background/.test(lib) && /\.szh-st-bad\{background/.test(lib) && /\.szh-st-off\{background/.test(lib), 'every status badge colour is defined in the stylesheet (Failed and Declared but empty differ)');

// 8 · THE ZIP-PAGE HEALTH DEFINITION (founder-approved 2026-12-06): per-tile status, worst feed wins, workbook labels only
const TS = ctx.HS.zipTileStatus;
const zf = (feeds) => ({ feeds_covering: feeds });
const mt = (o) => gov(Object.assign({ target_table: 'meetings' }, o)), nt = (o) => gov(Object.assign({ target_table: 'alerts' }, o));
ok(TS(zf([dev({})]), 'development', NOW2).key === 'HEALTHY', 'tile: a development source with records and a recent read -> Healthy');
ok(TS(zf([dev({ records: 0 })]), 'development', NOW2).key === 'VERIFIED_ZERO', 'tile: recent read, source returned nothing -> Verified zero');
ok(TS(zf([dev({}), dev({ name: 'b', records: 0 })]), 'development', NOW2).key === 'HEALTHY', 'tile: Healthy beside Verified zero shows Healthy');
ok(TS(zf([dev({}), dev({ name: 'b', failures_48h: 1, last_error: 'x' })]), 'development', NOW2).key === 'ERROR', 'tile: worst feed wins, Error beats Healthy');
ok(TS(zf([dev({ name: 'a', zip_report_refreshed_at: hoursAgo(80) }), dev({ name: 'b', expected_interval_h: null, stale_after_h: null })]), 'development', NOW2).key === 'STALE', 'tile: Stale beats Unknown');
ok(TS(zf([dev({}), dev({ name: 'b', expected_interval_h: null, stale_after_h: null })]), 'development', NOW2).key === 'UNKNOWN', 'tile: Unknown beats Healthy');
ok(TS(zf([mt({}), mt({ name: 'm2', records: 45 })]), 'meetings', NOW2).key === 'UNKNOWN', 'tile: government meetings stay Unknown until per-feed read times exist (ingest#1199), whatever rows are stored');
ok(TS(zf([nt({ records: null })]), 'notices', NOW2).key === 'UNKNOWN', 'tile: government notices stay Unknown');
ok(TS(zf([mt({ active: false }), mt({ name: 'm2', active: false })]), 'meetings', NOW2).key === 'PAUSED', 'tile: every feed paused -> Paused');
ok(TS(zf([mt({ active: false }), dev({})]), 'meetings', NOW2).key === 'PAUSED' && TS(zf([dev({})]), 'meetings', NOW2).key === 'NA', 'tile: paused feeds only -> Paused; no applicable feed -> N/A');
ok(TS(zf([mt({ active: false }), mt({ name: 'm2' })]), 'meetings', NOW2).key === 'UNKNOWN', 'tile: a paused feed does not lower the tile');
ok(TS(zf([dev({})]), 'local_news', NOW2).key === 'UNKNOWN', 'tile: local news is Unknown until per-ZIP read times exist');
ok(TS({}, 'development', NOW2).key === 'UNKNOWN', 'tile: a reader that returns no feeds list -> Unknown, never Healthy');
const tileHtml = H.renderZips({ zips: [live46124()] }, NOW2);
ok(/ZIP page tiles/.test(tileHtml) && /Government meetings/.test(tileHtml) && /Local news/.test(tileHtml), 'the card shows each tile on its own');
ok(!/overall/i.test(tileHtml.replace(/each tile on its own; no overall badge/, '')), 'there is no single roll-up health badge');
// the one place Healthy can be produced is feedStatus; the labels are the workbook's seven and no others
const labelsInLib = [...lib.matchAll(/label: '([^']+)', tone/g)].map((m) => m[1]).filter((l) => !/Failed ingestion|Missing source coverage|Records missing from Map 1|Unverified coverage|No new development activity|Recent activity captured/.test(l));
ok(labelsInLib.sort().join() === ['Error', 'Healthy', 'N/A', 'Paused', 'Stale', 'Unknown', 'Verified zero'].sort().join(), 'status labels are exactly the workbook’s seven');
const docTxt = rd('../docs/zip-page-health-definition.md');
const PV = ctx.HS.zipHealthProvisional;
ok(Object.keys(PV).every((k) => docTxt.indexOf(k) >= 0), 'every provisional value in the code is listed in the definition doc under its own name');

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
