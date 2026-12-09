#!/usr/bin/env bash
# docs/dashboard-snapshot-tab2.sql (+ its rollback) on a DISPOSABLE Postgres with stand-ins for production. Exit code is the result.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}"
D="$(mktemp -d)"; PORT="${PGPORT:-55448}"
RUN=""; if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$D"; chmod 755 "$D"; RUN="su postgres -c"; fi
runas() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }
runas "$PGBIN/initdb -D $D/data -A trust -U postgres >/dev/null"
runas "$PGBIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
trap 'runas "$PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null" || true; rm -rf "$D"' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -h $D -p $PORT -U postgres"
fresh() { $P -d postgres -c "drop database if exists $1" -c "create database $1"; $P -d "$1" -f "$HERE/fixture.sql"; $P -d "$1" -f "$HERE/data.sql"; }

# 1 · the assertions, against the committed migration
fresh t; $P -d t -v migration="$ROOT/docs/dashboard-snapshot-tab2.sql" -f "$HERE/suite.sql" 2>&1 | sed -e "s/^.*NOTICE:  //"

# 2 · a replay is refused by the migration's own guard (the readers were changed), and changes nothing
if $P -d t -f "$ROOT/docs/dashboard-snapshot-tab2.sql" >/dev/null 2>&1; then echo "replay was not refused"; exit 1; fi

# 2b · a held lock makes the migration give up within ~5 s and leave NOTHING behind (lock timeout is real, in one transaction)
fresh l
$P -d l -c "begin; lock table public.zip_feed_health_cron in access exclusive mode; select pg_sleep(14); rollback;" >/dev/null 2>&1 &
HOLDER=$!; sleep 2
START=$(date +%s)
if $P -d l -1 -f "$ROOT/docs/dashboard-snapshot-tab2.sql" >"$D/lock.out" 2>&1; then echo "migration ran despite a held lock"; exit 1; fi
ELAPSED=$(( $(date +%s) - START ))
grep -q "lock timeout" "$D/lock.out" || { echo "refusal was not a lock timeout:"; cat "$D/lock.out"; exit 1; }
[ "$ELAPSED" -le 9 ] || { echo "gave up too slowly: ${ELAPSED}s"; exit 1; }
wait $HOLDER || true
test "$($P -d l -Atc "select to_regclass('public.hs_dashboard_snapshot') is null and to_regproc('public._hs_feed_inventory_live_compute') is null and md5((select prosrc from pg_proc where proname='hs_feed_inventory_summary'))='38510997f744864807ff5ec6bce6bbf6'")" = t
echo "lock timeout: gave up in ${ELAPSED}s, nothing left behind"

# 3 · the rollback restores both readers byte for byte (md5s read from production) and removes everything it added
$P -d t -f "$ROOT/docs/dashboard-snapshot-tab2.rollback.sql"
test "$($P -d t -Atc "select md5(prosrc) from pg_proc where proname='hs_feed_inventory_summary'")" = 38510997f744864807ff5ec6bce6bbf6
test "$($P -d t -Atc "select md5(prosrc) from pg_proc where proname='hs_feed_inventory_live'")" = fec3a498001ae0857289cbdaa9b82bbb
test "$($P -d t -Atc "select to_regclass('public.hs_dashboard_snapshot') is null and not exists (select 1 from cron.job where jobname='hs-dashboard-snapshot-refresh')")" = t

# 4 · each prohibited mutation must make the suite FAIL (the suite is only worth its failures)
mutate() { # name  sed-expression
  fresh m; sed -e "$2" "$ROOT/docs/dashboard-snapshot-tab2.sql" > "$D/mut.sql"
  if cmp -s "$D/mut.sql" "$ROOT/docs/dashboard-snapshot-tab2.sql"; then echo "mutation $1 did not apply"; exit 1; fi
  if $P -d m -v migration="$D/mut.sql" -f "$HERE/suite.sql" >/dev/null 2>&1; then echo "mutation $1 SURVIVED"; exit 1; fi
  echo "mutation $1 killed"
}
mutate no-distinct      's/select distinct t from unnest/select t from unnest/'
mutate global-grades    "s/tile <> 'Global Best Practices' or quality_grade = any (array\['BEST', 'MEDIUM'\])/true/"
mutate meetings-count   "s/count(m.category) as item_count/count(*) as item_count/"
mutate drop-guard       "s/if jsonb_array_length(p) = 0 and coalesce(prev, 0) > 0 then/if false then/"
mutate no-fallback      "s/if snap is null then/if false then/"
mutate visitor-grant    "s/revoke all on public.hs_dashboard_snapshot from public, anon, authenticated;/grant select on public.hs_dashboard_snapshot to authenticated;/"
echo "dashboard_snapshot_tab2 suite passed"
