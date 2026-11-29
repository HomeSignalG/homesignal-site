#!/usr/bin/env bash
# Executable suite for docs/paddle-billing-partner-preregister.sql (+ its seed) against a DISPOSABLE Postgres (never production).
# 1. every layer is applied UNMUTATED in production's order (free limit under test = 10, as the other suites), then paddle-billing, individual-agent-signup and the file;
# 2. suite.sql passes every check (matching signup granted; non-matching, unconfirmed, revoked, used, expired and brokerage cases are not; an expired exception is a normal paying account);
# 3. REAL concurrent sessions: ten simultaneous signups of ONE email (ten users) grant exactly once;
# 4. the file applies twice with an identical definition; it refuses without its layers; the rollback runs and the file re-applies;
# 5. the seed: refuses missing/equal emails, registers both, is idempotent, computes the end of 2026-12-31 in Los Angeles;
# 6. each prohibited mutation of the SQL fails >= 1 check. A mutation whose anchor is missing is a harness failure, never a pass.
set -euo pipefail
: "${PGHOST:?}" "${PGDATABASE:?}"
case "$PGDATABASE" in *disposable*) ;; *) echo "ABORT: PGDATABASE must name a disposable database (got '$PGDATABASE')"; exit 1;; esac
if [ -n "${SUPABASE_DB_URL:-}${SUPABASE_ACCESS_TOKEN:-}${SUPABASE_WRITE_KEY:-}${PADDLE_API_KEY:-}" ]; then echo "ABORT: a credential is present"; exit 1; fi
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
. "$root/test/lib/docsql.sh"
P() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
SQL="${PREREG_SQL:-$root/docs/paddle-billing-partner-preregister.sql}"
SEED="$root/docs/paddle-billing-partner-preregister-seed.sql"
DEPS=(brokerage-account-spine report-private-context report-snapshot evaluation-entitlement saved-reports report-share report-share-delivery property-watch payment-event-ledger report-header brokerage-billing saved-reports-archive paddle-billing individual-agent-signup)
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
reset_db() { P -c "drop schema if exists auth cascade; drop schema public cascade; create schema public;" >/dev/null 2>&1; P -f "$root/test/individual_signup_pg/fixture.sql" >/dev/null; }
apply_deps() { local f; for f in "${DEPS[@]}"; do P -f "$(docsql "$f")" >/dev/null 2>"$tmp/dep.err" || { echo "FAIL - docs/$f.sql does not apply"; head -3 "$tmp/dep.err"; exit 1; }; done; }
base() { reset_db; apply_deps; }
suite() { P -tA -F'|' -f "$here/suite.sql"; }
fail=0; ok() { echo "PASS — $1"; }; bad() { echo "FAIL — $1"; fail=1; }

# ---- 1+2. the suite on the real SQL --------------------------------------------------------------------------------------------
base; P -f "$SQL" >/dev/null || { echo "FAIL - the file does not apply"; exit 1; }
out=$(suite); echo "$out"
echo "$out" | grep -q '^FAIL' && { echo "SUITE FAILED"; exit 1; }
n=$(echo "$out" | grep -c '^PASS' || true); [ "$n" -ge 33 ] || { echo "FAIL fewer than 33 checks ran ($n)"; exit 1; }
ok "2 the suite passes ($n checks)"

# ---- 3. simultaneous signups of ONE email grant once ----------------------------------------------------------------------------
race() {  # applies the SQL under test on a fresh base, runs ten simultaneous signups of ONE email; echoes "exceptions accounts used"
  base; P -f "${1:-$SQL}" >/dev/null 2>&1 || { echo "x x x x"; return; }
  P -c "select public.billing_complimentary_pending_add('race.test@example.test', now() + interval '30 days', 'founder')" >/dev/null
  P -c "insert into auth.users (id, email, email_confirmed_at) select ('f0000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'Race.Test@example.test', now() from generate_series(1, 10) g" >/dev/null
  for i in $(seq 1 10); do ( psql -X -q -tA -c "begin; select public.individual_signup(('f0000000-0000-4000-8000-' || lpad('$i', 12, '0'))::uuid, 'Racer $i'); select pg_sleep(0.4); commit;" >"$tmp/r$i.out" 2>&1 || true ) & done; wait
  echo "$(P -tA -c "select count(*) from public.billing_complimentary where reason = 'partner, approved by founder'") $(P -tA -c "select count(*) from public.brokerage_account where name like 'Racer %'") $(P -tA -c "select count(*) from public.billing_complimentary_pending where status = 'used'") $(P -tA -c "select count(*) from public.billing_complimentary_claim_failure")"
}
r=$(race); [ "$r" = "1 10 1 0" ] && ok "3 ten simultaneous signups of one email make ten accounts and exactly ONE exception (one used row, no failure logged)" || bad "3 race: (exceptions accounts used failures) = $r"

