<!-- CLAUDE.md lines 1091-1219 | piece 015-3-runbook-add-a-community-standing-authority-no-questions | chunk 3 of 4 -->
- ✅ **Box Elder is modeled per-ZIP (pattern A)** — county row = 7 county topics; Brigham
  City / Tremonton = their own council; each covered ZIP = its own `level=zip` page
  inheriting the county. Full tree in `docs/box-elder-communities-seed.sql`.
- 🟢 **Box Elder per-ZIP pilot is LIVE — 18/18 pages, subscribable** (DB-verified). All 18
  ZIPs resolve to their own page (16 `level=zip` + Brigham City/Tremonton `city`) and a
  resident can pick topics + sign up on each: the **16 town ZIP pages** → Box Elder
  **County** government (7 topics) + universal (News/Emerging/Global); **Brigham City /
  Tremonton** → their **own council** + county + universal. Subscriptions anchor to the
  Box Elder County `community_id` (chain root), so they match and deliver.
  ⚠️ **Not eyeballed live** — the build sandbox can't reach Supabase/`jodytracks.com`
  (egress blocked → `HTTP 000`); verified by data + deployed code + static render, **not**
  an end-to-end browser signup. Confirm on the real site (`?zip=84312` → pick a topic →
  sign up). Each small town's **own council** is the pending ingest follow-up.
- 🟢 **Salt Lake County per-ZIP build is LIVE — 37 rows (1 county + 36 ZIP pages)**
  (DB-verified). This is the **metro-county** reference (Box Elder is the rural one): dense
  ZIPs, many-ZIPs-per-city, multi-city and cross-county ZIPs — all handled by the same model,
  **no new fork**. County root = the 6 canonical topics (same six as Utah County); every ZIP
  is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting the county via cascade. Multi-city ZIPs (e.g. `Salt Lake City / Millcreek
  (84106)`) stay one page; the cross-county ZIP `84065` (already on the live Utah County row)
  is built as a ZIP page but kept **off** the county-level array to avoid a same-level
  collision. **City councils (Salt Lake City, Sandy, West Valley City, …) are intentionally
  deferred** to the ingest step (no subscribable `City government (X)` topic before its feed
  is verified). Full tree + standing answers: `docs/salt-lake-county-communities-seed.sql`,
  `docs/community-build-source-of-truth.md` §9 & §13.9. Same egress caveat — not eyeballed
  live; confirm on the real site (`?zip=84101` → pick a topic → sign up).
- 🟢 **Colorado Front Range per-ZIP build is LIVE — 148 rows (9 county roots + 139 ZIP
  pages)** (DB-verified). First **out-of-state** build (all prior were UT) and the widest
  yet: Douglas, El Paso, Larimer, Weld, Adams, Jefferson, Arapahoe, Boulder, Denver — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. 4 cross-county collision ZIPs in the source (`80003`, `80023`,
  `80516`, `80549`) each got **one** page parented to the first county + labeled with both
  places, and were kept **off** every other county-level array (§9/§12.4). County slugs carry
  a `-co` suffix (`douglas-county-co`, …) so common county names don't collide with future
  states. City councils (Denver, Colorado Springs, Aurora, Fort Collins, Boulder, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/colorado-communities-seed.sql`.
  Resolution probe passed (all 4 collision ZIPs + samples resolve most-specific; 0 dup slugs);
  same egress caveat — confirm on the real site (`?zip=80202` → pick a topic → sign up).
- 🟢 **Michigan (SE Michigan metro + Grand Rapids/Lansing/Flint) per-ZIP build is LIVE —
  371 rows (11 county roots + 360 ZIP pages)** (DB-verified). Second **out-of-state** build
  and the largest single batch yet: Wayne, Oakland, Macomb, Kent, Washtenaw, Ottawa, Genesee,
  Shiawassee, Ingham, Livingston, Monroe — same model, **no new fork**. Each county root = the
  6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0 "never guess a ZIP↔county mapping"), not hand-typed. **No cross-county
  collisions** — all 360 ZIPs mapped to exactly one MI county and none was pre-claimed by a
  live row. County slugs carry a `-mi` suffix (`wayne-county-mi`, …). City councils (Detroit,
  Grand Rapids, Ann Arbor, Lansing, Flint, Warren, Sterling Heights, Troy, Livonia, Dearborn,
  …) are intentionally **deferred** to the ingest step. Full tree: `docs/michigan-communities-seed.sql`.
  Resolution probe passed (20-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=48226` → pick a topic → sign up).
