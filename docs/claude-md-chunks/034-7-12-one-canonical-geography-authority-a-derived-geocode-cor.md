<!-- CLAUDE.md lines 2934-3015 | piece 034-7-12-one-canonical-geography-authority-a-derived-geocode-cor | chunk 1 of 1 -->
## 7.12 ONE CANONICAL GEOGRAPHY AUTHORITY: A DERIVED GEOCODE CORROBORATES OR CONTRADICTS BY ITS OWN MEASURED ERROR (2026-09-24)

**Every coordinate claim is classified by what the evidence is, and authority follows that
class. Source names play no part.** The single definition lives in
`public.dc_entity_geography_evidence`:
- `PUBLISHER_SITE`: a publisher's point with no area statement and at least 2 decimal places.
- `DERIVED_ADDRESS`: a HomeSignal geocode of a published street address. It carries its calibrated
  error.
- `PUBLISHER_NON_SITE`: the publisher's own sentence says the point is a town, area or administrative
  location.
- `PUBLISHER_UNUSABLE`: 1 decimal place or fewer on either axis.

Order of authority: publisher site, then derived address, then non-site/unusable, which never
places anything. The publisher's `exact` label only breaks ties **inside** a class.

**Two site claims contradict each other only beyond what their own evidence allows**
(`public.dc_site_claims_conflict`):
- The allowance is the sum of their quantified errors. A derived point's error is the calibrated
  2,000 m.
- Two publisher site points carry no number, so they use the 1 km peer tolerance.
- **Inside the allowance, a derived point corroborates** (`CORROBORATED_BY_DERIVED_ADDRESS`). It
  never vetoes.
- **Beyond it, the entity fails closed** as `SOURCES_DISAGREE`, flagged
  `DERIVED_ADDRESS_BEYOND_UNCERTAINTY` or, between two publishers, `SITE_CLAIMS_CONFLICT`.

The ZIP never votes: no ZCTA, provider ZIP, centroid or nearest ZIP is used in authority.
Membership is decided afterwards, from the canonical point alone.

🔑 **The 2,000 m allowance is the evidence, not a knob.** The Step 3D calibration geocoded 200 Atlas
records' own street addresses and compared each with the same record's own site point:
- p50 120 m · p95 396 m · max 1,801 m;
- 200 of 200 in the same ZCTA.

A gap wider than that is not geocoder noise. It means the address and the point describe different
places, and nothing can say which one is wrong.

**Lancaster is decided by that rule, not by a person.** Measured on the read-only replica
(run `36053496125`):
- It is the **only** entity nationally with more than one usable site claim.
- **Atlas** `coreweave-lancaster-pa`:
  - 40.0379, -76.3055; 4 dp, `exact`, no location note;
  - its own street is "216 Greenfield Road";
  - lies in ZCTA 17602, **5 m** from its edge.
- **Epoch**:
  - the same address geocodes to 40.04869, -76.25609 (range-interpolated, 1 candidate);
  - lies in ZCTA 17601, 481 m from its edge.
- **4,374 m apart**, 2.4× the calibrated maximum.

So Atlas's point and Atlas's own address disagree beyond anything the geocoder has been observed
to do. The entity stays `GEOGRAPHY_UNRESOLVED` (`DERIVED_ADDRESS_BEYOND_UNCERTAINTY`), identity
stays `AUTO_CONFIRMED_MATCH`, and the facility is not drawn.
- ⛔ **Do not "restore" it with an exception.** G14 pins that no facility, place or coordinate
  literal exists on the authority path.
- ⚠️ **Residual, stated:** Atlas's own street addresses are not geocoded by the ingest. The same
  internal inconsistency can therefore exist, undetected, on an Atlas-only facility. It was found
  here only because Epoch brought the address into the geocoder.
  - ✅ **Closed by §7.13 (2026-09-25, PR #1335)**, and measured. 48 entities carrying an Atlas record
    fail closed on this rule once Atlas is admitted: Lancaster (already withheld) plus **47 never
    detected before**, 25 of them published today. The bullet above is the dated receipt of the gap.

**What `exact` means in practice, measured:** of 717 current Atlas points labelled `exact`:
- 592 are site-class;
- **110 carry the publisher's own town/area statement**;
- 15 have 1 decimal place or fewer.

A label is not evidence of a site.

**Pinned:**
- `test/dc_geography_pg` G14–G18: peer conflict, peer agreement, three sources with one dissenter,
  an `exact` area point against a peer site point, and the function's boundaries.
- `test/dc_epoch_geography_pg` E34–E36: corroborated, cross-ZCTA, and Lancaster-shaped.
- Mutations G1–G13, each killed:
  - G1–G3, G12: a source, label or number buys authority;
  - G4: a derived point always wins;
  - G5, G6: any difference is a disagreement / a derived point is held to 1 km;
  - G7: the closest pair wins;
  - G8 both ways: the ZIP votes;
  - G9–G11: a provider ZIP, a centroid or the nearest ZIP breaks the tie;
  - G13: a peer conflict publishes.
- `test/dc-canonical-geography.test.mjs` G14/G15: facility literals and source names, each shown
  catching an injected exception.

<!-- END chunk 1 of 1 of piece 034-7-12-one-canonical-geography-authority-a-derived-geocode-cor | last chunk of this piece -->