# ---- 4. twice, refuses without layers, rollback ----------------------------------------------------------------------------------
fp() { P -tA -c "select md5(coalesce((select string_agg(pg_get_functiondef(p.oid)||coalesce(p.proacl::text,''),',' order by p.oid::regprocedure::text collate \"C\") from pg_proc p where p.pronamespace='public'::regnamespace),'')||coalesce((select string_agg(table_name||column_name||data_type,',' order by table_name collate \"C\",column_name collate \"C\") from information_schema.columns where table_schema='public'),'')||(select count(*) from pg_trigger where not tgisinternal)::text)"; }
base; P -f "$SQL" >/dev/null; A=$(fp); P -f "$SQL" >/dev/null; B=$(fp); [ "$A" = "$B" ] && ok "4a it applies twice with an identical result" || bad "4a second apply changed the schema"
reset_db; if P -f "$SQL" >/dev/null 2>&1; then bad "4b it applied without its layers"; else ok "4b it refuses to apply without its layers"; fi
base; P -f "$SQL" >/dev/null
sed -n '/^-- ROLLBACK-BEGIN$/,/^-- ROLLBACK-END$/p' "$SQL" | sed '1d;$d' | sed 's/^--   //' | P -f - >/dev/null && ok "4c the rollback runs" || bad "4c the rollback does not run"
[ "$(P -tA -c "select to_regclass('public.billing_complimentary_pending') is null and not exists (select 1 from pg_trigger where tgname = 'billing_complimentary_claim_on_signup')")" = t ] && ok "4d it removes exactly the table and the trigger" || bad "4d rollback left objects"
P -f "$SQL" >/dev/null && ok "4e the file re-applies after the rollback" || bad "4e re-apply"

# ---- 5. the seed -----------------------------------------------------------------------------------------------------------------
base; P -f "$SQL" >/dev/null
S() { psql -X -q -v complimentary_expiry="${EXP:-2026-12-31}" -v partner_email_1="$1" -v partner_email_2="$2" -f "$SEED" 2>&1 || true; }
[[ "$(S One@Example.Test one@example.test)" == *"must be different"* ]] && [ "$(P -tA -c 'select count(*) from public.billing_complimentary_pending')" = 0 ] && ok "5a the same email twice is refused, nothing written" || bad "5a"
[[ "$(EXP=soon S a@example.test b@example.test)" == *"must be a date"* ]] && ok "5b a bad date is refused" || bad "5b"
[[ "$(psql -X -q -f "$SEED" 2>&1 || true)" == *"REFUSED"* ]] && ok "5c missing parameters are refused" || bad "5c"
S one@example.test two@example.test >/dev/null
[ "$(P -tA -c "select count(*) from public.billing_complimentary_pending where status = 'pending' and expires_at = '2027-01-01 07:59:59+00' and reason = 'partner, approved by founder' and approved_by = 'founder'")" = 2 ] && ok "5d both are registered pending, expiring at the end of 2026-12-31 in Los Angeles (2027-01-01 07:59:59 UTC)" || bad "5d"
S ONE@example.test Two@example.test >/dev/null; [ "$(P -tA -c 'select count(*) from public.billing_complimentary_pending')" = 2 ] && ok "5e a second run changes nothing" || bad "5e"
base; P -f "$SQL" >/dev/null; P -c "select public.billing_complimentary_pending_add('one@example.test', null, 'founder')" >/dev/null
[[ "$(S one@example.test two@example.test)" == *"only one of the two"* ]] && [ "$(P -tA -c 'select count(*) from public.billing_complimentary_pending')" = 1 ] && ok "5f if only one is pending already, nothing is changed (all or nothing)" || bad "5f"
if grep -Eiq '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.(com|net|org|co|io|us|gov|edu)\b' "$SQL" "$SEED" "$here/suite.sql"; then bad "5g an email address with a real-looking domain is in the SQL, the seed or the suite"; else ok "5g no real-looking email address is in the SQL, the seed or the suite (only example.test)"; fi

