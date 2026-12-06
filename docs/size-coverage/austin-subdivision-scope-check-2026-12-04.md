# Austin subdivision `gross_site_area_acres`: 30-row spot-check against `legal_description` (2026-12-04): INCONCLUSIVE, acres stay out

Condition set by the founder: approve project scope for `gross_site_area_acres` only if a spot-check of 30 stored rows against the legal-description
acreage passes. The condition was: stop if any area exceeds the parent tract or implies more than 40 acres per lot. **Result: the condition was not met (3 of 30 rows tripped it), and the comparison is INCONCLUSIVE. This is not a finding that the publisher's data is wrong.**

Method (read-only, `homesignal-ingest scripts/size_stored_check.mjs austin-subdivision-scope`, run on a runner 2026-12-04): all 4,733 distinct stored case numbers
(4,901 stored rows) were read back from the publisher; 3,155 state a usable acreage; 30 of those were drawn by a seeded hash. Legal-description acreage = a number next to
ACRES / ACR / AC, not one after LESS / EXCEPT / OUT OF / PART OF. Raw output: `homesignal-ingest` run log, first stored in `docs/size-coverage/austin-subdivision-scope-check-rows-2026-12-04.jsonl`.

| Case | Area | Lots | What tripped the condition |
|---|---:|---:|---|
| 2018-173265 C | 42.14 ac | 1 | 42.1 acres per lot (limit 40). The legal description gives the same tract, "ACR 42.1280". |
| 2013-037222 C8 | 4.866 ac | 2 | exceeds the legal-description acreage "ACR 2.7587" |
| 2017-026487 C8 | 2 ac | 16 | exceeds the legal-description acreage ".601AC OF LOT 12" |

The other 27 sampled rows pass (24 state no acreage in the legal description, so the parent-tract half could not be tested on them: it was tested on 3 of the 30).

**Whole stored population, same rules (not a sample):** 3,155 stored cases with a usable area. 60 (1.9%) imply more than 40 acres per lot; the scorer already drops those acres
(`acres_per_lot_implausible`). 495 have an acreage in the legal description, and 223 of those (45%) state a larger gross site area than that acreage.

**How to read it.** The legal-description comparison is inconclusive. Legal text can name only part of a site ("5.000 AC OF LOT 3", one survey abstract of several), so a
larger gross area beside it neither shows the area is wrong nor confirms it. It could not establish project scope, which is what the condition asked for, so `acres` stays out. This PR keeps `lots` and `units` for austin-subdivision-cases.

**Founder decision, 2026-12-04:** `gross_site_area_acres` stays OUT. Revisit it only with corroboration: a stated lot count that makes acres per lot plausible, or the plat itself.
The one case over 40 acres per lot (42.1 acres, 1 lot) is a single-lot 42-acre tract and is dropped by the scorer's own rule, whatever its truth.
