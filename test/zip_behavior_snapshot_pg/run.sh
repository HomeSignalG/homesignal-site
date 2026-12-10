#!/usr/bin/env bash
# docs/zip-behavior-snapshot-tab2.sql (+ rollback) on a DISPOSABLE Postgres with stand-ins for production. Exit code is the result.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}"
D="$(mktemp -d)"; PORT="${PGPORT:-55449}"; ZIPS="${ZIPS:-3000}"
RUN=""; if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$D"; chmod 755 "$D"; RUN="su postgres -c"; fi
runas() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }
runas "$PGBIN/initdb -D $D/data -A trust -U postgres >/dev/null"
runas "$PGBIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
trap 'runas "$PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null" || true; rm -rf "$D"' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -h $D -p $PORT -U postgres"
S1="$ROOT/test/dashboard_snapshot_tab2_pg"
# the ORIGINAL hs_zip_behavior body is the one embedded in the rollback file; its md5 is pinned below
python3 - "$ROOT/docs/zip-behavior-snapshot-tab2.rollback.sql" "$D/fixture_orig.sql" <<'PY'
import re, sys, hashlib
s = open(sys.argv[1]).read(); body = re.search(r"\$zb\$(.*?)\$zb\$", s, re.S).group(1)
assert hashlib.md5(body.encode()).hexdigest() == "ed5900fcefc41cfc69946032de510b2b", "embedded original body changed"
hdr = "create or replace function public.%s() returns jsonb language plpgsql stable security definer set search_path to 'public' as $zb$"
out = hdr % "_test_orig_zip_behavior" + body + "$zb$;\n" + hdr % "hs_zip_behavior" + body + "$zb$;\n"
out += "revoke all on function public.hs_zip_behavior() from public, anon;\ngrant execute on function public.hs_zip_behavior() to authenticated, service_role;\n"
open(sys.argv[2], "w").write(out)
PY
fresh() { # name [migration-file]
  $P -d postgres -c "drop database if exists $1" -c "create database $1"
  $P -d "$1" -f "$S1/fixture.sql"; $P -d "$1" -f "$S1/data.sql"
  $P -d "$1" -1 -f "$ROOT/docs/dashboard-snapshot-tab2.sql"
  $P -d "$1" -f "$HERE/fixture_extra.sql"; $P -d "$1" -f "$D/fixture_orig.sql"; $P -d "$1" -v zips="$ZIPS" -f "$HERE/data.sql"
}
MIG="$ROOT/docs/zip-behavior-snapshot-tab2.sql"

# 1 · the assertions, against the committed migration (applied the way apply_migration does: one transaction)
fresh t
$P -d t -v migration="$MIG" -f "$HERE/suite.sql" 2>&1 | sed -e "s/^.*NOTICE:  //"
echo "suite assertions passed"

# 2 · a replay is refused by the migration's own guard and changes nothing
if $P -d t -1 -f "$MIG" >/dev/null 2>&1; then echo "replay was not refused"; exit 1; fi

# 3 · a held lock makes the migration give up in about 5 s and leave NOTHING behind
fresh l
$P -d l -c "begin; lock table public.hs_dashboard_snapshot in access exclusive mode; select pg_sleep(14); rollback;" >/dev/null 2>&1 &
HOLDER=$!; sleep 2; START=$(date +%s)
if $P -d l -1 -f "$MIG" >"$D/lock.out" 2>&1; then echo "migration ran despite a held lock"; exit 1; fi
ELAPSED=$(( $(date +%s) - START ))
grep -q "lock timeout" "$D/lock.out" || { echo "refusal was not a lock timeout:"; cat "$D/lock.out"; exit 1; }
[ "$ELAPSED" -le 9 ] || { echo "gave up too slowly: ${ELAPSED}s"; exit 1; }
wait $HOLDER || true
test "$($P -d l -Atc "select to_regproc('public._hs_zip_behavior_compute') is null and not exists (select 1 from cron.job where jobname='hs-zip-behavior-snapshot-refresh') and md5((select prosrc from pg_proc where proname='hs_zip_behavior'))='ed5900fcefc41cfc69946032de510b2b' and not exists (select 1 from information_schema.columns where table_name='hs_dashboard_snapshot' and column_name='last_error')")" = t
echo "lock timeout: gave up in ${ELAPSED}s, nothing left behind"

# 4 · a refresh that is already running makes the second one skip (it never overlaps itself)
lock_check() { # db -> 0 when a second refresh skips while the first holds the lock
  $P -d "$1" -c "begin; select pg_advisory_xact_lock(hashtextextended('hs_zip_behavior_snapshot_refresh', 0)); select pg_sleep(6); rollback;" >/dev/null 2>&1 &
  local H=$!; sleep 2
  local r; r="$($P -d "$1" -Atc "select (public.hs_zip_behavior_snapshot_refresh()->>'skipped') is not null")"
  wait $H || true; [ "$r" = t ]
}
lock_check t || { echo "a second refresh did not skip while one was running"; exit 1; }
echo "overlapping refresh skipped"

