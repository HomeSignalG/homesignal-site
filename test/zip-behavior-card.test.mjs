// Behavior by ZIP card: the stored answer's as-of time, its stale and failed states, and a read that fails are all VISIBLE (acquisition.html).
// Runs the page's own functions (sliced out of the file) with stub helpers; no browser.
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../acquisition.html', import.meta.url), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL  ' + m); } else console.log('PASS  ' + m); };
const slice = (name) => {
  const a = src.indexOf(name); if (a < 0) throw new Error('missing ' + name);
  let i = src.indexOf('{', a), d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; }
  return src.slice(a, i + 1);
};
const code = ['function esc(s)', 'function zipBehaviorStamp(z)', 'function zipBehaviorCard(z)', 'function zipBehaviorFailureCard(msg)'].map(slice).join('\n');
const sandbox = { liveTile: (l, v, n) => `<tile>${l}:${v}:${n}</tile>` };
vm.createContext(sandbox); vm.runInContext(code + '\nthis.esc=esc;this.stamp=zipBehaviorStamp;this.card=zipBehaviorCard;this.fail=zipBehaviorFailureCard;', sandbox);
const base = { total_events: 100, zip_tagged_events: 90, distinct_zips: 2, covered_zips: 1, by_zip: [{ zip: '10001', community: 'A', county: 'B', covered: true, events: 5, sessions: 2, signup_intents: 1, last_seen: '2026-12-09T10:00:00+00:00' }] };

const fresh = sandbox.card({ ...base, snapshot_source: 'stored', snapshot_as_of: '2026-12-09T15:00:00.643436+00:00', snapshot_age_seconds: 120, snapshot_stale: false, snapshot_error: null });
ok(fresh.includes('As of 2026-12-09 15:00 UTC') && fresh.includes('id="zip-behavior-asof"'), '1: a stored result shows its as-of time');
ok(/>stored</.test(fresh) && !/>live</.test(fresh), '2: the card says stored, not live');
ok(!fresh.includes('Out of date') && !fresh.includes('refresh failed'), '3: a fresh result shows no warning');

const stale = sandbox.card({ ...base, snapshot_source: 'stored', snapshot_as_of: '2026-12-09T13:00:00+00:00', snapshot_age_seconds: 7200, snapshot_stale: true, snapshot_error: null });
ok(stale.includes('id="zip-behavior-stale"') && stale.includes('Out of date') && stale.includes('120 minutes'), '4: a stale result says out of date and how old');

const failed = sandbox.card({ ...base, snapshot_source: 'stored', snapshot_as_of: '2026-12-09T14:00:00+00:00', snapshot_stale: false, snapshot_error: 'canceling statement due to statement timeout <img src=x onerror=alert(1)>', snapshot_error_at: '2026-12-09T15:08:00+00:00' });
ok(failed.includes('id="zip-behavior-error"') && failed.includes('The latest refresh failed') && failed.includes('2026-12-09 15:08 UTC'), '5: a failed refresh is shown with its time');
ok(failed.includes('Showing the last good result') && failed.includes('As of 2026-12-09 14:00 UTC'), '6: it says the last good result is shown, and still shows its as-of');
ok(!failed.includes('<img') && failed.includes('&lt;img'), '7: the error text is escaped');

const live = sandbox.card({ ...base, snapshot_source: 'live', snapshot_as_of: null, snapshot_error: 'boom' });
ok(live.includes('Computed just now') && live.includes('The latest refresh failed') && !live.includes('Showing the last good result') && />live</.test(live), '8: with no stored result it says computed just now, shows the failure, and does not claim a last good result');

const old = sandbox.card(base);
ok(!old.includes('zip-behavior-asof') && !old.includes('zip-behavior-error') && />live</.test(old) && old.includes('10001'), '9: an answer from the old function (no snapshot keys) still renders, with no stamp');

const f = sandbox.fail('canceling statement due to statement timeout <b>');
ok(f.includes('Could not be read just now') && f.includes('id="zip-behavior-error"') && f.includes('&lt;b&gt;') && f.includes('Reload'), '10: a failed read draws a visible failure card, escaped');

// the wiring: both failure paths draw the card; the call stays in the ordered Tab 2 sequence
const wire = slice('async function wireZipBehavior()');
ok(/r\.error\s*\|\|\s*!r\.data\)\s*\{\s*putZipBehavior\(host,\s*zipBehaviorFailureCard/.test(wire) && /catch\(e\)\s*\{\s*putZipBehavior\(host,\s*zipBehaviorFailureCard/.test(wire), '11: an RPC error and a thrown error both draw the failure card');
ok(/rpc\('hs_zip_behavior'\)/.test(wire) && /name:'hs_zip_behavior', start:function\(\)\{ return wireZipBehavior\(\); \}/.test(src), '12: the read is still the one hs_zip_behavior call, inside the ordered sequence');
ok(!/catch\(e\)\s*\{\s*\}/.test(wire), '13: no failure is swallowed silently');
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('all passed');
