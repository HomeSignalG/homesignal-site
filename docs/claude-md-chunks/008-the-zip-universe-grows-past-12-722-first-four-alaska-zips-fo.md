<!-- CLAUDE.md lines 307-343 | piece 008-the-zip-universe-grows-past-12-722-first-four-alaska-zips-fo | chunk 1 of 1 -->
## THE ZIP UNIVERSE GROWS PAST 12,722 — FIRST FOUR ALASKA ZIPS (founder, 2026-10-26)

The founder ruled that ZIP pages increase from 12,722. The registry still decides which pages exist, and production
still never creates one by itself. **12,744** with 99519 on 2026-10-27 (12,743 after the second batch, 12,726 after the first). Earlier "12,722" figures in this file are dated
receipts.
- **Added:** 99827 Haines (new root Haines Borough) · 99743 Healy and 99704 Anderson / Clear (new root Denali Borough)
  · 99790 Livengood (new root Yukon-Koyukuk Census Area).
  - Counties come from the ZCTA polygon against TIGERweb county polygons. 99790 is 100% Yukon-Koyukuk; USPS's
    "Fairbanks" is only its mailing city.
  - Names come from `geo.zcta_place_overlap`: 99704 lies 100% in the City of Anderson.
- **Order is fixed:**
  1. The Gold Master workbook in homesignal-ingest (`scripts/add_gold_master_zips.py`). That PR also moves the SEO plane's
     `CANONICAL_ZIP_N`.
  2. `docs/alaska-zip-expansion-2026-10-26.sql`. It refuses unless the other 12,722 still fingerprint `af48c604…`.
  3. This repo's count checks: `verify-zip-universe` default, production-environment C1b, `gen-gov-notice-coverage`.
     The coverage artifact is then regenerated from production.
- **99790's development centre is its ZCTA's own point (65.4280, −148.0882).** The `zipcodes` point is in downtown
  Fairbanks (inside 99701).
- **Second batch, same day: 17 more ZIPs, 12,726 → 12,743** (`docs/alaska-zip-expansion-batch2-2026-10-26.sql`, migrations
  `alaska_zip_expansion_batch2_20261026` + `canonical_zip_guard_selftest_expects_12743`): Unalaska 99685, Dutch Harbor 99692,
  Nome 99762, Utqiagvik 99723, Kotzebue 99752, Dillingham 99576, Petersburg 99833, Skagway 99840, Wrangell 99929, Yakutat
  99689, Prudhoe Bay 99734, Naknek 99633, King Salmon 99613, Craig 99921, Metlakatla 99926, Cold Bay 99571, Sand Point 99661,
  under 12 new county roots. 99613 is filed under Bristol Bay (where King Salmon is) though 81% of its land is Lake and
  Peninsula. Development centres are each town's Census place point; most `zipcodes` points for these PO-box ZIPs lie
  outside their own ZCTA. ⚠️ **The Prudhoe Bay CDP point and the oil-field core lie in ZCTA 99519, not 99734**, so the
  99734 page is centred on the nearest point of its own ZCTA and does not cover the field's core.
- **Third, 2026-10-27 (founder "yes fix add"): 99519 Prudhoe Bay, 12,743 → 12,744**
  (`docs/alaska-zip-expansion-prudhoe-2026-10-27.sql`, under the existing North Slope root). Measured: the CDP's Census
  point (+70.3658576, −148.7498043, pg_net 8925) is in 99519, 12 km outside 99734; the CDP's land splits 469 km² (99519)
  / 457 km² (99734); 99519 is 100% North Slope Borough (pg_net 8927); USPS calls it an Anchorage PO-box ZIP.
- **Headings name the ZIP once (founder, 2026-10-27).** ZIP page names are "<place> (<ZIP>)", so "<ZIP> · <name>, <st>"
  read "99827 · Haines (99827), AK" and "ZIP 99827 (Haines (99827), AK)". `gen_zip_pages.py place_label` and
  `lib/community-page.js HS.placeOnly` drop only an exact trailing " (<this ZIP>)" (test `zip-heading-place`). Titles and
  og:title keep the full name. It changes almost every community page, so its first build's IndexNow run is a held mass
  change; it was released with `indexnow-resubmit allow_mass_change=true`.
- **Map 1 status for the four arrives with the next N5 generation.** The serving one predates them.

<!-- END chunk 1 of 1 of piece 008-the-zip-universe-grows-past-12-722-first-four-alaska-zips-fo | last chunk of this piece -->