- 🟢 **Washington (Puget Sound metros + Spokane + Yakima Valley + Tri-Cities + NW counties)
  per-ZIP build is LIVE — 374 rows (13 county roots + 361 ZIP pages)** (DB-verified). Third
  **out-of-state** build: King, Pierce, Snohomish, Spokane, Yakima, Clark, Thurston, Whatcom,
  Skagit, Benton, plus single-ZIP roots Kittitas, Lewis, Stevens — same model, **no new fork**.
  Each county root = the 6 canonical topics; every requested ZIP is a `level=zip` page named
  `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The
  ZIP→city→county crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled
  offline USPS database — §12.0), not hand-typed. **No cross-county collisions** — all 361 ZIPs
  mapped to exactly one WA county and WA had zero rows pre-seed (prior states are UT/CO/MI ZIP
  ranges). County slugs carry a `-wa` suffix (`king-county-wa`, …). Two crosswalk edge cases:
  `98082` (Mill Creek) had a blank county field in the package but its city sits wholly in
  Snohomish County, so it's parented there from the package's own city value; `99015` (Freeman)
  is **not in the crosswalk at all** and was **quarantined** (excluded, not guessed — §12.2).
  City councils (Seattle, Tacoma, Spokane, Bellevue, Everett, Vancouver, Yakima, Olympia,
  Bellingham, …) are intentionally **deferred** to the ingest step. Full tree:
  `docs/washington-communities-seed.sql`. Resolution probe passed (13-ZIP sample all resolve
  most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm on the
  real site (`?zip=98101` → pick a topic → sign up).
- 🟢 **Illinois (Chicago metro + collar counties + Rockford + Metro East + Champaign-Urbana)
  per-ZIP build is LIVE — 485 rows (11 county roots + 474 ZIP pages)** (DB-verified). Fourth
  **out-of-state** build (prior: UT/CO/MI/WA) and the densest metro yet (Cook County alone =
  216 ZIP pages): Cook, DuPage, Kane, Lake, McHenry, Will, Kendall, LaSalle, Winnebago,
  Madison, Champaign — same model, **no new fork**. Each county root = the 6 canonical topics;
  every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county,
  `government_topics=[]`) inheriting via cascade. The ZIP→city→county crosswalk was generated
  from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS database — §12.0), not
  hand-typed. **No cross-county collisions** — all 474 ZIPs mapped to exactly one IL county
  and IL had zero rows pre-seed. County-name casing was canonicalized where the package was
  inconsistent (DuPage/Dupage, McHenry/Mchenry) so each county has exactly one root. One
  crosswalk edge case: `60569` (Aurora) is a UNIQUE-type corporate ZIP with a blank county
  field and was **quarantined** (excluded, not guessed — §12.2). City councils (Chicago,
  Aurora, Rockford, Naperville, Joliet, Elgin, Evanston, Cicero, Champaign, Urbana, …) are
  intentionally **deferred** to the ingest step. Full tree: `docs/illinois-communities-seed.sql`.
  Resolution probe passed (9-ZIP sample all resolve most-specific `zip>county`; 0 dup slugs;
  0 orphan pages); same egress caveat — confirm on the real site (`?zip=60601` → pick a topic → sign up).
- 🟢 **Texas (Central Texas / Austin metro + DFW-north collar + Greater Houston collar +
  New Braunfels edge) per-ZIP build is LIVE — 267 rows (18 county roots + 249 ZIP pages)**
  (DB-verified). Fifth **out-of-state** build: Travis, Denton, Collin, Williamson, Montgomery,
  Fort Bend, Hays, Comal, Bastrop, Burnet, Llano, Bexar, plus single-ZIP roots Brazoria,
  Caldwell, Harris, Lampasas, Liberty, Walker — same model, **no new fork**. Each county root =
  the 6 canonical topics; every requested ZIP is a `level=zip` page named `"<place> (<ZIP>)"`
  (`parent_id`→county, `government_topics=[]`) inheriting via cascade. The ZIP→city→county
  crosswalk was generated from the **`zipcodes` PyPI package v3.0.0** (bundled offline USPS
  database — §12.0), not hand-typed; city names used verbatim from the package (e.g. "Mckinney",
  "Mc Dade"). **No collisions** — all 249 ZIPs mapped to exactly one TX county, 0 quarantined,
  and TX had zero rows pre-seed (prior states are UT/CO/MI/WA ZIP ranges). County slugs carry a
  `-tx` suffix (`travis-county-tx`, …) so common county names (Montgomery, Liberty, Walker, …)
  don't collide across states. City councils (Austin, Plano, McKinney, Frisco, Denton, Sugar
  Land, Conroe, Round Rock, Georgetown, San Antonio, …) intentionally **deferred** to the ingest
  step. Full tree: `docs/texas-communities-seed.sql`. Resolution probe passed (10-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=78701` → pick a topic → sign up).
