#!/usr/bin/env bash
# project_parcel_acreage against a DISPOSABLE Postgres (never production). Needs PGHOST/PGDATABASE (psql env).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
P() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
reset() { P -c "drop schema public cascade; create schema public; drop role if exists anon; drop role if exists authenticated; drop role if exists service_role; create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role;" >/dev/null 2>&1; }
apply() { reset; P -f "$1" >/dev/null; P -f "$1" >/dev/null; }   # twice: idempotent
suite() { P -tA -F'|' -f "$here/suite.sql"; }
apply "$root/docs/project-parcel-acreage.sql"
out="$(suite)"; echo "$out" | sed 's/^/  /'
n=$(grep -c '|' <<<"$out"); f=$(grep -vc '|t$' <<<"$out" || true)
echo "SHIPPED: $n checks, $f failed"; [ "$n" -ge 12 ] && [ "$f" -eq 0 ] || { echo FAIL; exit 1; }
status=0; tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
for m in "$here"/mutations/*.sed; do
  sed -f "$m" "$root/docs/project-parcel-acreage.sql" > "$tmp"
  if cmp -s "$tmp" "$root/docs/project-parcel-acreage.sql"; then echo "NO-OP $(basename "$m")"; status=1; continue; fi
  apply "$tmp"; o="$(suite 2>&1 || true)"; ff=$(grep -vc '|t$' <<<"$o" || true)
  if [ "$ff" -gt 0 ] || ! grep -q '|' <<<"$o"; then echo "KILLED   $(basename "$m")"; else echo "SURVIVED $(basename "$m")"; status=1; fi
done
exit $status
