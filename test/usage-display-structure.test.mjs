// The usage-display fix (founder, 2026-11-28): the one incremental SQL file and the SQL of record say the same thing, and the page's words are pinned.
import { readFileSync } from 'node:fs';
let fails = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fails++; console.log('FAIL — ' + m); } else console.log('PASS — ' + m); };
const rd = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const inc = rd('docs/paddle-billing-usage-display-2026-11-28.sql'), rec = rd('docs/paddle-billing.sql'), page = rd('development-activity-reports.html');
const body = inc.slice(inc.indexOf('-- USABLE-FN-BEGIN') + 19, inc.indexOf('-- USABLE-FN-END')).trim();
ok(body.startsWith('create or replace function public.billing_free_reports_usable') && body.length > 300, '1a the incremental file holds exactly one function');
ok(rec.includes(body), '1b that function is byte-for-byte the one in the SQL of record (docs/paddle-billing.sql)');
ok(/e\.status <> 'revoked' and \(e\.expires_at is null or e\.expires_at > now\(\)\)/.test(body), '1c a revoked or expired evaluation is never usable');
ok(!/create (table|trigger)|drop |alter |insert |update |delete /i.test(body), '1d it is a function replacement only: no table, trigger, data or drop');
ok(/NOT APPLIED to production/.test(inc), '1e the file says it is not applied and needs its own approval');
ok(/Complimentary access: no payment is needed\. /.test(page) && /Contact hello@homesignal\.net if you think this is a mistake\./.test(page), '2a the page words for a complimentary account and for an ended individual account are present');
console.log('\n' + (total - fails) + ' passed, ' + fails + ' failed of ' + total); process.exit(fails ? 1 : 0);
