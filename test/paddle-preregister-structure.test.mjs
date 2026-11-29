// THE SHAPE OF docs/paddle-billing-partner-preregister.sql and its seed — offline. The executable proof is test/paddle_preregister_pg (a disposable Postgres, run by
// .github/workflows/paddle-preregister-suite.yml); this file pins what must stay true of the TEXT: no real address in the repository, owner-only access, the
// trigger is the only path that grants, and the workflow refuses credentials.
import { readFileSync } from 'node:fs';
const rd = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sql = rd('docs/paddle-billing-partner-preregister.sql'), seed = rd('docs/paddle-billing-partner-preregister-seed.sql'), wf = rd('.github/workflows/paddle-preregister-suite.yml');
const suite = rd('test/paddle_preregister_pg/suite.sql'), run = rd('test/paddle_preregister_pg/run.sh');
let n = 0, bad = 0;
const ok = (c, m, d) => { n++; if (c) console.log('PASS — ' + m); else { bad++; console.log('FAIL — ' + m + (d !== undefined ? '  [' + JSON.stringify(d) + ']' : '')); } };
const code = (t) => t.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n').replace(/--[^\n]*/g, '');
const c = code(sql), s = code(seed);

ok(/NOT APPLIED to production/.test(sql.split('\n').slice(0, 3).join('\n')), '1a the file says in its first lines that it is not applied and needs the founder\'s go');
const files = { sql, seed, suite, run, wf };
ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.(com|net|org|co|io|us|gov|edu)\b/i.test(Object.values(files).join('\n')), '1b no email address with a real-looking domain is in the SQL, the seed, the suite, the runner or the workflow (only example.test)');
ok(Object.entries({ sql, seed }).every(([, t]) => !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(t.replace(/^--.*$/gm, '').replace(/'\^\[\^@\\s\]\+@\[\^@\\s\]\+\$'/g, ''))), '1c neither the SQL nor the seed contains an email address (the seed takes both as psql variables)');
ok(/-v partner_email_1=<first email>/.test(seed) && /:'partner_email_1'/.test(s) && /:'partner_email_2'/.test(s) && /:'complimentary_expiry'/.test(s), '1d the seed takes both emails and the date as run-time parameters');
ok(/billing_complimentary_pending_add\(e1, v_exp, 'founder'\)/.test(s) && /billing_complimentary_pending_add\(e2, v_exp, 'founder'\)/.test(s) && /America\/Los_Angeles/.test(s) && /interval '1 second'/.test(s), '1e the seed registers two rows with the end of the given day in Los Angeles');
ok(/create trigger billing_complimentary_claim_on_signup after insert on public\.brokerage_member/.test(c) && !/create or replace function public\.individual_signup/.test(c), '2a the claim runs in the account-creation transaction through a trigger on the membership, and the live signup function is not replaced');
ok(/new\.role <> 'owner' or new\.status <> 'active'/.test(c) && /a\.account_type = 'individual'/.test(c) && /u\.email_confirmed_at is not null/.test(c), '2b only an active OWNER of an INDIVIDUAL account with a CONFIRMED email can be granted');
ok(/lower\(btrim\(u\.email\)\)/.test(c) && /p\.email_key = v_email/.test(c) && !/\blike\b|\bilike\b|~\*|similar to/i.test(c.slice(c.indexOf('billing_complimentary_claim_on_signup()'), c.indexOf('create trigger billing_complimentary_claim_on_signup'))), '2c matching is exact on the lower-cased trimmed email: no pattern, prefix or domain match');
ok(/p\.status = 'pending'/.test(c) && /for update/.test(c) && /status = 'used'/.test(c), '2d it reads only a pending row under a row lock and marks it used');
ok(/revoke all on public\.billing_complimentary_pending from public, anon, authenticated, service_role/.test(c) && /enable row level security/.test(c) && /billing_complimentary_pending_add\(text, timestamptz, text\) from public, anon, authenticated, service_role/.test(c), '3a the table and both owner functions are closed to every API role, service_role included');
ok(/refuse|never deleted or truncated/.test(c) && /pending -> used or pending -> revoked/.test(c), '3b rows are never deleted and only pending -> used or pending -> revoked is allowed');
ok(!/billing_gate/.test(c) && !/update public\.billing_complimentary\b/.test(c) && !/delete\s+from/i.test(c), '4a it never touches the billing gate and never edits or deletes an exception');
ok(/exception when others then/.test(c) && /insert into public\.billing_complimentary_claim_failure/.test(c) && !/\braise\b/i.test(c.slice(c.indexOf('create or replace function public.billing_complimentary_claim_on_signup'), c.indexOf('create trigger billing_complimentary_claim_on_signup'))), '2e a failing grant is caught in its own sub-transaction and logged, and the claim function itself raises nothing, so a signup is never blocked');
ok(/revoke all on public\.billing_complimentary_claim_failure from public, anon, authenticated, service_role/.test(c) && /before update or delete on public\.billing_complimentary_claim_failure/.test(c), '3c the failure log is closed to every API role and append-only');
ok(/ROLLBACK-BEGIN/.test(sql) && /ROLLBACK-END/.test(sql), '4b it carries a rollback block');
ok(/if \[ -n "\$\{SUPABASE_DB_URL:-\}\$\{SUPABASE_ACCESS_TOKEN:-\}\$\{SUPABASE_WRITE_KEY:-\}\$\{PADDLE_API_KEY:-\}" \]/.test(wf) && /Refuse to run if any credential is present/.test(wf) && !/secrets\./.test(wf) && /permissions:\s*\n\s*contents: read/.test(wf), '5a the workflow refuses a credential, names no secret and reads only the contents');
ok(/mirror\.gcr\.io\/library\/postgres:17/.test(wf) && /preregister_disposable/.test(wf), '5b the workflow addresses only a disposable container');
ok((run.match(/^mut "/gm) || []).length >= 14 && /harness failure/.test(run) && /race "\$f"/.test(run), '5c the runner carries at least 14 prohibited mutations, treats a missing anchor as a harness failure and runs the concurrency race for every mutation');
ok((suite.match(/pg_temp\._ck\('/g) || []).length >= 33, '5d the suite carries at least 33 checks');
console.log((n - bad) + ' passed, ' + bad + ' failed of ' + n);
if (bad) process.exit(1);
