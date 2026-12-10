#!/usr/bin/env bash
# Executable suite for the polygon-only membership (sources/polygon-filter.ts) on a DISPOSABLE PostGIS (never production).
# Applies the SHIPPED docs/zip-membership-canonical.sql and docs/zip-scope-members.sql on test/zip_scope_members_pg/fixture.sql.
set -euo pipefail
: "${PGHOST:?}" "${PGDATABASE:?}"
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
P() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
P -f "$root/test/zip_membership_pg/fixture_schema.sql" >/dev/null 2>&1
P -f "$root/docs/zip-membership-canonical.sql" >/dev/null
P -f "$root/test/zip_scope_members_pg/fixture.sql" >/dev/null
P -f "$root/docs/zip-scope-members.sql" >/dev/null
out="$(psql -X -q -tA -f "$here/suite.sql" 2>&1 | grep '|' || true)"
echo "$out" | sed 's/^/  /'
n_all=$(grep -c '|' <<<"$out" || true); n_fail=$(grep -c '|f|' <<<"$out" || true)
echo "SHIPPED: $n_all checks, $n_fail failed"
[ "$n_all" -ge 11 ] && [ "$n_fail" -eq 0 ] || { echo "FAIL — polygon-only membership checks do not pass"; exit 1; }
