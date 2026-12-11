<!-- CLAUDE.md lines 3792-3809 | piece 046-7-12b-map-1-may-draw-permits-located-by-geocoding-their-own | chunk 1 of 1 -->
## 7.12b MAP 1 MAY DRAW PERMITS LOCATED BY GEOCODING THEIR OWN ADDRESS ⚖️ FOUNDER RULING (2026-10-20) — APPLIED

Seven registry sources whose records are placed only by geocoding their own street address
(Boulder, Virginia Beach, Worcester, Hartford, Naperville, Anaheim land-use, Prince George's)
were frozen as `NOAUTH` in `geo.n5_accepted_source`, so every N5 generation withheld them from
Map 1. Found in the Colorado pre-launch audit: Boulder's permits were on its ZIP pages and drew no
dots. The founder ruled Map 1 may draw them.

- **SQL of record:** `docs/n5-geocoded-sources-served-2026-10-20.sql` (applied as migration
  `20261020142431 n5_geocoded_sources_served_20261020`; stored statements md5 `cfcaf606…`, equal to
  the file). The set is computed in the database and fingerprinted (n=7, `158f6256…`); the update
  refuses while a generation is BUILDING. After apply only `(null)` is still `NOAUTH`.
- **The geocode fence still holds:** the stored point is the geocode that already passed
  `sources/geo-fence.ts`; a failed fence nulls the point, and N5 then rejects the key.
- **Takes effect with the next generation**, not the serving one. Rollback is in the file's footer.
- 📌 **Known label, not changed:** the radius RPC names these points `proven_stored_point`, a term
  N2 defined for a publisher's own coordinate.

<!-- END chunk 1 of 1 of piece 046-7-12b-map-1-may-draw-permits-located-by-geocoding-their-own | last chunk of this piece -->
