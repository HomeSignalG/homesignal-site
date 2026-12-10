#!/usr/bin/env bash
# Scale proof: the ORIGINAL hs_zip_behavior against the new compute, the stored read and the refresh, at production size (1x = 13,000 ZIPs,
# about 195,000 events, like production on 2026-12-09) and 3x. Equality of the whole output is checked at every size. Not part of CI (the
# original is quadratic: ~30 s at 1x, minutes at 3x). Usage: bash scale.sh [zips ...]   (default 13000 39000)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}"
D="$(mktemp -d)"; PORT="${PGPORT:-55450}"
RUN=""; if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$D"; chmod 755 "$D"; RUN="su postgres -c"; fi
runas() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }
runas "$PGBIN/initdb -D $D/data -A trust -U postgres >/dev/null"
runas "$PGBIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
trap 'runas "$PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null" || true; rm -rf "$D"' EXIT
P="psql -X -q -v ON_ERROR_STOP=1 -h $D -p $PORT -U postgres"; S1="$ROOT/test/dashboard_snapshot_tab2_pg"
python3 - "$ROOT/docs/zip-behavior-snapshot-tab2.rollback.sql" "$D/fixture_orig.sql" <<'PY'
import re, sys
body = re.search(r"\$zb\$(.*?)\$zb\$", open(sys.argv[1]).read(), re.S).group(1)
hdr = "create or replace function public.%s() returns jsonb language plpgsql stable security definer set search_path to 'public' as $zb$"
open(sys.argv[2], "w").write(hdr % "_test_orig_zip_behavior" + body + "$zb$;\n" + hdr % "hs_zip_behavior" + body + "$zb$;\ngrant execute on function public.hs_zip_behavior() to authenticated, service_role;\n")
PY
for Z in ${@:-13000 39000}; do
  $P -d postgres -c "drop database if exists s" -c "create database s"
  $P -d s -f "$S1/fixture.sql"; $P -d s -f "$S1/data.sql"; $P -d s -1 -f "$ROOT/docs/dashboard-snapshot-tab2.sql"
  $P -d s -f "$HERE/fixture_extra.sql"; $P -d s -f "$D/fixture_orig.sql"; $P -d s -v zips="$Z" -f "$HERE/data.sql"
  $P -d s -1 -f "$ROOT/docs/zip-behavior-snapshot-tab2.sql" 2>/dev/null
  cat > "$D/m.sql" <<'SQL'
set request.jwt.claims = '{"email":"admin@example.test"}';
create function pg_temp.t(f text) returns numeric language plpgsql as $$ declare t0 timestamptz := clock_timestamp(); begin execute 'select ' || f; return extract(epoch from clock_timestamp() - t0); end $$;
create temp table o as select public._test_orig_zip_behavior() j;
create temp table n as select public._hs_zip_behavior_compute() j;
select 'rows=' || jsonb_array_length((select j->'by_zip' from o)) || ' events=' || (select j->>'total_events' from o) || ' communities=' || (select count(*) from public.communities)
 || ' equal_whole=' || (((select j from o) - 'generated_at') = ((select j from n) - 'generated_at'))
 || ' old_minus_new=' || (select count(*) from (select e from o, jsonb_array_elements(j->'by_zip') e except select e from n, jsonb_array_elements(j->'by_zip') e) x)
 || ' new_minus_old=' || (select count(*) from (select e from n, jsonb_array_elements(j->'by_zip') e except select e from o, jsonb_array_elements(j->'by_zip') e) x);
select 'original ' || round(pg_temp.t('public._test_orig_zip_behavior()'), 2) || ' s | new compute ' || round(pg_temp.t('public._hs_zip_behavior_compute()'), 2) || ' s';
select 'refresh ' || round(pg_temp.t('public.hs_zip_behavior_snapshot_refresh()'), 2) || ' s';
select 'stored read ' || round(pg_temp.t('public.hs_zip_behavior()'), 3) || ' s | payload ' || pg_size_pretty(length((select payload::text from public.hs_dashboard_snapshot where key = 'zip_behavior'))::bigint);
SQL
  echo "######## ${Z} ZIPs"; $P -d s -At -f "$D/m.sql"
done