# 4b · the md5 guard: a live hs_zip_behavior that is not the one this file was written against is never overwritten
guard_check() { # migration-file -> 0 when the migration REFUSES a drifted live function (and leaves it untouched)
  fresh g >/dev/null 2>&1
  $P -d g -c "create or replace function public.hs_zip_behavior() returns jsonb language sql stable security definer set search_path to 'public' as \$\$ select '{\"drifted\":true}'::jsonb \$\$" >/dev/null
  if $P -d g -1 -f "$1" >/dev/null 2>&1; then return 1; fi
  [ "$($P -d g -Atc "select public.hs_zip_behavior()->>'drifted'")" = true ]
}
guard_check "$MIG" || { echo "the migration overwrote a drifted hs_zip_behavior"; exit 1; }
echo "md5 guard refuses a drifted live function"

# 5 · speed: the original function against the new compute on the same data (the original is quadratic in ZIPs x communities)
cat > "$D/timing.sql" <<'SQL'
set request.jwt.claims = '{"email":"admin@example.test"}';
create function pg_temp.t(f text) returns numeric language plpgsql as $$ declare t0 timestamptz := clock_timestamp(); begin execute 'select ' || f; return extract(epoch from clock_timestamp() - t0); end $$;
select round(pg_temp.t('public._test_orig_zip_behavior()'), 3) || ' ' || round(pg_temp.t('public._hs_zip_behavior_compute()'), 3);
SQL
read -r T_OLD T_NEW < <($P -d t -At -f "$D/timing.sql")
echo "original: ${T_OLD}s, new compute: ${T_NEW}s at ${ZIPS} ZIPs"
python3 -c "import sys; o,n=float('$T_OLD'),float('$T_NEW'); sys.exit(0 if o >= 3*n else 1)" || { echo "the new compute is not at least 3x faster"; exit 1; }

# 6 · the rollback restores the original body and removes everything the migration added, leaving #3290 whole
$P -d t -1 -f "$ROOT/docs/zip-behavior-snapshot-tab2.rollback.sql"
test "$($P -d t -Atc "select md5(prosrc) from pg_proc where proname='hs_zip_behavior'")" = ed5900fcefc41cfc69946032de510b2b
test "$($P -d t -Atc "select to_regproc('public._hs_zip_behavior_compute') is null and to_regproc('public.hs_zip_behavior_snapshot_refresh') is null and not exists (select 1 from cron.job where jobname='hs-zip-behavior-snapshot-refresh') and not exists (select 1 from public.hs_dashboard_snapshot where key='zip_behavior') and not exists (select 1 from information_schema.columns where table_name='hs_dashboard_snapshot' and column_name in ('last_attempt_at','last_error')) and (select schedule from cron.job where jobname='hs-dashboard-snapshot-refresh')='*/10 * * * *' and to_regclass('public.hs_dashboard_snapshot') is not null and md5((select prosrc from pg_proc where proname='hs_dashboard_snapshot_refresh'))='f52b1ccf357138fc9d57ae0cf6c0853d'")" = t
if $P -d t -1 -f "$ROOT/docs/zip-behavior-snapshot-tab2.rollback.sql" >/dev/null 2>&1; then echo "a second rollback was not refused"; exit 1; fi
echo "rollback restores the original and removes everything it added"

# 7 · every prohibited mutation must make the suite FAIL
mutate() { # name  sed-expression
  fresh m; sed -e "$2" "$MIG" > "$D/mut.sql"
  if cmp -s "$D/mut.sql" "$MIG"; then echo "mutation $1 did not apply"; exit 1; fi
  if $P -d m -v migration="$D/mut.sql" -f "$HERE/suite.sql" >/dev/null 2>&1 && lock_check m && guard_check "$D/mut.sql"; then echo "mutation $1 SURVIVED"; exit 1; fi
  echo "mutation $1 killed"
}
mutate quadratic-join    "s/join (select c.name, c.county, c.level, u.zip/join (select c.name, c.county, c.level, c.zip_codes[1] as zip/; s/from public.communities c cross join lateral unnest(c.zip_codes) u(zip)) cz on cz.zip = z.zip/from public.communities c) cz on z.zip = any(cz.zip_codes_x)/"
mutate any-join          "s/cross join lateral unnest(c.zip_codes) u(zip)) cz on cz.zip = z.zip/where true) cz on z.zip = any(array[cz.zip])/; s/c.level, u.zip/c.level, c.zip_codes[1] as zip/"
mutate no-tiebreak       "s/, cz.name, cz.county))\[1\]/))[1]/g"
mutate no-advisory-lock  "s/if not pg_try_advisory_xact_lock(hashtextextended('hs_zip_behavior_snapshot_refresh', 0)) then/if false then/"
mutate empty-replaces    "s/if coalesce((p->>'distinct_zips')::int, 0) = 0 and coalesce(prev_zips, 0) > 0 then/if false then/"
mutate no-error-record   "s/last_error = left(sqlerrm, 300);\$/last_error = null;/"
mutate no-cancel-catch   "s/exception when query_canceled or others then/exception when others then/"
mutate no-stale-flag     "s/(now() - v_at > interval '45 minutes')/false/"
mutate error-hidden      "s/'snapshot_error', v_err,\$/'snapshot_error', null,/"
mutate visitor-can-run   "s/revoke all on function public.hs_zip_behavior_snapshot_refresh() from public, anon, authenticated;/grant execute on function public.hs_zip_behavior_snapshot_refresh() to authenticated;/"
mutate same-minute-job   "s/'4,14,24,34,44,54 \* \* \* \*'/'*\/10 * * * *'/g"
mutate no-md5-guard      "s/if md <> 'ed5900fcefc41cfc69946032de510b2b' then/if false then/"
echo "zip_behavior_snapshot suite passed"