- 🟢 **Minnesota (Twin Cities metro + St. Cloud + Rochester + collar counties) per-ZIP build is
  LIVE — 190 rows (18 county roots + 172 ZIP pages)** (DB-verified). Sixth **out-of-state**
  build: Hennepin, Ramsey, Washington, Dakota, Stearns, Carver, Olmsted, Wright, Anoka, Scott,
  Sherburne, plus single-ZIP roots Benton, Chisago, Dodge, Isanti, Rice, Todd, Wabasha — same
  model, **no new fork**. Each county root = the 6 canonical topics; every requested ZIP is a
  `level=zip` page named `"<place> (<ZIP>)"` (`parent_id`→county, `government_topics=[]`)
  inheriting via cascade. The ZIP→city→county crosswalk was generated from the **`zipcodes`
  PyPI package v3.0.0** (§12.0), not hand-typed; USPS city names used verbatim (e.g. "Saint
  Paul" for the 551xx block). **No collisions** — all 172 ZIPs mapped to exactly one MN county,
  0 quarantined, and MN had zero rows pre-seed. County slugs carry a `-mn` suffix
  (`hennepin-county-mn`, `benton-county-mn` — Benton also exists in WA, so the suffix prevents a
  cross-state slug clash). Note St. Cloud's `56304` maps to Sherburne and `56367` (Rice) to
  Benton per the package's single authoritative assignment (St. Cloud physically spans
  Stearns/Benton/Sherburne). City councils (Minneapolis, Saint Paul, Bloomington, Rochester,
  Eden Prairie, Plymouth, St. Cloud, …) intentionally **deferred** to the ingest step. Full
  tree: `docs/minnesota-communities-seed.sql`. Resolution probe passed (11-ZIP sample all
  resolve most-specific `zip>county`; 0 dup slugs; 0 orphan pages); same egress caveat — confirm
  on the real site (`?zip=55401` → pick a topic → sign up).
- 🟢 **Massachusetts (statewide — Greater Boston + Cape Cod + Berkshires + Pioneer Valley +
  South Coast + Central MA) per-ZIP build is LIVE — 603 rows (11 county roots + 592 ZIP pages)**
  (DB-verified). Seventh **out-of-state** build and the first covering an entire state's
  requested ZIP set in one pass: Middlesex (110), Worcester (99), Plymouth (61), Essex (57),
  Barnstable (55), Hampden (53), Norfolk (45), Bristol (44), Berkshire (38), Hampshire (29),
  Suffolk (1) — same model, **no new fork**. Each county root = the 6 canonical topics; every
<!-- END chunk 3 of 4 of piece 015-3-runbook-add-a-community-standing-authority-no-questions | continue with the next chunk -->
