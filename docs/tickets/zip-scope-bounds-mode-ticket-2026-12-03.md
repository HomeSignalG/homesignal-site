# Ticket: decide and canary ZIP_SCOPE_BOUNDS_MODE (polygon-bounds scope for permit connectors)

Status: DRAFT ticket description, written 2026-12-03. `ZIP_SCOPE_BOUNDS_MODE` is left OFF; nothing in PR #3184 changes it.

## Problem
Permit connectors that declare `spatial_zip_radius_mi` fetch records inside a fixed circle around the ZIP's pinned centre
(the pinned point comes from `development_reports.home_lat/home_lng`). A ZIP whose polygon extends farther than that circle
loses its far records. Measured in the Colorado chip-coverage audit (2026-12-03): rural and large suburban ZIPs such as
80127, 80465, 80401 and the eastern Arapahoe and Weld ZIPs have in-polygon permit points beyond 3 miles that no read finds,
while neighbouring ZIPs' records inside the circle are found. The polygon-bounds scope exists in the engine
(`sources/zip-bounds.ts`, `public.zip_scope_bounds`, `public.zip_scope_members`) and ships OFF.

## What is already done (docs/zip-scope-bounds-runbook.md)
- `public.zip_scope_bounds` applied; `get-address-report` deployed with the switch OFF.
- `public.zip_scope_members` is written and tested but NOT applied; no ZIP has been canaried.

## Scope of this ticket
1. Apply `docs/zip-scope-members.sql` (own approval, read it back, rollback ready).
2. Canary 5 ZIPs (include 80127 and 80465 for Colorado, one dense metro ZIP as a control) with the mode on for those ZIPs only.
3. Compare per-source counts against the legacy scope: records recovered, records excluded as non-members, run time against
   the edge function budget, and the `scope_membership.legacy_fallback` field.
4. Decide national enablement with the evidence above, or leave it off with the reason recorded.

## Acceptance
- No record from another ZIP's polygon is stored on this ZIP (membership by the canonical predicate only).
- Run time stays inside the edge budget on the densest canary ZIP.
- Rollback proven (mode off restores legacy output byte for byte on the canary ZIPs).

## Risks
- Shared engine behaviour; resident-visible (more pins on large ZIPs). Needs a founder decision, not a Colorado-only patch.
- Fetch size grows for large ZIPs; row-size ceilings (3.5 MB) apply.

## Out of scope
Any change to the registry entries or the Colorado sources.
