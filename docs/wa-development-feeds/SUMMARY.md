# Washington development and environmental change feeds: summary and decisions (2026-12-07)

Research only. Nothing was wired, deployed, merged or published. No registry entry, classifier, `lib/residential-qualify.js` or `spokane-county-permits-xls` file was edited. The six detail files hold the per-source tables, quoted terms and draft credit lines:

| File | Scope |
|---|---|
| `phase1-spokane.md` | Spokane County and its cities |
| `phase1-puget-sound.md` | King, Pierce, Snohomish, Kitsap, Thurston and their cities |
| `phase1-sw-north.md` | Clark, Whatcom, Skagit, Island and the other southwest and northern counties |
| `phase1-eastern.md` | Eastern counties and cities |
| `phase2-statewide.md` | Ecology, DNR, Commerce, OSPI, RCO, DOH |
| `phase2-federal-energy-transport.md` | USACE, BLM, BPA, EFSEC, WSDOT, USFS, FERC |

## Result in one table

| Verdict | Count (distinct sources, as the agents counted) |
|---|---|
| KEEP (license readable and open) | 7 |
| READY-NOT-WIRED (license UNKNOWN) | about 28 |
| REJECT (terms, stale, not development) plus DATE-FAIL / LOCATION-FAIL | about 107 (the agents' own approximate counts summed; the files list each) |
| NO USABLE PUBLIC FEED | about 70 bodies (some probed, some search-only leads; each file says which) |
| ALREADY-IN-REGISTRY | about 20 mentions across the files (several repeat the same ids) |

KEEP: Seattle SDOT street-use permits, Seattle certificates of occupancy, Tacoma capital projects, Pierce County forest-practice moratorium, Island County plats, USACE Seattle District notices, BLM MLRS land-use authorizations.

## Why nothing was wired (decision for you)

Every KEEP is either a proxy or needs a label that does not exist.
- Proxies (SDOT street use, USACE notices, BLM authorizations, the Pierce moratorium) may not be pins on top of building-permit feeds until the land-use double-counting audit is ruled.
- Seattle certificates of occupancy are evidence joined to existing permits, not a source of pins.
- Tacoma capital projects, Island plats and the plat layers need new type labels (below), and the classifier may not change in this PR.

So registry entries are left for you to approve per label. The draft credit-line text for each is in its detail file.

## Proposed new type labels and stage rules (for your review; no classifier change made)

| Proposed label | Sources | Stage rule (the source's own words) |
|---|---|---|
| Capital project | Tacoma capital projects, other CIP layers that pass the date rule | the source's phase field; construction phases are Approved, completed phases are Operating, planning or design phases are Proposed |
| Land division / subdivision | Spokane County preliminary and final plats, Island plats, Snohomish plats | preliminary plat accepted is Proposed, final plat recorded is Operating |
| Wetlands & waters | USACE public notices | open notice is Proposed |
| Right-of-way / land authorization | BLM MLRS | Pending is Proposed, Authorized is Approved, Closed is not drawn |
| Tree cutting / land clearing | Pierce moratorium, DNR forest practices (blocked by terms), Sammamish tree permits | application is Proposed, approved is Approved |
| Water and sewer | Seattle SPU capital layers, water-rights filings | per source in its file |
| Street use | Seattle SDOT street-use permits | issued is Approved |

Clark County DevelopmentInspections statuses (Pre-Construction through Active, Build-Out, Provisional Acceptance, Warranty, Final) need your ruling on how Provisional Acceptance and Warranty map between Approved and Operating.

## Decisions for you

1. **Merge:** this PR holds findings only. Merge when you want the record on main.
2. **Deploy:** nothing to deploy.
3. **UNKNOWN-license sources (about 28):** the exact words and URLs are in the detail files. The strongest wire candidates are City of Yakima building permits (use the portal CSV, not the REST host: robots.txt disallows the REST host), Liberty Lake permits (service URL changes each January), Renton, Kirkland and Sammamish permits, Spokane County plats, Clark DevelopmentInspections, Camas, and Ecology water-rights tracking.
4. **Existing entries that look wrong, unchanged by me:**
   - `bellevue-permits`: the item `Bellevue_Permits` (id 7d938bb5f7a34458baec15fe395e46ce, titled "Bellevue Permits (Archive 20260908)") reads, in its own license text: "Any commercial use or sale of this data or portions thereof, is prohibited without express written authorization by the City of Bellevue." I read that text myself on 2026-12-07.
   - `clark-county-active-dev-permits`: the title column list includes `MarketingName`, and the agent found newest rows that name applicants (for example "Henley Residence"). Public Records Act exposure.
   - `wa-ecology-sepa-register`: Ecology's copyright page says "Commercial or political use of this material is prohibited" and also permits data use with credit; both license answers are UNKNOWN.
   - `retired-sources.json`: retiring `spokane-county-building-planning-permits` removed the only Stevens County coverage.
5. **DNR forest practices layer (69,421 polygons, current to 2026-12-03):** two different license texts on its Hub items, one reading redistribution "is expressly forbidden". Rejected pending your ruling.
6. **Classifier or label changes:** the table above.

## Coverage today (measured 2026-12-07 from `app_projects`, 362 Washington ZIP pages)

353 ZIPs have at least one development row; 9 have none. Counting only sources other than WSDOT and the Ecology SEPA register, 170 ZIPs have a local source and 192 do not.

| County | ZIPs | Local source | State feeds only | No rows |
|---|---|---|---|---|
| King | 107 | 35 | 71 | 1 |
| Pierce | 65 | 63 | 1 | 1 |
| Spokane | 46 | 27 | 19 | 0 |
| Snohomish | 33 | 0 | 33 | 0 |
| Yakima | 26 | 0 | 21 | 5 |
| Clark | 20 | 15 | 5 | 0 |
| Thurston | 19 | 12 | 6 | 1 |
| Whatcom | 18 | 5 | 13 | 0 |
| Skagit | 14 | 13 | 1 | 0 |
| Benton | 10 | 0 | 10 | 0 |
| Kittitas, Lewis, Stevens | 1 each | 0 | 1 each | 0 |
| Whitman | 1 | 0 | 0 | 1 |

City of Spokane ZIPs 99201 to 99204 are backed: 1,111, 1,118, 1,019 and 1,047 development rows, from the registered `spokane-city-permits`. Unbacked Spokane County ZIPs are 99003, 99004, 99005, 99006, 99009, 99011, 99012, 99016, 99018, 99019, 99021, 99022, 99023, 99025, 99027, 99030, 99039, 99216 and 99217. The per-county lists of unbacked ZIPs are in the PR description.

Because nothing was wired, the number of backed chips did not change in this PR.

## Not done, and why

- The harness and the two scorecards: the Colorado scorecard CSVs came from a harness that is not in this repository, so I did not regenerate anything. This file's coverage table is a direct measurement, not that scorecard.
- Regional transportation plans (SRTC, Thurston, Whatcom, Skagit, Benton-Franklin, Yakima Valley, RTC, Cowlitz-Wahkiakum, Wenatchee) beyond what the agents recorded: the agents found their phase dates are fiscal-year or year-only, so none passes the real-date rule. NOAA/NMFS and the BLM ePlanning register were not probed.
- Cause code NS was not applied anywhere.
- The Commerce, OSPI and DOH findings come from web search results, not from requests to those agencies. They are marked that way in `phase2-statewide.md`.
- The Yakima agent made about 8 requests to `gis.yakimawa.gov` before reading its robots.txt (which disallows everything). Disclosed in `phase1-eastern.md`.
