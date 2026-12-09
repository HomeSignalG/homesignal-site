#!/usr/bin/env bash
# Applies docs/development-relevance-verdict.sql twice (it must re-apply cleanly) to a DISPOSABLE Postgres, then runs suite.sql.
# No Supabase credential is used or reachable. Exit code is the result.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}"
D="$(mktemp -d)"; PORT="${PGPORT:-55441}"
RUN=""; if [ "$(id -u)" = 0 ]; then id postgres >/dev/null 2>&1 || useradd -m postgres; chown postgres "$D"; RUN="su postgres -c"; fi
runas() { if [ -n "$RUN" ]; then $RUN "$*"; else bash -c "$*"; fi; }
runas "$PGBIN/initdb -D $D/data -A trust -U postgres >/dev/null"
runas "$PGBIN/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
trap 'runas "$PGBIN/pg_ctl -D $D/data -m immediate stop >/dev/null" || true; rm -rf "$D"' EXIT
P="$PGBIN/psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "create database t" >/dev/null
P="$P -d t"
# stand-ins for Supabase roles; service_role carries BYPASSRLS there, as here
$P -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
       grant usage on schema public to anon, authenticated, service_role;" >/dev/null
for i in 1 2; do $P -f "$ROOT/docs/development-relevance-verdict.sql" >/dev/null; done
$P -f "$HERE/suite.sql"
