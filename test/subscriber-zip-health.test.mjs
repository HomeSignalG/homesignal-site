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
ok(!/healthy/i.test(html), 'the word "healthy" is never printed');

// 5 · wiring and SQL shape
const page = rd('../acquisition.html'), sql = rd('../docs/subscriber-zip-health.sql'), lib = rd('../lib/acq-subscriber-zip-health.js');
ok(/lib\/acq-subscriber-zip-health\.js\?v=[0-9a-f]{8}/.test(page), 'the page loads the module with a content key');
ok(/wireFeedInventory\(\);\s*\n\s*\/\/ Tab 2[^\n]*\n\s*if\(window\.HS && window\.HS\.acqSubscriberZipHealth\)[^\n]*mount\(window\.hsClient, \$\('tab-feed'\)\)/.test(page), 'it mounts on Tab 2 after the feed inventory, so it sits first');
ok(/hs_subscriber_zip_health/.test(lib) && !/\.from\(/.test(lib), 'the page reads one gated RPC and no table');
ok(/dashboard_admins/.test(sql) && /grant execute on function public\.hs_subscriber_zip_health\(\) to authenticated/.test(sql) && /revoke all on function public\.hs_subscriber_zip_health\(\) from public, anon/.test(sql), 'the reader is admin-gated and closed to anon');
ok(/revoke all on function public\._hs_subscriber_zip_health_core\(\) from public, anon, authenticated/.test(sql), 'the core function is not callable by any visitor role');
ok(!/\b(insert|update|delete)\b\s+(into\s+)?public\./i.test(sql.replace(/--[^\n]*/g, '')), 'the SQL writes nothing');
ok(/bsky_maps_priority_classification/.test(sql) && !/isEligible/.test(sql.replace(/--[^\n]*/g, '')), 'subscribers come from the ingest view; no eligibility rule is re-implemented');

// 6 · FEEDS COVERING THIS ZIP (2026-12-01). Rows are the reader's real output for 07001 / 46124 (trimmed), checked then flipped.
const FS = ctx.HS.feedStatus, sortFeeds = ctx.HS.sortFeeds;
const NOW2 = Date.parse('2026-12-01T16:00:00Z');
const dev = (o) => Object.assign({ kind: 'development_source', name: 'nj-stip-projects', coverage_level: 'state', declared: true, records: 2, newest_filed: '2015-01-21',
  last_read: '2026-11-29T20:31:28Z', cadence: null, failures_48h: 0, last_error: null }, o);
const gov = (o) => Object.assign({ kind: 'government_feed', name: 'mtg-middlesex-county-nj-elections-voting', coverage_level: 'county', community: 'Middlesex County',
  active: true, target_table: 'meetings', records: 0, newest_item: null, last_stored: null, host: 'middlesexcountynj.iqm2.com' }, o);
ok(FS(dev({ failures_48h: 1, last_error: 'fetch failed: ArcGIS error: Token Required' }), NOW2).key === 'FAILED', 'a failed read in 48 h -> Failed, error carried');
ok(FS(dev({ failures_48h: 1, last_error: 'fetch failed: ArcGIS error: Token Required' }), NOW2).detail.indexOf('Token Required') >= 0, 'the Failed detail shows the error text');
ok(FS(dev({ records: 0, last_read: null }), NOW2).key === 'DECLARED_EMPTY', 'declared, 0 records, no failure -> Declared but empty (not Failed)');
ok(FS(dev({ records: 0, failures_48h: 2 }), NOW2).key === 'FAILED', 'declared, 0 records WITH a failure -> Failed, not Declared but empty');
ok(FS(dev({ last_read: null }), NOW2).key === 'NEVER_READ', 'records but no read time -> Never read');
ok(FS(dev({}), NOW2).key === 'UNVERIFIED', 'read, no schedule in the registry -> Unverified, never Healthy');
ok(FS(dev({ cadence: 'daily', last_read: '2026-12-01T10:00:00Z' }), NOW2).key === 'HEALTHY', 'read inside its schedule, no failure -> Healthy');
ok(FS(dev({ cadence: 'daily', last_read: '2026-11-20T10:00:00Z' }), NOW2).key === 'STALE', 'read older than twice its schedule -> Stale');
ok(FS(dev({ cadence: 'whenever' }), NOW2).key === 'UNVERIFIED', 'a schedule that is not understood is Unverified, never guessed');
ok(FS(gov({ active: false }), NOW2).key === 'INACTIVE', 'an inactive government feed is Inactive (not a failure)');
ok(FS(gov({}), NOW2).key === 'DECLARED_EMPTY', 'an active government meetings feed with 0 rows -> Declared but empty');
ok(FS(gov({ records: null, target_table: 'alerts' }), NOW2).key === 'UNVERIFIED', 'an alerts feed has no per-feed record count or read time -> Unverified');
ok(FS(gov({ records: 45, newest_item: '2026-12-29T07:00:00Z' }), NOW2).key === 'UNVERIFIED', 'a government feed with stored rows but no recorded read time -> Unverified');
const mixed = [dev({ cadence: 'daily', last_read: '2026-12-01T10:00:00Z', name: 'ok-src' }), gov({ active: false, name: 'off-feed' }), dev({ records: 0, name: 'empty-src' }), dev({ failures_48h: 1, name: 'bad-src', last_error: 'x' })];
ok(sortFeeds(mixed, NOW2).map((e) => e.f.name).join() === 'bad-src,empty-src,off-feed,ok-src', 'rows sort worst status first (Failed, Declared but empty, Inactive, Healthy)');
const withFeeds = () => { const z = z85083(); z.feeds_covering = [dev({ name: 'nj-stip-projects', failures_48h: 1, last_error: 'Token Required' }), dev({ name: 'declared-only', records: 0, last_read: null, coverage_level: 'county' }), gov({}), gov({ name: 'gov-x', target_table: 'alerts', records: null })]; return z; };
const fh = H.renderZips({ zips: [withFeeds()] }, NOW2);
ok(/Feeds covering this ZIP/.test(fh) && /declared-only/.test(fh) && /mtg-middlesex-county-nj-elections-voting/.test(fh) && /gov-x/.test(fh), 'the card lists development sources and every government feed, including the empty ones');
ok(/szh-st-info[^>]*>Declared but empty/.test(fh) && /szh-st-bad[^>]*>Failed/.test(fh), 'Declared but empty and Failed have different badge colours');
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

// 7 · SQL shape of the union + the generated declared-coverage table
const cov = rd('../docs/source-declared-coverage.sql');
ok(/feeds_covering/.test(sql) && /source_declared_coverage/.test(sql) && /dev_ids as \(select registry_id from src union select registry_id from fail union select registry_id from decl\)/.test(sql), 'the list is the union of stored-record, failed-read and declared-coverage sources');
ok(/from public\.feeds fd join chaincom gc on gc\.id::text = fd\.community_id/.test(sql), 'every government feed on the ZIP community chain is listed individually');
ok(/d\.county = '' or lower\(/.test(sql), 'matching: state-only (statewide) or state + county');
ok(/'sources', coalesce/.test(sql) && /'failures_without_records'/.test(sql) && /'government', jsonb_build_object/.test(sql), 'the pre-existing keys are still returned unchanged');
ok(/enable row level security/.test(cov) && /revoke all on public\.source_declared_coverage from public, anon, authenticated/.test(cov), 'the declared-coverage table is closed to every visitor role');
ok(/fingerprint mismatch/.test(cov) && /collate "C"/.test(cov), 'the generated table is fingerprinted after load with the collation pinned');
ok(/\.szh-st-info\{background/.test(lib) && /\.szh-st-bad\{background/.test(lib) && /\.szh-st-off\{background/.test(lib), 'every status badge colour is defined in the stylesheet (Failed and Declared but empty differ)');

console.log(`\n${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