# ---- 6. mutations --------------------------------------------------------------------------------------------------------------------
mut() {  # name, anchor (literal text that must occur once), replacement
  local name="$1" from="$2" to="$3" f="$tmp/mut.sql"
  python3 - "$SQL" "$f" "$from" "$to" <<'PY' || { echo "FAIL — mutation '$name': anchor missing or not unique (harness failure)"; fail=1; return; }
import sys
s=open(sys.argv[1]).read(); a=sys.argv[3]
if s.count(a)!=1: sys.exit(1)
open(sys.argv[2],'w').write(s.replace(a,sys.argv[4]))
PY
  base; P -f "$f" >/dev/null 2>&1 || { ok "mutation '$name' is killed (does not even apply)"; return; }
  local o rc=0; o=$(suite 2>&1) || rc=$?
  if [ "$rc" != 0 ] || echo "$o" | grep -q '^FAIL\|ERROR'; then ok "mutation '$name' is killed by the suite"; return; fi
  r=$(race "$f"); if [ "$r" != "1 10 1 0" ]; then ok "mutation '$name' is killed by the race"; else bad "mutation '$name' SURVIVED"; fi
}
mut "grant to an unconfirmed email" "and u.email_confirmed_at is not null;" ";"
mut "grant to a brokerage account owner" "a.id = new.brokerage_id and a.account_type = 'individual'" "a.id = new.brokerage_id"
mut "match case-sensitively" "select lower(btrim(u.email)) into v_email" "select btrim(u.email) into v_email"
mut "ignore the pending status" "p.email_key = v_email and p.status = 'pending' and (p.expires_at" "p.email_key = v_email and (p.expires_at"
mut "ignore the pending row's expiry" " and (p.expires_at is null or p.expires_at > now()) for update;" " for update;"
mut "do not mark the row used" "update public.billing_complimentary_pending set status = 'used', used_at = now(), used_brokerage_id = new.brokerage_id, complimentary_id = v_id where id = v_p.id;" "null;"
mut "grant to an agent seat" "if new.role <> 'owner' or new.status <> 'active' then return new; end if;" ""
mut "a different expiry" "values (new.brokerage_id, v_p.reason, v_p.approved_by, v_p.expires_at)" "values (new.brokerage_id, v_p.reason, v_p.approved_by, null)"
mut "a failing grant blocks the signup" "exception when others then" "exception when no_data_found then"
mut "the failure is logged with nothing real" "values (new.user_id, new.brokerage_id, v_p.id, sqlstate, left(sqlerrm, 300));" "values (null, null, null, 'x', 'x');"
mut "no row lock" "and (p.expires_at is null or p.expires_at > now()) for update;" "and (p.expires_at is null or p.expires_at > now());"
mut "API role may read the table" "revoke all on public.billing_complimentary_pending from public, anon, authenticated, service_role;" "grant select on public.billing_complimentary_pending to service_role;"
mut "service_role may register" "revoke all on function public.billing_complimentary_pending_add(text, timestamptz, text) from public, anon, authenticated, service_role;" "revoke all on function public.billing_complimentary_pending_add(text, timestamptz, text) from public, anon, authenticated;"
mut "the guard lets a used row change" "if old.status <> 'pending' or new.status not in ('used', 'revoked')" "if new.status not in ('used', 'revoked', 'pending')"
mut "no future-expiry check" "if p_expires_at is not null and p_expires_at <= now() then raise exception 'billing_complimentary_pending: the expiry must be in the future' using errcode = '22023'; end if;" ""
mut "a revoked row is not recorded" "set status = 'revoked', revoked_at = now()" "set status = 'pending'"
[ "$fail" = 0 ] && echo "ALL PASSED" || { echo "SOME FAILED"; exit 1; }
