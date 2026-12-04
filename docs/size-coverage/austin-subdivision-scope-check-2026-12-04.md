# Austin subdivision `gross_site_area_acres`: 30-row spot-check against `legal_description` (2026-12-04)

Condition set by the founder: approve project scope for `gross_site_area_acres` only if a spot-check of 30 stored rows against the legal-description
acreage passes. FAIL if any area exceeds the parent tract or implies more than 40 acres per lot. **Result: FAILED, 3 of 30.**

Method (read-only, `homesignal-ingest scripts/size_stored_check.mjs austin-subdivision-scope`, run on a runner 2026-12-04): all 4,733 distinct stored case numbers
(4,901 stored rows) were read back from the publisher; 3,155 state a usable acreage; 30 of those were drawn by a seeded hash. Legal-description acreage = a number next to
ACRES / ACR / AC, not one after LESS / EXCEPT / OUT OF / PART OF. Raw output: `homesignal-ingest` run log, first stored in `docs/size-coverage/austin-subdivision-scope-check-rows-2026-12-04.jsonl`.

| Case | Area | Lots | Failure |
|---|---:|---:|---|
| 2018-173265 C | 42.14 ac | 1 | 42.1 acres per lot (limit 40). The legal description gives the same tract, "ACR 42.1280". |
| 2013-037222 C8 | 4.866 ac | 2 | exceeds the legal-description acreage "ACR 2.7587" |
| 2017-026487 C8 | 2 ac | 16 | exceeds the legal-description acreage ".601AC OF LOT 12" |

The other 27 sampled rows pass (24 state no acreage in the legal description, so the parent-tract half could not be tested on them: it was tested on 3 of the 30).

**Whole stored population, same rules (not a sample):** 3,155 stored cases with a usable area. 60 (1.9%) imply more than 40 acres per lot; the scorer already drops those acres
(`acres_per_lot_implausible`). 495 have an acreage in the legal description, and 223 of those (45%) state a larger gross site area than that acreage.

**How to read the 45%.** A legal description often names only a part of the site ("5.000 AC OF LOT 3", one survey abstract of several), so a larger gross area is not proof the area is wrong. But it
also cannot confirm project scope, which is what the condition asked. Under the stated rule the check fails, so `acres` is NOT mapped: this PR keeps `lots` and `units` for
austin-subdivision-cases and drops `gross_site_area_acres`. Re-adding it needs a decision from you; the lots-and-units mapping is unaffected.
