# HomeSignal Source Registry
# docs/source-registry.md
#
# THE AUTHORITATIVE LIST of every data source the get-address-report engine uses,
# plans to use, or has evaluated. Read this before writing any source adapter code.
#
# NATIONAL SOURCE POLICY (founder, 2026-11-01; docs/national-source-policy-2026-11-01.md): a wired source's
# records appear on maps, feeds and Development Activity Reports with NO per-source approval. Do not edit a rights
# file, record a clearance or ask for a ruling when wiring a source; none exists. Mentions of R7, report-rights.json
# or "cleared for reports" further down are dated history.
#
# GOVERNANCE (development-tracker-source-of-truth.md):
#   • Every source must have an entry here BEFORE any adapter code is written.
#   • Coverage scope (which states/counties/ZIPs this source applies to) must be
#     declared here before the adapter runs. The engine checks coverage scope before
#     activating any source for a given ZIP — this is what prevents a Utah planning
#     feed from appearing on a Texas page (the bug found in the 78617 case study).
#   • Anti-fabrication: every site emitted by any adapter must carry a record_url
#     pointing to the official public record. A field the source doesn't state is
#     ABSENT on the site — never defaulted, never inferred.
#   • Quarantine, don't stop: a source that errors for one ZIP logs and skips.
#     It never stops the batch and never fabricates to fill a gap.
#   • Additive only: adding a new source never changes existing source behavior.
#
# STATUS VALUES:
#   live      — wired in the engine, running in production
#   planned   — spec complete, adapter not yet built
#   research  — evaluated, useful, needs Step-0 pin before work starts
#   deferred  — valid but lower priority; revisit after higher-priority sources land
#
# COUNTS IN THE sites[] SCHEMA:
#   scope:"point"  facilities  → counts.facilities
#   scope:"point"  development → counts.development  (permits, licenses)
#   scope:"area"   any         → counts.development
#
# CASE STUDY REFERENCE: docs/case-study-78617-caldwell-gap-analysis.md
# The Drey Dossier investigation (youtube.com/watch?v=Lh_0v3nuczE) used sources
# marked [CASE STUDY] below. The 78617 before/after is the acceptance test for
# any source in that set.

---

## TIER 1 — National EPA Floor (live everywhere, free, no coverage scoping needed)

These activate for every ZIP in every state. They are the baseline guarantee:
every ZIP ships at least a facilities view even with zero enrichment sources.

---

### EPA FRS — Facility Registry Service
- **Status:** LIVE
- **What it covers:** The master list of all facilities registered with EPA —
  industrial, energy, logistics, water treatment, and more. Every facility that
  reports to any EPA program appears here. FRS is the canonical source of
  "this facility exists at this address."
- **Why it matters:** National, free, covers every ZIP. The floor that makes
  the "empty is valid, not broken" guarantee possible.
- **API:** EPA EnviroFacts REST
  `https://data.epa.gov/dmapservice/frs.frs_program_facility/zip_code/equals/{zip}/JSON`
  Also queryable by lat/lng bounding box for address mode.
- **Record URL template:** `https://echo.epa.gov/detailed-facility-report?fid={registry_id}`
- **Schema mapping:**
  ```
  label       ← fac_name
  scope       = "point"
  type        = "built"
  layer       ← naics_code / sic_code (classify in facilityType())
  lat         ← latitude83
  lng         ← longitude83
  src         = "EPA FRS · registry {registry_id}"
  record_url  ← echo.epa.gov/detailed-facility-report?fid={registry_id}
  registry_id ← registry_id
  ```
- **Coverage scope:** `{national: true}` — all ZIPs, all states
- **counts bucket:** `facilities`
- **Notes:** Duplicate registry IDs at the same coordinate are real (multiple
  program registrations for one physical site). Cluster same-coordinate markers
  in the UI; do not deduplicate in the engine.

---

### EPA ECHO — Enforcement and Compliance History Online
- **Status:** LIVE (v19 — real per-facility compliance geo-matched onto FRS sites)
- **What it covers:** Compliance inspection history, violations detected,
  enforcement actions, and penalties assessed at EPA-regulated facilities.
  ECHO is the source of the `env.epa` block (and the legacy `viol` count) on each facility.
- **Why it matters:** Turns a facility pin into "1 open water violation (2024)" /
  "6 of last 12 quarters out of compliance (EPA)". The factual, interpreted status
  + link is the legal framing (source-of-truth §10): a fact, not a verdict.
- **API (v19, STEP-0 verified 2026-07-11 via pg_net — reachable + free + no key):**
  ONE `get_facilities → get_qid` pair per report, keyed on lat/lng/radius, returns
  every ECHO facility near the point WITH its compliance summary, keyed on RegistryID.
  `https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=JSON&p_lat=&p_long=&p_radius=`
  `https://echodata.epa.gov/echo/echo_rest_services.get_qid?output=JSON&qid=&responseset=`
  Rich per-facility drill-down (Permits[] by statute):
  `https://echodata.epa.gov/echo/dfr_rest_services.get_dfr?output=JSON&p_id={registry_id}`
  (Prior EnviroFacts / echo_violation_counts table remains a best-effort fallback.)
- **Record URL template:** `https://echo.epa.gov/detailed-facility-report?fid={registry_id}`
- **Schema mapping (v19):** Enriches existing FRS sites — joins on `registry_id`
  (reuse the `frsRid()` hook) and adds
  `env = { link_type:"geo_matched", epa:{ in_violation:[statute codes currently in
  violation], snc, quarters_nc, inspections, action_year, penalty_count, current_as_of } }`.
  Also keeps the legacy `viol` (= # open violations) for back-compat. Interpreted into
  one plain-language line client-side (the shared env render helper). Never creates rows.
  Absent stays absent (a violation year appears ONLY from a real ECHO action date).
- **Schema mapping (v21 — ICIS-NPDES permit status, STEP-0 verified 2026-07-17 via pg_net):**
  a second, CWA-service `get_facilities → get_qid` pair per report (same lat/lng/radius key)
  `https://echodata.epa.gov/echo/cwa_rest_services.get_facilities?output=JSON&p_lat=&p_long=&p_radius=`
  `https://echodata.epa.gov/echo/cwa_rest_services.get_qid?output=JSON&qid=&qcolumns=1,2,9,11,51,54&responseset=500`
  (qcolumns pinned against `cwa_rest_services.metadata`: CWPName, SourceID, RegistryID,
  Statute, CWPPermitStatusDesc, CWPPermitTypeDesc). Joins on RegistryID and adds, onto
  `env.epa`: `permits:[{npdes_id, statute, status, type}]` (every NPDES permit on the FRS id,
  verbatim), `permit_status` (the most-active status by precedence Effective → Admin
  Continued → Expired → Pending → Not Needed → Retired → Terminated; ECHO's verbatim string
  is "Admin Continued") and `compliance_tracking_on` (true only for Effective / Admin
  Continued / Expired — ECHO still counts Expired as active). An unknown/blank status stamps
  NOTHING. Receipt: DALFEN INDUSTRIAL FRS 110071346495 → CWPPermitStatusDesc "Terminated"
  (NPDES TXR1538KZ). This is the honest core of the regulated-facilities-entity build: a
  Terminated/Retired/Pending permit's zero-violation counts reflect an UNTRACKED permit and
  are never rendered as a verified clean history (the page shows the tracking-off caveat).
- **Coverage scope:** `{national: true}`
- **counts bucket:** enrichment only (no new count)
- **Legal framing (§10, standing answer):** Render the interpreted fact ("N open
  <statute> violation(s)") + the ECHO link. Never "illegal," "criminal," or "dangerous."

---

### TCEQ Central Registry — Texas state environmental records  [CASE STUDY]
- **Status:** LIVE (v19 — RN geo-matched onto FRS/ECHO facilities; TX-coverage-gated)
- **What it covers:** The state analog of EPA ECHO/FRS — every entity TCEQ regulates
  in Texas (its Regulated-Entity number, RN) and the state programs it is registered
  for: stormwater (STORM), petroleum storage tanks (PSTREG), leaking-tank cleanup
  (LPSTRMD/LUST), industrial & hazardous waste (IHW), municipal solid waste (MSW),
  voluntary cleanup (VCP), air (AIRNSR/AQNP), wastewater (WWPERMIT/WQNP), and more.
- **Why it matters:** Adds the state layer a federal-only view misses — an underground
  fuel tank, a voluntary-cleanup enrollment, or a construction stormwater permit
  (a progress milestone). Dedupes onto the FRS facility at the same site so it renders
  ONCE with both the federal (ECHO) and state (TCEQ) badges, never twice.
- **API (STEP-0 verified 2026-07-11 via pg_net — reachable + free + no key):**
  Texas Open Data Portal (Socrata), five regional Central Registry datasets, queryable
  by ZIP/county via SoQL and bulk-downloadable:
  `https://data.texas.gov/resource/{dataset}.json?re_phys_loc_addr_zip={zip}&$limit=2000`
  Datasets: Central Texas `msah-s2rv` (Travis/Austin), North Texas `5eqq-7nad`,
  DFW `t34q-qzi3`, Coastal & East `tzyg-j7q4`, Border & Permian `9iad-hrn8`.
  Fields: `ref_num_txt` (the RN), `reg_ent_name`, full physical address incl.
  `re_phys_loc_addr_county`/`_zip`, `program_code`, `reg_ent_status_txt`.
  **No lat/lng column** → geo-match is NOT by geocoding (no paid service): the adapter
  DEDUPES each RN onto an FRS facility the engine already placed (siteKey = house# +
  street word + ZIP, AND a shared name token — precision over recall, verified against
  real 78617 data to reject same-address false positives like AutoZone↔parkade), and the
  matched site reuses the FRS facility's own coordinate.
- **Record URL:** the RN's official TCEQ Central Registry record. The RN string is
  displayed (directly verifiable) and links to the official CR query
  `https://www15.tceq.texas.gov/crpub/`. *(A byte-exact RN deep-link is a follow-up —
  the crpub app is session/POST-based; a GET deep-link did not resolve in Step 0.)*
- **Schema mapping (v19):** Enriches existing FRS/ECHO sites — adds `tceq_rn`,
  `tceq_url`, and `env.tceq = { programs:[program_code…], status, name }`. Interpreted
  into a plain-language line client-side. Never creates rows. Absent stays absent.
- **Coverage scope:** `{state:"TX"}` — the source never runs for a non-TX ZIP. Widening
  to another TX county = add one `TX_COUNTY_DATASET` entry (pure data); an unmapped TX
  county quarantines with a note (facilities-only is valid), never a guess.
- **counts bucket:** enrichment only (no new count)
- **Legal framing (§10):** Render the factual program on record ("petroleum storage
  tank on record", "enrolled in a state cleanup program") + the RN. Never a verdict.
- **Scope note:** ECHO + Central Registry only for this build. Individual program
  drill-downs (TPDES detail, PST/LUST detail, VCP status pages) are a later build,
  held to the same labeling bar — not wired now.

---

### EPA TRI — Toxics Release Inventory
- **Status:** PLANNED
- **What it covers:** Annual self-reported toxic chemical releases and waste
  management activities at industrial and federal facilities. Covers 650+
  chemicals. Reports quantities released to air, water, land, and underground
  injection, plus off-site transfers. Updated annually (new data published
  ~July each year for the prior calendar year).
- **Why it matters:** The difference between "industrial facility" and "this
  plant releases X lbs of formaldehyde into the air annually." The highest-
  value enrichment layer for residents worried about what's near their home.
  Also catches facilities that don't appear in FRS because they only exceed
  TRI thresholds (not FRS registration thresholds).
- **API:** EPA EnviroFacts REST (same base URL as FRS/SEMS)
  `https://data.epa.gov/dmapservice/tri.tri_facility/zip_code/equals/{zip}/JSON`
  Chemical release detail:
  `https://data.epa.gov/dmapservice/tri.tri_releases/zip_code/equals/{zip}/JSON`
- **Record URL template:**
  `https://enviro.epa.gov/facts/tri/ef-facilities.html?facility_uin={trifid}`
  Or: `https://echo.epa.gov/detailed-facility-report?fid={registry_id}` (if FRS-linked)
- **Schema mapping:**
  ```
  label       ← facility_name
  scope       = "point"
  type        = "built"
  layer       ← classify from primary_naics (same facilityType() logic)
  lat         ← latitude
  lng         ← longitude
  src         = "EPA TRI · {reporting_year}"
  record_url  ← enviro.epa.gov URL above
  # Extension fields (§4.1):
  scope_text  ← top chemicals released, formatted:
                "Released {total_air_releases} lbs to air,
                 {total_water_releases} lbs to water ({reporting_year})"
  ```
- **Coverage scope:** `{national: true}`
- **counts bucket:** `facilities` (if new site not already in FRS);
  enrichment (if FRS-linked — add `tri_releases` sub-field)
- **Step-0 pin:** Confirm the EnviroFacts TRI table names and column schema
  against the live API before building the adapter. Pin the reporting year
  used (most recent available). Data liberation note: TRI data is also
  available as annual CSV bulk downloads — useful for seeding a local cache.
- **Anomaly flag opportunity:** `est_cost` equivalent is `total_releases`
  (lbs/year). Flag outliers (>99th percentile for the facility's NAICS code)
  as a signal for reporters. Same pattern as the TABS cost/sqft flag.

---

### EPA SEMS — Superfund Enterprise Management System
- **Status:** PLANNED
- **What it covers:** Hazardous waste site assessment and remediation data
  from 1983 to present. Includes proposed, current, and deleted National
  Priorities List (NPL) sites — the most contaminated locations in the US —
  plus non-NPL sites being assessed, contaminants recorded at each site,
  responsible parties, and remediation status.
- **Why it matters:** A Superfund site within a mile of someone's home is the
  single most important thing to surface. These are federally designated
  contamination sites, often with decades of history. Non-NPL sites (assessed
  but not listed) are nearly as important and less well-known.
- **API:** EPA EnviroFacts REST
  `https://data.epa.gov/dmapservice/sems.envirofacts_site/zip_code/equals/{zip}/JSON`
  With contaminants join:
  `.../sems.envirofacts_site/left/envirofacts_contaminants/site_id/equals/fk_site_id`
  NPL status filter: add `/npl_flag/equals/Y` for NPL-only
- **Record URL template:**
  `https://cumulis.epa.gov/supercpad/SiteProfiles/index.cfm?fuseaction=second.Cleanup&id={sems_id}`
- **Schema mapping:**
  ```
  label       ← site_name
  scope       = "point"
  type        ← npl_status:
                  "FINAL NPL"    → "built" (active cleanup)
                  "PROPOSED NPL" → "proposed"
                  "DELETED NPL"  → "built" (remediated — note in scope_text)
                  non-NPL        → "approved" (under assessment)
  layer       = "superfund"      (new layer value — add to LAYER_LABEL)
  lat         ← latitude
  lng         ← longitude
  src         = "EPA Superfund (SEMS)"
  record_url  ← cumulis.epa.gov URL above
  # Extension fields:
  scope_text  ← contaminants list (verbatim from record, top 5)
  status_text ← npl_status verbatim
  ```
- **Coverage scope:** `{national: true}`
- **counts bucket:** `facilities` (Superfund sites are operating/active real-
  world locations, not development notices)
- **Priority note:** This is the highest-resident-impact source not yet live.
  Build before FAA/NRC/RCRAInfo.
- **Legal framing (§10):** "EPA-designated Superfund site" is a factual
  federal classification, not an editorial claim. Render the NPL status +
  contaminants list verbatim from the record. Never render cleanup prognosis
  or health risk beyond what the official record states.

---

## TIER 2 — Federal Specialized Sources (national, targeted facility types)

These activate for every ZIP but only return results when the relevant
facility type is present. Lower density than Tier 1 but high signal value
for specific story types.

---

### USDA APHIS — Animal Welfare Act Registrations and Inspections  [CASE STUDY]
- **Status:** PLANNED
- **What it covers:** All facilities licensed or registered under the Animal
  Welfare Act — research labs, zoos, breeders, exhibitors, dealers. Includes
  facility registration (name, address, certificate number, license type),
  inspection reports (date, violations, inspected species, full citation text),
  and annual animal use reports (species counts and procedures at research
  facilities). The Drey Dossier used APHIS to confirm Neuralink held 13 rhesus
  macaques and 3 rabbits at 2200 Caldwell Ln as of Feb 2026.
- **Why it matters:** Research labs holding primates, dogs, or cats are
  categorically different from logistics warehouses and should be surfaced as
  such. Inspection violations here are animal welfare failures with full
  citation text — far more reporter-relevant than an EPA paperwork violation.
- **API / Access:**
  Public Search Tool: `https://aphis.my.site.com/PublicSearchTool/s/`
  (Salesforce-based, no documented REST API — scrape or use the Data
  Liberation Project CSV as the ingest source)
  Data Liberation Project bulk data (recommended for initial ingest):
  `https://github.com/data-liberation-project/aphis-inspection-reports`
  CSV fields: customerNumber, certNumber, siteName, inspectionDate,
  violationsCount, species list, citation text, inspectionReportUrl
- **Record URL template:**
  `https://aphis.my.site.com/PublicSearchTool/s/inspection-reports`
  (individual report URLs from the Data Liberation Project `web_reportLink` field)
- **Schema mapping:**
  ```
  label       ← siteName (facility name as registered)
  scope       = "point"
  type        = "built"
  layer       = "animal-facility"
  lat/lng     ← geocode from facility address (no coordinates in the dataset)
  src         = "USDA APHIS · AWA cert {certNumber}"
  record_url  ← web_reportLink (most recent inspection report PDF URL)
  # Extension fields:
  owner       ← customerName
  status_text ← "AWA {licenseType} · {certNumber}"
  scope_text  ← species inspected, e.g. "Rhesus Macaque (13), Rabbit (3)"
  viol        ← sum of directNonCompliant + criticalNonCompliant (most recent inspection)
  violUrl     ← web_reportLink (same as record_url — the inspection report is the source)
  ```
- **Coverage scope:** `{national: true}` — AWA is federal
- **counts bucket:** `facilities`
- **Step-0 pin:** Download the Data Liberation Project CSV and commit a sample
  (Travis County, TX rows) as a fixture. Confirm the address field geocodes
  via the existing Census path. Pin the CSV vintage date.
- **Animal inventory note:** APHIS temporarily removed species counts from
  inspection reports in 2025 during a data review. Annual use reports (the
  source of the 13-macaque figure) are available separately. Monitor for
  reinstatement of inspection-level inventory data.
- **Entity link value:** APHIS certificate numbers and customer numbers are
  stable entity identifiers. A facility that appears in both APHIS (animal
  research) and TABS (construction permits) at the same address is a strong
  entity signal — exactly the Caldwell Lane pattern.

---

### FAA — Airport and Helipad Registrations
- **Status:** RESEARCH
- **What it covers:** All registered aviation facilities in the US including
  private-use airstrips and helipads. Even private, non-commercial pads
  require FAA registration with owner name, address, facility type, and
  coordinates. A large private campus with a helipad is a meaningful signal
  that most public records tools don't surface.
- **Why it matters:** Private helipads and airstrips are rare enough to be
  significant when present. A biotech or research campus with its own helipad
  signals scale and security posture that permits alone don't show.
- **API:** FAA ArcGIS Open Data (free, no auth)
  Airports feature service:
  `https://adds-faa.opendata.arcgis.com/datasets/e747ab91a11045e8b3f8a3efd093d3b5_0/api`
  Query by bounding box:
  `...FeatureServer/0/query?geometry={bbox}&geometryType=esriGeometryEnvelope&f=json`
  FAA Data Portal: `https://data.faa.gov`
- **Record URL template:**
  `https://adip.faa.gov/agis/public/#/airportDetails/{site_number}`
- **Schema mapping:**
  ```
  label       ← fac_name + " (" + type_code + ")"
                type_code: HP = helipad, A = airport, B = balloonport, etc.
  scope       = "point"
  type        = "built"
  layer       = "aviation"      (new layer value)
  lat/lng     ← lat_decimal, long_decimal
  src         = "FAA · {loc_id}"
  record_url  ← adip.faa.gov URL above
  # Extension fields:
  owner       ← owner_name
  owner_addr  ← owner_city + ", " + state_code
  status_text ← "FAA {type_code} · {act_code}" (act_code: O=open, C=closed)
  ```
- **Coverage scope:** `{national: true}` — filter to private-use types
  (type_code: HP, H, UH) and private-use airports; exclude major commercial
  airports (they add noise, not signal, for residential use)
- **counts bucket:** `facilities`
- **Step-0 pin:** Confirm the ArcGIS feature service URL and field names
  against the live endpoint. The FAA publishes the full airport/facility
  directory as a bulk download — may be faster than live queries for national
  coverage.

---

### EPA RCRAInfo — Hazardous Waste Handlers
- **Status:** RESEARCH
- **What it covers:** All generators, transporters, treaters, storers, and
  disposers of hazardous waste who report to state environmental agencies.
  Catches facilities that handle hazardous materials below TRI reporting
  thresholds — smaller operations that still generate regulated waste.
- **Why it matters:** A facility generating hazardous waste near a home that
  doesn't appear in TRI (below the reporting threshold) still appears here.
  Underground storage tanks (USTs) are also tracked — leaking USTs are a
  common contamination source.
- **API:** EPA EnviroFacts REST (same base as FRS/TRI/SEMS)
  `https://data.epa.gov/dmapservice/rcra.rcra_handler/zip_code/equals/{zip}/JSON`
  Also: RCRAInfo Web direct search at `https://rcrainfo.epa.gov/rcrainfoprod/action/secured/login`
- **Record URL template:**
  `https://echo.epa.gov/detailed-facility-report?fid={registry_id}` (if FRS-linked)
  or `https://rcrainfo.epa.gov/rcrainfoprod/...` (RCRAInfo direct)
- **Schema mapping:** Similar to TRI — new facility rows where not already in
  FRS, otherwise enrichment. `scope_text` ← handler activity description.
- **Coverage scope:** `{national: true}`
- **counts bucket:** `facilities`
- **Priority:** Lower than TRI/SEMS/APHIS — significant overlap with FRS.
  Build after those three land.

---

### NRC — Nuclear and Radioactive Materials Licenses
- **Status:** RESEARCH  
- **What it covers:** Licenses for medical, industrial, and academic uses of
  radioactive materials — more than 20,000 active licenses in the US. Research
  labs, hospitals, certain manufacturing facilities, and universities hold
  these. Also covers nuclear power reactors and fuel facilities (much rarer,
  higher impact).
- **Why it matters:** A biotech or neuroscience research facility using
  certain imaging or sterilization equipment may hold an NRC materials license
  that signals the nature of the research. A nuclear facility near a home is
  extremely high-stakes information.
- **API:** NRC ADAMS Public Search API (launched Dec 2025, replaced WBA API)
  Developer portal: `https://adams-api-developer.nrc.gov/`
  Facility locator: `https://ww2.nrc.gov/info-finder`
  Materials licenses by state: `https://www.nrc.gov/info-finder/materials/index`
  Note: NRC also has Agreement States that administer their own materials
  license programs — TX is an Agreement State (Texas Commission on Environmental
  Quality, TCEQ, administers materials licenses in TX).
- **Record URL template:** NRC facility profile URL (varies by facility type)
- **Coverage scope:** `{national: true}` for NRC-administered licenses;
  per-state for Agreement State licenses (TX → TCEQ, etc.)
- **Step-0 pin:** The ADAMS API requires registration. Pin the subscription
  process and confirm address/location query capability before building.
  Agreement State coverage is a separate adapter per state.
- **counts bucket:** `facilities`
- **Priority:** Deferred until APHIS and SEMS land — NRC facilities are rare
  enough that the marginal coverage is low for most ZIPs.

---

### EPA SDWIS — Safe Drinking Water Information System
- **Status:** DEFERRED
- **What it covers:** Public water systems and their violations. Tracks
  contaminant violations, health-based violations, and monitoring failures at
  community water systems, non-transient non-community systems, and transient
  systems.
- **Why it matters:** When a contamination source (Superfund, TRI, RCRA) is
  near a municipal intake or well field, SDWIS closes the loop: does the
  drinking water system serving this ZIP have violations?
- **API:** EPA EnviroFacts / SDWIS
  `https://data.epa.gov/dmapservice/sdw.sdw_viol_by_fac/zip_code/equals/{zip}/JSON`
- **Coverage scope:** `{national: true}`
- **counts bucket:** `development` (violations are active regulatory events)
- **Priority:** Deferred — most valuable in combination with SEMS/TRI
  (contamination source + downstream water impact). Build after those land.

---

## TIER 3 — State/Jurisdiction Permit Sources (per-state enrichment)

These activate only for ZIPs in the covered state/jurisdiction. Each one
requires its own Step-0 pin (interface + vintage). Coverage declaration is
MANDATORY before the adapter runs — this is the structural fix for the
Utah-notice-in-Texas bug.

Rule: `if (!source.covers(zip.state, zip.county)) continue;`
No exceptions. A source without a `covers` declaration does not run.

---

### TX TDLR/TABS — Texas Department of Licensing and Regulation  [CASE STUDY]
- **Status:** LIVE (registry mode, Travis pins). Deployed in `get-address-report` v16
  (2026-07-10); the 78617 live refresh cached all 5 Caldwell filings (counts
  facilities 29 / development 5 / civic 1, tabs_quarantined []), and a UT-ZIP
  spot-check (84302) ran 0 TABS fetches — the coverage gate held.
- **What it covers:** All construction and tenant improvement projects
  requiring architectural barriers compliance review in Texas. Filed by
  project — each record carries owner name, owner address, owner phone,
  contact person, design firm, estimated cost, square footage, scope of work,
  and project status. The entire Drey Dossier investigation ran on this source.
- **Why it matters:** Shows what's being built, by whom, and for what purpose
  — none of which appears in EPA data. The owner phone and contact name fields
  are the entity-linking backbone (River Bottoms Ranch LLC ↔ Neuralink linked
  by shared phone 813-758-6679).
- **Adapter:** `sources/tdlr-tabs.ts` (built, smoke-tested)
- **Runbook:** `docs/tdlr-tabs-adapter-runbook.md`
- **Registry pin:** `docs/pins/tdlr-tabs-projects.travis.json`
  (Travis County seed — 5 verified Caldwell project numbers)
- **API / Access:** Registry mode: fetch individual project pages at
  `https://www.tdlr.texas.gov/TABS/Projects/{project_no}`
  Search mode: TABS public search (Step-0 pin required before use)
- **Record URL template:**
  `https://www.tdlr.texas.gov/TABS/Projects/{project_no}`
- **Schema mapping:** See `sources/tdlr-tabs.ts` — full §4.1 extension fields, plus:
  ```
  filed_by    ← PERSON FILING FORM → Contact Name (fixture-verified section, distinct
                from the OWNER block's Contact Name; a new §4.1 extension field).
                Feeds the entity matcher as kind='filer' — Jeff Gutknecht filed all
                three River Bottoms Ranch permits at 2200 Caldwell Ln.
  ```
- **Coverage scope:**
  ```
  covers:
    - state: TX
  ```
- **counts bucket:** `development`
- **Case study acceptance test:** Refreshing the Travis County registry must
  yield 5 sites at 2200 Caldwell Ln with entity links connecting River Bottoms
  Ranch LLC ↔ Neuralink via phone 8137586679. See runbook §2.

---

### UT PMN — Utah Planning and Zoning Notices
- **Status:** LIVE
- **What it covers:** County-level planning hearing notices in Utah — zoning
  changes, conditional use permits, subdivision approvals, public comment
  windows. Jurisdiction-level (county/city-wide, no fixed address).
- **Why it matters:** The original enrichment source that proved the pattern.
  Area-scope items: listed, not pinned. Synthetic placement with honest
  "representative, not exact" disclaimer.
- **Coverage scope:**
  ```
  covers:
    - state: UT
  ```
  IMPORTANT: This source MUST NOT activate for non-Utah ZIPs. The 78617
  case study found a Travis County, TX civic notice with Box Elder, UT
  coordinates — caused by the engine's geocoder defaulting to Utah. Fix:
  the coverage check prevents this at the source level, regardless of what
  the geocoder returns. If the ZIP is not in Utah, PMN does not run.
- **counts bucket:** `development`
- **Geocoder fix (standing answer):** Area-scope records from jurisdiction
  feeds must have their lat/lng NULLED if the geocoder cannot confidently
  place them within the covered jurisdiction's bounding box. An area record
  with coordinates 859 miles away is worse than no coordinates — null it,
  let the page use synthetic placement.

---

### [TEMPLATE] — Adding a New State Permit Source

Copy this block for each new state. Fill every field before writing code.

```
### {STATE} {AGENCY} — {SYSTEM NAME}
- **Status:** RESEARCH
- **What it covers:** {plain English — what types of records, what fields}
- **Why it matters:** {the reporter or resident use case}
- **API / Access:** {URL, method, auth requirements, rate limits}
  Step-0 pin required: capture interface + vintage into
  docs/pins/{state}-{system}-search.md before search mode activates.
- **Record URL template:** {stable URL pattern per record}
- **Schema mapping:**
  ```
  label       ← {source field}
  scope       = "point" | "area"
  type        = "built" | "approved" | "proposed"
  layer       ← {classification logic}
  lat/lng     ← {source field or geocode path}
  src         = "{STATE} {AGENCY} · {id field}"
  record_url  ← {URL template}
  # Extension fields (§4.1 — only fields the source actually states):
  owner       ← {field}
  owner_phone ← {field}
  ...
  ```
- **Coverage scope:**
  covers:
    - state: {XX}
    - county: {name}   (if county-specific)
- **counts bucket:** development | facilities
- **Step-0 checklist:**
  - [ ] Fetch ≥3 real record pages and commit as fixtures
  - [ ] Run parser against fixtures; all acceptance fields pass
  - [ ] Confirm record URL is stable (doesn't change after status change)
  - [ ] Confirm robots.txt / ToS permits automated access
  - [ ] Pin interface URL + vintage in docs/pins/
  - [ ] Coverage scope declared above (this block) before adapter runs
```

---

## TIER 4 — Entity and Cross-Reference Sources

These don't produce map markers directly. They feed the entity graph
(docs/case-study-78617-caldwell-gap-analysis.md §4.4) and address dossier.

---

### State Corporate Registries — LLC / Corporation Ownership
- **Status:** DEFERRED
- **What it covers:** Registered agents, incorporators, and officers for LLCs
  and corporations. The "River Bottoms Ranch LLC registered in California,
  operated in Texas" thread — the California SOS registry would show the
  registered agent for River Bottoms Ranch LLC, potentially linking it to
  Neuralink officers or addresses.
- **Why it matters:** Entity links through phone/contact/address are strong
  but short-range. Corporate registry links extend the chain: LLC → registered
  agent → parent company.
- **Access:** Varies by state. Most states have a public business search with
  no API. Some states publish bulk data (CA, DE, NY).
  - California SOS: `https://bizfileonline.sos.ca.gov/search/business`
  - Texas SOS: `https://www.sos.state.tx.us/corp/sosda/index.shtml`
  - OpenCorporates (aggregator, coverage 130+ jurisdictions):
    `https://api.opencorporates.com/` (free tier available)
- **Coverage scope:** Per-state; OpenCorporates covers national
- **counts bucket:** entity graph enrichment only — no map markers
- **Priority:** Medium. The entity graph (§4.4) should land first; this
  enriches it. OpenCorporates is the fastest path to national coverage.

---

### OSHA — Workplace Safety Inspections
- **Status:** RESEARCH
- **What it covers:** OSHA inspection records for workplace safety violations
  at industrial, manufacturing, and construction sites. Includes inspection
  date, violation type, penalty amount, and citation text.
- **Why it matters:** A facility with OSHA violations signals operational
  conditions beyond what EPA tracks. Particularly relevant for construction
  sites (TABS records) — a construction project with OSHA safety violations
  is a different story than one without.
- **API:** OSHA Enforcement Data
  `https://enforcedata.dol.gov/views/data_summary.php`
  Bulk data: `https://www.osha.gov/pls/imis/establishment.html`
  Also available via the EnviroFacts-adjacent DOL data API.
- **Coverage scope:** `{national: true}`
- **counts bucket:** enrichment on existing sites (add `osha_viol` count +
  `oshaUrl` field, parallel to `viol` / `violUrl` from ECHO)
- **Priority:** Medium — most valuable as enrichment on TABS/construction
  records. Build after TABS adapter is fully live.

---

## Source Count Summary

| Tier | Source | Status | Coverage | counts bucket |
|------|--------|--------|----------|---------------|
| 1 | EPA FRS | LIVE | National | facilities |
| 1 | EPA ECHO | LIVE | National | enrichment |
| 3 | TCEQ Central Registry | LIVE | TX only | enrichment |
| 1 | EPA TRI | PLANNED | National | facilities |
| 1 | EPA SEMS (Superfund) | PLANNED | National | facilities |
| 2 | USDA APHIS | PLANNED | National | facilities |
| 2 | FAA Facilities | RESEARCH | National | facilities |
| 2 | EPA RCRAInfo | RESEARCH | National | facilities |
| 2 | NRC Materials | RESEARCH | National | facilities |
| 2 | EPA SDWIS | DEFERRED | National | development |
| 3 | TX TDLR/TABS | LIVE | TX only | development |
| 3 | UT PMN | LIVE | UT only | development |
| 4 | State Corp Registries | DEFERRED | Per-state | entity graph |
| 4 | OSHA Inspections | RESEARCH | National | enrichment |

**Build order (recommended):**
1. TX TDLR/TABS — Step-0 fixtures + integration (the case-study proof)
2. EPA SEMS — highest resident-impact, same EnviroFacts API already wired
3. EPA TRI — same API, high reporter value
4. USDA APHIS — Data Liberation Project CSV, fastest new-source ingest
5. FAA — ArcGIS open data, no auth required
6. EPA RCRAInfo — same API, fills in below-TRI-threshold facilities
7. OSHA — enrichment on TABS records
8. NRC — Agreement State complexity, lower density
9. State Corp Registries — entity graph enrichment, OpenCorporates first
10. EPA SDWIS — most valuable in combination with SEMS/TRI

---

## Standing Rules for Claude Code (read before any source work)

1. **Check this registry first.** If a source isn't here, add it before
   writing code. If it's here, read the full entry — especially the
   coverage scope and Step-0 checklist.

2. **Coverage scope is mandatory.** Every source entry must declare `covers`
   before its adapter runs in production. The engine enforces:
   `if (!source.covers(zip.state, zip.county)) continue;`
   No source runs on a ZIP it doesn't cover. No exceptions.

3. **Step-0 before search mode.** Registry mode (committed project/record
   number list) is always available. Search mode (querying the source's
   own search interface) requires the Step-0 pin documented in
   `docs/pins/{source}-search.md`. An adapter throws in search mode until
   the pin exists.

4. **Additive only.** A new source adapter is a new branch in the engine.
   It never modifies how existing sources work. If adding it requires
   changing existing source behavior, that's a §12 stop.

5. **Every site needs a record_url.** No exceptions. A site without one
   fails the anti-fabrication gate in the verifier and is dropped.

6. **Absent fields stay absent.** A field the source doesn't state is not
   on the site object. Never default, never infer, never interpolate.

7. **Quarantine, don't stop.** Any per-record or per-ZIP error: log it to
   the quarantine list, skip the record, continue the batch.

8. **counts bucket is declared here.** Don't invent a new bucket. If the
   right bucket isn't clear, add a note here and ask before building.

---

## ArcGIS FeatureServer (generic connector) — `sources/arcgis.ts`

The Esri twin of the Socrata connector: one connector for every ArcGIS/AGO FeatureServer
permit/case layer; coverage grows by appending a `jurisdiction-registry.json` `arcgis` entry
(see `_arcgis_readme` there for the entry schema). Same five rules, same NormalizedRecord
shape, same run report (`arcgis_reports` in the engine response). Entry-driven `extra_where`
(verbatim SQL, ANDed into every query) scopes out non-development rows at source.
Built + unit-tested offline + deployed 2026-07-13 (get-address-report version 31, via the
deploy-edge-functions.yml CLI workflow).

### slc-planning-petitions — Salt Lake City `Planning_Petition` (LIVE)
- **API:** `https://services.arcgis.com/mMBpeYj0vPFotzbe/arcgis/rest/services/Planning_Petition/FeatureServer/0`
  (Salt Lake City's own AGO org — found via the gis-slcgov site-scoped DCAT + org service
  enumeration; NOTE the lookalike hits "Building_Permits" (Brampton, ON) and SGID
  "Building Permit latest" (Atlanta, GA) are mislabeled foreign data and were rejected).
- **Coverage:** UT / Salt Lake. **counts bucket:** development.
- **What it is:** 3,113 planning petitions (Conditional Use, Zoning Amendment, subdivisions,
  planned developments, demolitions …) with per-parcel POINT geometry, `ZIPCODE` (12 modeled
  SLC ZIPs), and a per-record official Accela link (`aca.slcgov.com … CapDetail.aspx`) = the
  anti-fabrication record_url.
- **Statuses (VERBATIM, queried 2026-07-13):** Active / Additional Information / Accepted /
  Pre-screen / In Progress → proposed; Approved → approved; **Closed → exclude** (carries no
  outcome; mapping it would fabricate one).
- **extra_where:** drops administrative paperwork subtypes (Zoning Verification Letter,
  Administrative Interpretation, appeals, determinations — 658 rows) at source.
- **Verified live end-to-end:** 12/12 SLC ZIPs emit arcgis point records (570 total; e.g.
  84103 = 132), 0 unsourced, 0 quarantined, and the coverage gate held (84302 UT + 78617 TX
  → 0 arcgis fetches). Re-cached through v31; `app_projects` now carries per-parcel Salt Lake
  development rows (448, 100% with coords, each linked to its Accela record).

### provo-planning-applications — Provo `CurrentProjects/Planning Application` (LIVE)
- **API:** `https://gispublicweb.provo.gov/ArcGIS/rest/services/DevServ/CurrentProjects/MapServer/0`
  (Provo City's OWN authoritative ArcGIS Server, folder `DevServ`, service `CurrentProjects` —
  serviceDescription "Current projects for planning and building permits", SR wkid 3566 = Utah
  Central State Plane, confirming Utah. NOTE the lookalike hit `services6.arcgis.com/ONZht79c…/
  Building_Permits` is **Canadian census data** (2016_Census_CD_CSD, Ward_Boundary_2018_2022) and a
  geometry-less Table — rejected. Ogden's `EnerGov` folder exposes only Parcels/AddressPoints, no
  permit-record layer — rejected. West Jordan's AGO org (owner trey.olson) has only parks/trails
  apps — rejected.)
- **Coverage:** UT / Utah (county). **counts bucket:** development. **Layer 0 only** (Planning
  Application, 198 current land-use cases). **Layer 1 (Building Permits) intentionally NOT wired** —
  a 67,002-row historical archive dominated by Closed/Legacy Closed/Expired; wrong signal for a
  "what's changing" view.
- **What it is:** 198 current planning applications (rezones, subdivisions, planned developments,
  conditional uses …) with per-parcel POINT geometry, `PAName` (project name), `PermitNumber`
  (e.g. PLRZ20260221), `Address`, `StatusDescription`, `DateReceived`. Real records verified live:
  "Stadium View Subdivision" (Planning Commission), "Vesper Amphitheater Rezone" (Council),
  "Courtyard at Jamestown Expansion" (Monitoring Conditions) — points at real Provo coords
  (−111.68, 40.26).
- **ZIP scoping — `zip_where_template` (NEW connector capability):** the layer has NO ZIP column,
  but every Address carries "…, UT 84604". The entry sets
  `zip_where_template: "…_Address LIKE '%UT {zip}%'"`, a generic, additive connector option used as
  the ZIP clause instead of `{zip_col}='{zip}'` (the point geometry still supplies the precise
  location). Verified distribution: 84601=82, 84604=72, 84606=40 (194/198). A non-Provo Utah-County
  ZIP (e.g. Lehi 84043) matches 0 rows in Provo's own layer, so the county-scoped entry never leaks
  another city's records — the ZIP-in-address filter IS the city scope.
- **Statuses (VERBATIM, queried 2026-07-13):** Approved / Monitoring Conditions / Awaiting Signatures
  → approved; Open / Complete Application / Incomplete Application / Under Review / Reviews Complete /
  Pending / Waiting for Revisions / Waiting for Submittals / Waiting for Conditions / Waiting for
  Appeal / Planning Commission / Council / Heritage Board → proposed. (The layer holds only CURRENT
  cases — no Closed/Denied to exclude, unlike SLC.)
- **record_url — dataset precision:** no per-record PUBLIC link exists. The CityView
  `cvportal.provo.org/CityViewPortal/Planning/StatusReference?referencenumber=<PermitNumber>` deep
  link is **login-walled** (verified: real + bogus refs both return the identical "Log On" SPA
  shell), so it is NOT used. record_url falls back to the official public
  `https://www.provo.gov/174/Projects-and-Planning` (dataset_url, precision "dataset"). The record
  DATA (name/address/status/date/point) is all from Provo's authoritative public GIS.

## TX metro permit sources (wired 2026-07-13 — Texas depth pass, SLC/Provo recipe)

Three new `arcgis` registry entries, all live-verified via pg_net groupBy before registration
(statuses/types VERBATIM; full receipts in each entry's `_receipts`):

- **round-rock-large-development-projects** — Round Rock's official `Large_Development_Projects_view`
  (roundrockgis org). 190 current land-use cases (Zoning 112, Preliminary Plat 26, PUD 14, …),
  point geometry, fresh (Sep 2026). ZIP scoping via `zip_where_template` on ADDRESS
  ('… ROUND ROCK TX 786xx'). 14 statuses mapped verbatim; REJECTED/CONVERTED excluded.
  Coverage TX/Williamson (modeled ZIPs 78664/78665/78681/78682).
- **san-antonio-permits-issued** — CoSAGIS_Opendata `Permits_Issued`. Fresh (Jul 2026), point
  geometry, Address carries ZIP. NO status column because every record IS an issued permit
  (dataset-level fact): status_raw reads Permit_Type and the 12 INCLUDED construction types
  (Comm/Res New Building, Additions, Shell, Finish Out, Sitework, Pad Site, ADU, Manufactured
  Home, Demolition) map to bucket 'approved'; the other 56 types (Garage Sale, trade permits,
  signs, fences, re-roofs …) are dropped at source via extra_where. Coverage TX/Bexar
  (modeled ZIPs 78260/78261).
- **san-marcos-planning-cases** — City ArcGIS Server `PlanningFeatures/MapServer/15`
  (PlanningCase_Point). Fresh (Jul 2026), point geometry, 11 statuses + 36 case types verbatim.
  No ZIP anywhere, so a constant `zip_where_template` scopes the city feed to its principal ZIP
  78666 (records still place by their OWN per-parcel geometry). Paperwork types
  (Pre-Development Meeting 1689, Zoning Verification 343, rental registrations, …) dropped at
  source. Coverage TX/Hays.

### Rejected in the same pass (anti-fabrication receipts — do not re-derive)
- **Plano**: dashboard.plano.gov's catalog API only federates OTHER cities' datasets (the
  "Permit Applications" hit is Orlando's data.cityoforlando.net; also NOLA/NYC) — Plano
  publishes no first-party permit resource there; /resource/ 404s. No verifiable open feed.
- **Frisco**: geo.friscotexas.gov blocks external IPs (TLS handshake timeout) — feed exists
  ("Active Building Permits"/"Active Zoning and SUP Cases") but is unreachable for the engine.
- **Denton County** DEV_Permits: frozen archive — newest record Jun 2023.
- **Denton city**: data.cityofdenton.com is dead (404).
- **McKinney** UnderConstruction: newest IssueDate Sep 2023 (stale); other datasets are static
  year snapshots (ADR_2023_*).
- **Allen** Current_Development_Projects: POLYGON geometry with intersection-style locations —
  no point/ZIP path without new connector code (deferred, not wired).
- **Houston** (cohgis): only sidewalk-permit ranges 2020-23; no live building-permit layer found.
- **Dallas / Fort Worth / Arlington / El Paso**: their counties have ZERO modeled ZIPs in the
  communities table — wiring them cannot lift any live page today; revisit when those metros
  are modeled.

## CO metro permit sources (wired 2026-07-14 — Colorado readiness pass, TX recipe + spatial ZIP scoping)

Five new `arcgis` registry entries, all live-verified via pg_net groupBy before registration
(statuses/types VERBATIM; full receipts in each entry's `_receipts`). This pass added ONE
additive connector capability — **`spatial_zip_radius_mi`** (sources/arcgis.ts): for point
layers with NO ZIP attribute anywhere (Denver, Colorado Springs), the query carries an ArcGIS
envelope of ±N miles around the ZIP centroid (the engine's standard centroid+radius ZIP
approximation, same shape as the EPA FRS floor). Records still place by their OWN per-parcel
geometry — nothing is guessed. Offline-unit-tested (envelope math, spatial params, WHERE
composition, fail-closed without centroid, classic-path regression).

- **denver-commercial-construction-permits** + **denver-residential-construction-permits** —
  Denver's own AGO Open Data layers (ODC_DEV_*CONSTPERMIT_P, point geometry, fresh Jul 2026,
  2,438 commercial permits/yr). Issued-permit dataset-level fact (San Antonio precedent):
  dev-relevant CLASS values → bucket approved; Repair/Replace, Special Event, remodel and
  legacy-code noise + cancelled rows dropped at source. NOTE the two layers use different
  casing (commercial mixed-case, residential UPPERCASE) — mapped verbatim per layer.
- **boulder-construction-permits** — City of Boulder's BLDS-style permit TABLE (no geometry):
  rows geocode via the full address (geocode-cache-backed) and carry a NATIVE OriginalZip;
  fresh 2026-07-07; 24 statuses + 29 types verbatim; trade noise (Mechanical 71k, Electrical
  66k, …) dropped at source. ~100–240 active rows/yr per Boulder ZIP.
- **fort-collins-building-permits** — FC's 'Current Building Permits' AGO layer (point, native
  ZIP, **per-record Accela CapDetail link** → record-precision record_url). Found via the
  successor hub open-data-fcgov.hub.arcgis.com — the old opendata.fcgov.com Socrata portal is
  DECOMMISSIONED (503 'This site has moved'). Curated current snapshot (2,177 rows, no date
  column → no recency filter; Provo precedent). 'Issued FF' (1 row) left unmapped on purpose.
- **colorado-springs-planning-applications** — the city's own Development Tracker backend
  (gis.coloradosprings.gov Planning/PlanDevTracker_PRO, point geometry, 967 current land-use
  cases, 9 statuses + 15 types verbatim, no trade noise). Spatial ZIP scoping (no ZIP column).

### Rejected in the same pass (anti-fabrication receipts — do not re-derive)
- **Aurora**: data.auroragov.org DNS does not resolve (ENOTFOUND). Monitor re-probes nightly.
- **Douglas County CO**: data-dougco.opendata.arcgis.com DCAT → HTTP 500 CONT_0001.
  ⚠️ **AMENDED 2026-07-30 — the CATALOG 500 was not the whole story, and the source is still
  unusable, for a different reason.** Found SEARCH-FIRST (the catalog 500s; the service does not):
  `services6.arcgis.com/ONZht79c8QWuX759/arcgis/rest/services/Building_Permits/FeatureServer/0`
  answers **200**. But it is **AGGREGATE BY DESIGN** — 684 rows of `Geography × Year × Quarter`
  carrying `Single_Units, Double_Units, Row_Units, Apartment_Units, Total_Units` and
  `Residential_Value / Commercial_Value / Industrial_Value / Institutional_Value /
  NonResidential_Value / TotalPermits_Value`. **`geometryType` is null**; there is no permit
  number, address, status or type. 684 rows are PERIODS, not permits — nothing to pin, classify
  or link. **`candidates_exhausted` for Douglas on this source** (14 ZIP pages, CO's largest
  single gap). Same class as the NJ DCA statewide dataset.
  *Recorded so the catalog-500 note is not read as "unprobed" and re-derived a third time.*
- **Arapahoe / Larimer / Weld counties**: no `data-<name>.opendata.arcgis.com` domain record
  (404 "Domain record(s) not found") — no first-party open-data catalog found at the standard
  Hub pattern; county permit systems not discoverable this pass.
- **Adams County / Jefferson County**: catalogs live (DCAT 200) but the only permit/land-use
  hits are ZONING DISTRICT / SUBDIVISION BOUNDARY polygons (base-map layers, not case/permit
  records) — nothing wireable without fabricating case data from districts.
- **Boulder 'Development Review Cases'** (gis.bouldercolorado.gov plan/DevelopmentReview/0):
  esriGeometryPolygon — deferred with the other polygon-only layers (needs point derivation).
- **Colorado Springs Accela folder**: only AccelaAddressesParcels/webmap/scripting services —
  the record layer is the PlanDevTracker (wired above).
- **data.colorado.gov 'Building Permit Counts in Colorado'**: statewide AGGREGATE counts by
  jurisdiction, not per-permit records — wrong shape (Houston-CKAN class), not wired.

### Colorado pre-launch pass, 2026-10-20 — Douglas / Jefferson / Boulder County (not wired)
Probed from a GitHub runner (homesignal-ingest `recon-fetch.yml`, runs `39456370525`,
`39456683043`, `39456904343`, `39457134662`; target files `scripts/recon/co-permits-round{1..4}.json`).
- **Boulder County Accela** (`maps.bouldercounty.org/arcgis/rest/services/PLANNING/OP_Accela_Point/MapServer/0`):
  the county's own server, point geometry, 272,399 rows, `SERV_PROV_CODE` = BOCO on all of them,
  per-record `Link` to `boco.org/CapDetail`. **Not wired:** (1) **STALLED** — the newest
  `ApplicationDate` is 2026-05-04 (epoch 1777852801000), 5½ months old, although
  `created_date` on the rows is 2026-10-19, so the layer is republished nightly without new
  applications; (2) 291 distinct `ApplicationStatus` values, many internal codes (`BLOT`,
  `BLOTNOT`, `PAC Held`, `TDC Closed`, `IRFA`) and 66,534 null, so it cannot be mapped verbatim
  without a founder call; (3) the 47 `Module × Type` pairs mix Building with PublicHealth septic,
  Code enforcement, Licensing and AirQuality. Revisit if a newer `ApplicationDate` appears.
- **`PLANNING/LONGMONT_Permits`** on the same server is the county line (polyline, 18 rows,
  layer `BOCO.POLITICAL.COUNTY_LINE`), not permits.
- **Arvada `ArvadaPermits`** (`services.arcgis.com/pmcEyn9tLWCoX7Dm`): a 2012 personal test item
  (owner `anku6061`, world extent, 76 rows), not a city source.
- **Lakewood**: own server `maps.lakewoodco.gov/server` CW folder holds base layers only
  (CommDev_Data = address/parcel/zoning/hazard layers fed to CentralSquare). The city org's
  `DevelopmentHighlightsDashboardView` is a hand-kept dashboard (579 points, free-text
  `ProjectStatus` such as `Completed 2019`, business openings), not a permit ledger.
- **Castle Rock / Parker / Golden / Jefferson County**: AGO searches return MS4 stormwater,
  special-district, habitat and Aurora zoning layers only; `gis.crgov.com` 404,
  `gis.jeffco.us` 404, `apps.douglas.co.us` 502 / 404, Hub DCAT feeds for Arvada, Jeffco and
  Lakewood 404. Douglas's own `geopendata` BuildingPermits layer is titled "2014 to 2016".
  **`candidates_exhausted` on ArcGIS for these jurisdictions**; their permits sit in
  eTRAKiT / CentralSquare lookup portals with no public API.

### Colorado pre-launch pass, 2026-10-21: Douglas County wired; city orgs re-probed (pg_net)
- **WIRED: `douglas-county-co-permits`** (#2125). This is the county's own `All_Permits_View` table
  (286,337 rows, newest 2026-10-18), found in the county DCAT catalog after `apps.douglas.co.us`
  returned 502. Its point is publisher text in `LOCATION`, read by the new opt-in `latlng_text_col`.
  It covers unincorporated Douglas only.
- **City ArcGIS Online orgs were found by `urlKey`** (`<key>.maps.arcgis.com/sharing/rest/portals/self`;
  only real orgs return an `id`): Lakewood CO `PFikmPaTMlt2KX1O` (`lakewoodco`), Parker
  `gJ4Ua6egqE4IMu3C` (`parkerco`), Lone Tree `M6RDkiPo9JtEo7N6` (`cityoflonetree`). Searches scoped to
  each org (`orgid:`, terms permit / development / construction) found no permit ledger:
  - **Parker `Dev_Review_to_Web_Service/0` "Active Development":** 160 points, fields TOOLTIP / STATUS
    only, no date column, `lastEditDate` 2025-04-02. **Not wired:** stale, and with no date it cannot
    be windowed.
  - **Lone Tree `daily_permit_inspections_view`:** the day's inspection schedule (permit number,
    address, inspection type, inspector name, today's date). It has no geometry and is not a permit
    ledger, and it names staff. **Not wired.** The city's CivicData export (`generic_vrecord_17376`)
    answers a Cloudflare block to pg_net (not worked around); per search results it was last updated
    2025-06-30.
  - **Lakewood:** only the reinvestment-district, business-directory and `ED_DevelopmentHighlights`
    layers, which are hand-kept, as recorded 2026-10-20. Unchanged.
- The `urlKey` guesses `lovgov`, `cityofloveland`, `loveland`, `arvada`, `cityofarvada`, `cityofgolden`,
  `golden`, `crgov`, `castlerock`, `townofcastlerock`, `parkeronline` and `townofparker` returned the
  generic portal (no org), so Loveland, Arvada, Golden and Castle Rock still have no public org found.

---

## 2026-07-15 — FIVE-STATE DISCOVERY PASS (MI / WA / IL / MN / MA) — RECON ONLY, NOTHING WIRED

Reconnaissance for the "which state to populate next" decision. Method: 41 recon targets
(Socrata catalogs, ArcGIS Hub DCAT feeds, county ArcGIS roots, CKAN portals, 3 known-candidate
socrata resources) run through the source-monitor's fail-closed gate in `--dry-run` on a GitHub
runner (run 29380144863, branch-only target set — NOT added to the nightly monitor), plus
targeted pg_net receipts on the two headline datasets. 222 findings, 131 flagged, 0 auto-wired
(dry-run; the gate requires human column-maps regardless). Every wire decision below still
requires a human pass — this section is the evidence base, not a wiring change.

### Verified-live structured candidates (receipts; NOT wired)
- **Seattle — Building Permits** (Socrata `data.seattle.gov/76t5-zqzr`): max issueddate
  **2026-07-11**, native `originalzip` (receipt row: 98199), `statuscurrent` ("Completed"),
  `permitclass` ("Single Family/Duplex"), latitude/longitude. Existing socrata connector +
  human column-map. Companion **Land Use Permits `ht3q-kdvx`** (found by catalog walk; the old
  `uyyd-8gak` id is DEAD — views API 404). Lift: 47 modeled Seattle ZIPs.
- **Chicago — Building Permits** (Socrata `data.cityofchicago.org/ydr8-5enu`): max issue_date
  **2026-07-13**, latitude/longitude + street_number/street_name; `permit_status` sparse;
  permit types include noise (receipt sample: "PERMIT - SIGNS") → type filter at source.
  **No ZIP column** → needs a socrata-side spatial ZIP scope (within_circle mirror of the
  arcgis `spatial_zip_radius_mi`) or geocode volume. Lift: 84 modeled Chicago ZIPs.
- **Minneapolis — CCS Permits** (ArcGIS Hub `opendata.minneapolismn.gov` → CCS Permits layer):
  **fresh, newest 2026-07-13** (monitor freshness probe), point layer, no address/ZIP columns →
  exactly the Denver `spatial_zip_radius_mi` pattern. Lift: 42 modeled Minneapolis ZIPs.
- **Detroit — Building / Trades / Demolition Permits + Plan Reviews** (ArcGIS Hub
  `data.detroitmi.gov`): point layers with `address`, `submitted_date`/`issued_date`,
  `permit_type`, `zip_code` (native), council_district. Flagged only because the lexicon lacks
  the `issued_date` spelling — human column-map trivially resolves. **Freshness NOT yet
  verified** (probe blocked on the date column) — verify max(issued_date) before any wire.
  Lift: 31 modeled Detroit ZIPs.
- **Cambridge MA — 10 permit datasets** (Socrata `data.cambridgema.gov`): Building Permits
  New Construction `9qm7-wbdc` / Addition-Alteration `qu2z-8suj` / Demolition `kcfi-ackv` etc.,
  all updated **2026-07-13** (daily), `full_address` + latitude/longitude + `status` +
  issue_date. Human column-map only. Lift: 6 modeled Cambridge ZIPs.
- **Bellevue WA — "Bellevue Permits (Pending, Ready to Issue, Issued, Open)"** (ArcGIS Hub
  `data.bellevuewa.gov`, layer on services1.arcgis.com — probe skipped this pass only because
  services1 wasn't on the recon allowlist): named-status permit layer, strong candidate,
  needs the follow-up probe. Lift: 7 modeled Bellevue ZIPs.
- **Pierce County WA — "Permits Pierce County"** (ArcGIS Hub `gisdata-piercecowa`): point
  layer, **no status column** → San Antonio-style dataset-level-status judgment call. Lift:
  subset of 65 Pierce ZIPs (county-issued/unincorporated; bound unknown).
- **Worcester MA — Building/Electrical/Plumbing/Gas/Mechanical Permits** (ArcGIS Hub
  `opendata.worcesterma.gov`): geometry "(none)" = TABLES → Boulder-style geocode path;
  fields/freshness not yet probed. Lift: 15 modeled Worcester ZIPs if usable.
- **DuPage County IL — "Address Points Under Development"** (gis.dupageco.org): point layer
  with MUNICIPALITY + ZIPCODE but no date column, and it records address creation, not permit
  cases — borderline semantics; needs a human judgment before any wire.
- **Boston — "Approved Building Permits"** (CKAN `data.boston.gov`): live and excellent data,
  BUT (a) generic connectors handle ArcGIS + Socrata only (CKAN connector = new code) and
  (b) only **1 modeled Suffolk ZIP** (02212, a P.O. block) — near-zero lift today.

### Rejected / dead / wrong-shape (receipts — do not re-derive)
- **St. Paul MN**: `information.stpaul.gov` Socrata catalog API 404 ("Cannot GET
  /api/catalog/v1") — the domain no longer serves a Socrata catalog. St. Paul open data has
  moved/retired; no first-party permit feed found this pass.
- **Ramsey County MN**: catalog reachable, **0 first-party** q=permit datasets (2 federated
  hits ignored — the Plano trap).
- **MN Geospatial Commons** (`gisdata.mn.gov`): CKAN API path differs from standard
  (`/api/3/action/package_search` → non-success 200) — statewide commons carries aggregate/
  reference layers anyway; not a per-permit source.
- **Rochester MN / Dakota County MN**: `data.rochestermn.gov` ENOTFOUND; `gis.co.dakota.mn.us`
  returns non-JSON 200 (not an open ArcGIS REST root at that path).
- **Evanston IL**: `data.cityofevanston.org` Socrata catalog 404 — portal retired.
- **Naperville IL**: `data.naperville.il.us` Socrata catalog 404 — portal retired.
- **Cook County IL Socrata**: permit-pattern datasets are Assessor/asbestos/solid-waste/rock-
  crusher (county regulatory, no lat/lng/date shape) — no municipal building-permit records
  (suburban permitting is per-municipality; Cook does not publish it).
- **Chicago Socrata (non-building)**: Transportation/CDPH/parking/park-event permit datasets —
  wrong domain (street use, environmental, events), not development.
- **Rockford IL**: `data-rockford.opendata.arcgis.com` — no Hub domain record (404).
- **Champaign IL / Will County IL**: guessed ArcGIS roots 404 (no public REST root at
  `gisportal.champaignil.gov` / `gis.willcountyillinois.com`). **Kane County IL**: ENOTFOUND.
- **Lake County IL**: Hub live but permit-pattern hits are township ZONING polygons/UDO docs —
  no case/permit records.
- **Grand Rapids MI**: Hub live (`grdata-grandrapids`) but the only permit/planning-pattern
  layer is "Planning - Historic Landmarks" — **no permit/case layers published**.
- **Ann Arbor MI**: `data.a2gov.org` DCAT 404 (page exists, no DCAT feed at the Hub path).
- **Oakland County MI**: `gisservices.oakgov.com` root live but planning/land-use hits are
  POLYGON base-maps (Composite Master Plan, Current Land Use, Development Authority districts)
  — no permit records. **Macomb / Kent County MI**: ArcGIS roots 404. **Lansing MI**:
  `data.lansingmi.gov` ENOTFOUND.
- **King County WA Socrata**: 2 first-party q=permit datasets, neither a development-permit
  shape. **King County GIS Hub**: polygons + "Industrial Waste Permits" (enrichment-class, not
  development). Unincorporated-King permit records not found this pass.
- **Tacoma WA**: `geohub.cityoftacoma.org` DCAT path returns non-JSON 200 — Hub exists but the
  standard feed path is wrong; needs a follow-up with the correct DCAT/search path.
- **Bellingham WA**: `data.cob.org` same non-JSON-200 class. **Everett WA**: Hub domain 404.
- **Spokane city/county WA**: guessed roots ENOTFOUND (`gis.spokanecity.org`,
  `gis.spokanecounty.org`). **Clark County WA**: `gis.clark.wa.gov` root 404.
  **Snohomish County WA**: `gis.snoco.org` root 404. **Vancouver WA**:
  `data.cityofvancouver.us` ENOTFOUND. (All are URL-guess failures, not proof the counties
  publish nothing — a second pass with correct portal URLs is warranted before final "no".)
- **Somerville MA**: `Permits (vxgw-vmky)` frozen 2023-05-16; `Applications for Permits and
  Licenses (nneb-s3f7)` fresh 2026-07-14 but **no address / lat/lng / ZIP columns** —
  application ledger, ungeolocatable → unusable under v18 (no fabricated placement).
- **Springfield MA**: no first-party open-data catalog found (guessed Hub domain 404).
- **Minneapolis (non-CCS)**: planning/zoning layers are POLYGON base-maps; "Honey Bee Permits
  2017" is stale/irrelevant.

---

## 2026-07-15 — WASHINGTON WIRE PASS (founder-approved open of WA)

Six first-party feeds live-verified via pg_net (statuses/types VERBATIM via
returnDistinctValues — never groupBy alone) and registered. New ADDITIVE connector option:
**socrata `extra_where`** (twin of the arcgis one; ANDed into `$where`; offline unit-tested)
so noise types drop AT SOURCE on Socrata datasets too.

### Wired (receipts in each entry's `_receipts`)
- **seattle-building-permits** (Socrata 76t5-zqzr): fresh 2026-07-11; native originalzip;
  24 statuses/7 classes verbatim; per-record LinkToRecord url; ECA-exemption + Roof noise
  dropped at source; 365d window (98103 = 12,981 all-time rows).
- **seattle-land-use-permits** (Socrata ht3q-kdvx): fresh 2026-07-13; 19 statuses verbatim;
  Master Use Permit + Early Design Guidance; per-record link. Replaces the DEAD uyyd-8gak.
- **bellevue-permits** (AGO services1/EYzEZbDhXZjURPbP): fresh 2026-07-13, daily ~6AM refresh;
  native ZIPCODE; 25 statuses verbatim (one with source trailing whitespace — connector trims);
  35-code PERMITTYPE whitelist at source (descriptions carry trailing-space variants; codes
  don't); 365d window (98004 = 27,744 all-time).
- **tacoma-accela-permits** (AGO services3/SCwJH1pD8WSn5T5y): fresh 2026-07-13; native zip;
  80 Accela statuses verbatim; permit_type whitelist Building/Land Use/Site; per-record
  Accela link; 365d window (98402 = 8,359 all-time).
- **pierce-county-pals-permits** (AGO services2/1UvBaQ5y1ubjUPmd): fresh 2026-07-09; 18
  statuses + ~250 types verbatim, 53-type development whitelist at source; per-record PALS
  link; NO ZIP column → spatial_zip_radius_mi 3 (own XY points, wkid 2927 → outSR 4326).
- **clark-county-active-dev-permits** (gis.clark.wa.gov/**arcgisfed**/): ACTIVE land-use
  cases, max Received 2026-05-22; 6 statuses + 4 types verbatim; per-record PublicNoticeURL;
  spatial ZIP scoping. **The recon "dead" was a wrong-URL guess** — /arcgis/ and /gisserver/
  404 but /arcgisfed/ serves; found via org-scoped AGO search.

### Corrected-URL retry results — rejections with receipts (do not re-derive)
- **STANDING ANSWER: `<org>.maps.arcgis.com/sharing/rest/search` WITHOUT `orgid:` searches ALL
  of ArcGIS Online** — an unscoped q=permits returned Calgary, ON/AB lookalikes. Always scope
  `q=… orgid:<orgId>` (orgId from `/sharing/rest/portals/self`).
- **Snohomish County**: org is live (43 hits) but "Active Permits" (fresh 2026-07-14) is a
  POLYGON parcel-join with only generalized GrpCategory/GrpStatus fields — no permit numbers,
  addresses, dates, or record URLs (the recon polygon class). "Issued_Permits"/"Points_LDA_D_Issued"
  frozen 2023-10. Nothing wireable without fabricating case identity.
- **King County (unincorporated)**: gismaps.kingcounty.gov root IS live (earlier guess wrong)
  but Accela folder is EMPTY and DLS/Planning folders carry district/zoning MapServers only —
  no permit-record layer published.
- **Spokane (city + county)**: no public AGO org found (cityofspokane/spokanecity portals/self
  → generic portal); data-spokanecity Hub domain = PRIVATE org (401). No first-party feed
  reachable this pass.
- **Vancouver / Everett**: Hub domains exist but orgs are PRIVATE (401 "private org id … not
  accessible").
- **Bellingham**: data.cob.org serves the city WordPress site — no open-data API.
- **Tacoma Socrata** (data.cityoftacoma.org): catalog probe returned empty/unreachable — the
  city's live path is the AGO org (wired above).

---

## 2026-07-15 — MINNESOTA WIRE PASS (founder-approved open of MN)

### Wired
- **minneapolis-ccs-permits** (AGO services.arcgis.com/afSMGVsC7QlRK1kZ CCS_Permits): fresh
  **2026-07-13** (max issueDate; item modified 2026-07-14); point layer, NO ZIP column and NO
  site-address column → the Denver `spatial_zip_radius_mi` pattern, zero new code; 10 statuses
  + 6 permitType values VERBATIM via returnDistinctValues; Mechanical/Plumbing trade noise
  dropped at source; 'Closed' EXCLUDED on purpose (ambiguous finaled-vs-administrative
  semantics — conservative, never fabricates a lifecycle); dataset_url record precision.

### Corrected-URL retry results — rejections with receipts (do not re-derive)
The four first-pass rejections were all URL-guess artifacts; the retries found the REAL
portals and produced substantive receipts. None yielded a wireable feed:
- **St. Paul**: live AGO org FOUND (`9meaaHE3uiba0zr8` "Saint Paul GIS" — the Socrata domain
  is retired). "Approved Building Permits" has the right shape (point, STATUS, ISSUEDATE,
  FOLDER_TYPE Building/Demolition whitelist-able) but is a **STALLED snapshot: max ISSUEDATE
  2025-06-30**, >12 months old (McKinney-class reject). "PAULIE" (item fresh 2026-07) is the
  city's ADDRESS REGISTRY (ADDRESSID/HOUSENUMBER/ZIP5), not permit records. Nothing else
  fresher in the org. Re-probe candidate for the nightly monitor: the ABP layer, in case the
  city resumes publishing.
- **Ramsey County**: live AGO org FOUND (`527XtFVf9JKOTqu5`) but an org-scoped permit search
  returns **0 permit feature services** (the Socrata catalog's 0-first-party receipt stands).
- **Rochester / Olmsted County**: no public AGO org at any tried alias
  (rochestermn / cityofrochester / olmstedcounty); data.rochestermn.gov DNS-dead. No
  first-party structured permit feed found.
- **Dakota County**: live AGO org FOUND (`CfhoRi2v351nuUH7`); "Building Permits (web layer)"
  = gis2.co.dakota.mn.us DCGIS MapServer/32 — an **assessor-style annual extract** (TAXPIN,
  PLAT, THEYEAR smallint, no status/type richness), **max THEYEAR = 2025** and year-granularity
  dates: wrong shape for a what's-changing tracker (v18: no structured status; no real dates).

---

## 2026-07-15 — ILLINOIS WIRE PASS, checkpoint A+B (founder-approved open of IL)

New ADDITIVE connector option — **socrata `spatial_zip_radius_mi` + `spatial_point_col`**
(mirror of the arcgis envelope option): datasets with NO ZIP column but a Socrata Point
column scope via `within_circle(<col>, centroid, radius_m)`; records keep their OWN
per-parcel points; fail-closed without a centroid/point column; offline unit-tested incl.
classic zip-column regression.

### Wired
- **chicago-building-permits** (Socrata data.cityofchicago.org ydr8-5enu): fresh
  **2026-07-13** (max issue_date); 11 types + 7 statuses VERBATIM; construction whitelist at
  source (NEW CONSTRUCTION / RENOVATION-ALTERATION / WRECKING-DEMOLITION / PORCH — the
  Express-program value uses an EN-DASH, captured verbatim); **323,651 NULL-status rows are
  skipped fail-closed** (blank-status rule, never bucketed); spatial scoping on the `location`
  Point column (live within_circle receipt: 8,414 in 3 mi of the Loop since 2025-07);
  365-day window; dataset_url precision (no per-record link column).

### IL checkpoint C — corrected-URL retry results (receipts — do not re-derive)
The retries found REAL portals behind every first-pass URL-guess failure; none wireable:
- **Rockford**: live AGO org (`Fh2bD9911cyi2gO2`) — org-scoped permit search returns **0
  permit feature services**.
- **Champaign**: live AGO org (`tpnvcOxxttZuMwYB`) — "Building_Permit_Data" (item 2019) is a
  MISLABELED subdivision-polygon layer containing **1 row**; "Zoning - Special Use Permits"
  is a zoning-district polygon base map. Nothing wireable.
- **Will County**: real GIS root found at **gis.willcogis.org** (the willcountyillinois.com
  guess was wrong) but it publishes **0 public services**.
- **Kane County**: live AGO org (`oRKmdBXD6EbdmVgJ`) — only adopt-a-highway routes and 2019
  bridge inspections; 0 permit layers.
- **DuPage County**: "Address Points Under Development" FIRM REJECT — an address-assignment
  registry (no date column, no permit status/type; it records address creation, not permit
  cases). The county publishes no permit-record layer on gis.dupageco.org.

---

## 2026-07-15 — MICHIGAN WIRE PASS, checkpoint A+B (founder-approved open of MI)

**Freshness-first verdict on the Detroit BSEED trio: FRESH — wire approved.** The founder's
gate was "verify recent issue dates before wiring; stale → monitor, don't wire." pg_net
max-stat receipts (2026-07-15): `bseed_building_permits` max issued_date **2026-07-14**,
`bseed_trades_permits` **2026-07-14**, `bseed_demolition_permits` **2026-07-10**.

**Why recon had flagged it (now fixed):** the recon note said "the lexicon lacks the
issued_date spelling" — the real gap was the TYPE, not the spelling: `issued_date` was in
the lexicon all along, but Detroit's date fields are **`esriFieldTypeDateOnly`** (the newer
ArcGIS temporal type, serialized as `"YYYY-MM-DD"` strings) and the monitor's field filter
recognized only `esriFieldTypeDate`, so the layers read as "no date column" and the
freshness probe blocked. `source-monitor.mjs` now recognizes both; `arcgisMaxDate` already
parses string dates (`Date.parse`), and the engine's `DATE '…'` recency literal was
live-verified against the DateOnly field (522 building permits city-wide since 2026-06-15).

### Wired (3 entries, one reversible registry entry each; receipts in `_receipts`)
All three: point layers on Detroit's AGO org (services2/qvkbeam7Wirps6zC), native `zip_code`
+ own `latitude`/`longitude` columns, `record_id` (Accela id) as case number, 365-day window
on `issued_date`, dataset-precision record_url (Hub item-id pages from the search API — the
guessed pretty slugs for trades/demolition do NOT resolve; item ids follow the Minneapolis
precedent). **None of the trio has a status column** — they are issuance ledgers (field doc:
"The permit is issued when the permit application is approved"), so this pass adds the
additive connector option **`status_const`**: a dataset-level status applied verbatim to
every row and bucketed through `status_to_bucket` like any live value, guarded by
`issued_date IS NOT NULL` in `extra_where` so the constant never outruns the data (offline
unit test: constant bucketing, unmapped-constant fail-closed, no-option regressions).
- **detroit-building-permits**: 16 permit_type values VERBATIM (returnDistinctValues); kept
  12 (New / New Revision / Addition / Add Addition Use / Add Additional Occupancy-Use /
  Alteration / Alter Revision / Foundation Only / Accessory-Utility Structure / Change of
  Occupancy-Use / Change of Use / Residential Rehab); dropped at source: Correct Violation,
  Fire Insurance Escrow, Fire Repair, Other. Receipt row 48226: BLD2026-00771 "Alteration"
  issued 2026-05-26 (13-story DTE GO Building).
- **detroit-trades-permits**: 7 permit_type values VERBATIM, **all kept — FOUNDER-SPECIFIED**
  (the requested trio explicitly includes Trades; note this differs from the trades-noise
  drop in WA/MN/IL — dropping the one registry entry restores cross-state comparability).
- **detroit-demolition-permits**: single-purpose demolition ledger; NO permit_type column →
  use_type stays unclassified (absent stays absent); title falls back work_description → address.

### MI checkpoint C — corrected-URL retries (2 bonus wires + 4 firm rejections)
The same second-pass that caught Tacoma/Clark (WA). Standing answer reconfirmed: unknown
`<guess>.maps.arcgis.com` subdomains return the GENERIC anonymous portal self (no org id) —
a 200 there is NOT an org; resolve orgs via the Hub domains API or item owners instead.
- **Ann Arbor — BONUS WIRE (`ann-arbor-energov-permits`)**: recon's "data.a2gov.org DCAT 404"
  was true but incomplete — the portal exists (non-Hub) and the city's real permit layer sits
  behind its "Public Permit Map" web map: `egPublicPermit` (Tyler EnerGov) on the org's
  utility.arcgis.com proxy. Fresh (max ISSUEDATE 2026-07-14), verbatim statuses
  Issued / Issued in Trakit, **per-record STREAMURL → stream.a2gov.org self-service
  (record-precision)**, Building types kept / trades dropped at source, spatial ZIP scoping.
  Org's `Development_Pipeline` rejected separately: 27 rows frozen at EditDate 2024-01.
- **"Oakland County" — BONUS WIRE, honestly scoped (`independence-twp-construction-permits`)**:
  the county org hosts no county-wide permit layer; the real find is Independence Township's
  Construction Activity deployment (10,020 rows, fresh 2026-07-09) whose extent bbox covers
  the township only (~Clarkston). Wired with the township named as the jurisdiction; public
  view NULLs Address (rows place by their own points, absent stays absent).
- **Grand Rapids — FIRM REJECT**: org-scoped search (org L81TiOwAPO1ZvU9b via the Hub domains
  API) shows NO building/development permit record layer — "Soil Erosion Permits" MapServer
  exposes only base/utility layers (Municipal Boundaries, Parcels, storm assets; 0 permit
  layers), "Temp Use Permits" is event permits, EPA_4_1/5_x are AGGREGATE BI counters.
- **Macomb County — FIRM REJECT**: gis.macombgov.org is live but serves no public ArcGIS REST
  (404 at /arcgis/rest/services); global AGO search has zero Macomb MI permit items.
- **Kent County — FIRM REJECT**: no public org; gis.accesskent.com does not resolve; every
  "Kent County" AGO permit hit is another state's Kent (DE/RI — the cross-state trap).
- **Lansing — FIRM REJECT**: data.lansingmi.gov and maps.lansingmi.gov both ENOTFOUND; AGO
  search yields only an MS4 stormwater StoryMap and a polling-places map.

---

## 2026-07-15 — MASSACHUSETTS WIRE PASS (founder-approved open of MA, incl. Boston)

Recon (read-only, founder-reviewed before wiring) covered the statewide portals + the four
metros. **No statewide per-record permit source exists**: MassGIS (org hGdibHYSPO59RG1h)
carries MassDEP environmental permits / land-use polygons / EDIP districts, not development
records; data.mass.gov is an ArcGIS Hub, not Socrata (catalog API 404).

### Wired (4 entries; receipts in each entry's `_receipts`)
- **cambridge-building-permits-new-construction / -addition-alteration /
  cambridge-demolition-permits** (Socrata data.cambridgema.gov 9qm7-wbdc / qu2z-8suj /
  kcfi-ackv): all fresh (daily refresh; New Construction max issue_date 2026-07-08).
  Statuses VERBATIM via SODA group-by: Active/Complete only. The `coordinates` column is a
  Socrata `point` → the IL spatial within_circle option scopes them (full_address embeds
  the ZIP but no zip column exists). Dataset-precision record_url.
- **boston-approved-building-permits** — the FIRST `ckan` entry, on the new ADDITIVE
  `sources/ckan.ts` connector (datastore_search_sql, LIMIT/OFFSET paging, same
  coverage-gate/fail-closed/anti-fabrication contract as socrata/arcgis; offline
  unit-tested incl. a bidirectional gate proof). Fresh TODAY (issued_date 2026-07-15T01:47).
  Native `zip` + own lat/lng. Statuses VERBATIM over all 656,762 rows: Open+Issued→approved,
  Closed→operating, Stop Work→exclude. FOUNDER WHITELIST: keep Erect/New Construction,
  Long Form/Alteration, Amendment to a Long Form, Foundation, Use of Premises; DROP Short
  Form Bldg Permit (189k minor jobs) + trades/CO noise. FOUNDER-ACCEPTED dataset-precision
  record_url (no per-row URL column; no verified portal URL pattern — v18 forbids guessing).
  Enabled by the founder-approved **Suffolk 35-ZIP expansion** (Boston/Chelsea/Revere/
  Winthrop `level=zip` pages under the existing suffolk-county-ma root; zipcodes v3.0.0).

### Rejected with receipts (do not re-derive)
- **Worcester — STALLED (the St. Paul class)**: Building_Permits (services1/j8dqo2DJE7mVUBU1)
  is a real 52,108-row ledger (statuses Complete/Active verbatim) but a geometry-less TABLE
  whose newest issuance is **2025-09-09** (10 months stale; verified by ordering on the
  string date column). Added to the nightly monitor's reprobe list — wire if it resumes.
  STANDING ANSWER: this hosted table returned count 0 for `LIKE '%2025%'` despite matching
  rows — LIKE counts on AGO hosted tables are unreliable; order-by-desc is the freshness probe.
- **Springfield**: no first-party source — no Hub domain record (data.springfield-ma.gov
  404), springfieldma.maps.arcgis.com is the generic anonymous portal, no MA-plausible AGO
  items ("Springfield" collides with MO/IL/OH).
- **Boston gisportal**: Permitting/Permits/MapServer → 404 "Service not found" (dead
  reference); the AGO org's own permit layers are street-access/moving-truck/food-truck/
  well only.
- **Somerville** (recon receipt, unchanged): vxgw-vmky frozen 2023-05-16; nneb-s3f7 fresh
  but no address/coords/ZIP — ungeolocatable under v18.
- **Cambridge noise companions**: Roof/Siding/Tent/Mechanical + the deprecated 1-2 Family
  set — dropped at source / not wired.

---

## 2026-07-15 — NEW YORK WIRE PASS (founder-approved four-state run, state 1 of 4)

**Key structural finding:** NY's modeled counties (Suffolk/Westchester/Erie/Nassau/Monroe/
Albany/Dutchess/Saratoga/Rockland/Putnam) did NOT include the five NYC boroughs — so the NYC
DOB feeds had zero page lift until the **five-borough expansion** (Boston precedent, §3
standing authority): migration `nyc_borough_zip_expansion` adds 5 county roots + 245
`level=zip` pages (zipcodes v3.0.0 standard ZIPs; **10470 excluded** — already live as
"Bronx (10470)" under Westchester via the Census crosswalk; one page per ZIP). NY: 519→764
ZIP pages.

### Wired (2 entries; receipts in `_receipts`)
- **nyc-dobnow-approved-permits** (Socrata rbx6-tga4): fresh same-day; native zip + lat/lng;
  Permit Issued/Signed-off verbatim; 21 work_types verbatim, 5 kept (General Construction,
  Structural, Foundation, Earth Work, Full Demolition), 16 noise types dropped at source.
- **nyc-dob-permit-issuance** (Socrata ipu4-2q9a, BIS legacy): still updates daily (legacy
  jobs keep issuing/renewing — complements DOB NOW, no dual-filing); ISSUED/RE-ISSUED/
  IN PROCESS/REVOKED verbatim (11,225 blanks drop fail-closed); NB/DM/AL/FO whitelist drops
  EW (1.79M equipment work), PL, EQ (fences/sheds/scaffolds), SG at source.
  ⚠️ **CORRECTION (2026-08-02): everything above describes the DATASET, and none of it
  reached a page.** This entry placed **zero** records from wiring until 2026-08-02 — its
  recency clause could not match a text MM/DD/YYYY column. The pass's "66,006 dev records"
  is therefore entirely `nyc-dobnow-approved-permits`. Full diagnosis and fix:
  "DEFECT: `nyc-dob-permit-issuance` HAS NEVER PLACED A RECORD" below.

### Rejected with receipts (do not re-derive)
- **Buffalo**: every catalog permit item is a filtered VIEW with restricted rows —
  `e48j-dfaz` ("All permits since 1/1/2018", updated same-day) returns **403 "Cannot read
  rows"**; a datasets-only catalog query returns zero public parents. Not wireable anonymously.
- **Syracuse — STALLED (the St. Paul/Worcester class)**: `Permit_Requests` (services6/
  bdPqSfflsdgFRVVM) is the right shape (47,902 points, Permit_Number/Full_Address/Issue_Date/
  Permit_Type/LAT/LONG) but newest Issue_Date = **2025-08-16** (11 months). Added to the
  nightly reprobe list; its "Building Permits (2013-2019)" companion is stale by name.
- **Rochester**: org (yoz1ZtATTCokO9nU, DataROC) has no permit-record layer; "Demolitions
  Open Data" requires a token (499) — not public.
- **Albany**: no Socrata catalog at data.albanyny.gov (404); the only Albany permits data is
  the state portal's "City of Albany Building Permits Issued 2009-2013" (frozen).
- **NY State (data.ny.gov)**: no per-record building/development permit source — code-report
  aggregates, highway work permits, SPDES facility lists only.
- **Yonkers / Westchester / Nassau / Suffolk County NY**: no Hub domain records (all 404) and
  no first-party permit portals found this pass.

---

## 2026-07-16 — CA / AZ / MD RECON PASS (runner-based probes during the Supabase outage)

The database was down all night (no pg_net), so this recon ran on GitHub runners:
the source-monitor dry-run sweep (31 new discovery targets) + the new `recon-fetch.yml`
(8 probe rounds, receipts printed into job logs — the sandbox cannot reach the artifact
blob store). Every verdict below carries a live receipt from runs 29468575646 /
29468850713 and recon-fetch rounds 1–8 (2026-07-16 03:16–03:42 UTC). NOTHING is wired
yet — wiring, deploy, and the three state batches run when the DB returns (centroid
staging + seed docs are pre-built: docs/{california,arizona,maryland}-development-reports-seed.sql).

### CALIFORNIA (modeled: San Diego, Orange, Santa Clara, Alameda, Contra Costa, Sonoma, Ventura, San Mateo, SLO, Marin)

**Wire candidates (each needs one small, additive piece — none pure-data tonight):**
- **san-diego approvals (CSV, city portal)** — `seshat.datasd.org/development_permits/approvals_issued_*.csv`,
  portal page says "Updated Jul 15, 2026"; per-record APPROVAL_TYPE / APPROVAL_STATUS ("Issued") /
  APPROVAL_ISSUE_DATE / GIS_LATITUDE/LONGITUDE / GIS_ADDRESS / DU counts. NEEDS: a `sources/csv.ts`
  connector + a caching strategy — the issued-2026 file alone is **14.9 MB**, so per-ZIP runtime
  fetches are out; fetch-once-per-refresh (staged or memoized) is the design. Biggest CA county
  (115 modeled ZIPs) — highest-value CA item.
- **anaheim-land-use-cases (ArcGIS table)** — `services3.arcgis.com/hPs600I3X0RTaaaq/.../Open_Data_Land_Use_Permits/FeatureServer/0`,
  fresh (newest Application_Received 2026/06/30, PAZ2026-00384); real planning lifecycle statuses
  (Received / In Review / Hearing Scheduled / Approved / Adopted / Denied / Withdrawn / Void / Revoked);
  types Planning and Zoning / Development Project / CEQA / Advanced Planning. ZIP embedded in
  `Location_Primary_Address` → `zip_where_template: "Location_Primary_Address LIKE '%{zip}%'"`.
  CAVEAT to check at wire time: ALL dates are strings ("2026/06/30") — recency must go through
  `extra_where` string compare (zero-padded yyyy/mm/dd sorts correctly) and the connector's date
  parsing must not fabricate/drop.
- **sonoma-county planning (m689-iiuu) + construction (88ms-k5e7) Socrata** — both updated 2026-07-15,
  clean statuses (construction: Issued 9,174 / Finaled 15,129 / Denied / Expired; planning: Active /
  Approved / Denied lifecycle), types incl. Building Permit With/No Plan Check, Demolition, Grading.
  BUT rows carry bare street addresses (no city), NO zip column, NO coords → cannot scope the query
  at source and cannot geocode reliably. FLAG: needs a fetch-all+geocode mode no connector has.
- **san-jose (CKAN)** — datastore alive (correct RESOURCE id 761b7ae8…; `fd9ceb0c…` is the PACKAGE id —
  standing answer: CKAN package_show's top-level id is NOT the datastore relation). But the
  active-building-permits ledger has NO address/zip column, `gx_location` is blank text, and ISSUEDATE
  is text "4/10/2018 12:00:00 AM" (m/d/yyyy — unsortable). `planningpermits30.csv` (30-day window,
  small) is the viable object → same `sources/csv.ts` bucket as San Diego.

**Rejected with receipts (do not re-derive):**
- Oakland Socrata: only Residential Parking Permit Zones, rowsUpdatedAt 2019-09-03 (stale).
- Alameda County data.acgov.org: catalog HTTP 404 (domain dead).
- San Mateo data.smcgov.org: catalog reachable, 0 first-party q=permit datasets (3 federated ignored — Plano trap).
- Marin data.marincounty.org: HTTP 200 non-JSON (not a Socrata catalog).
- San Diego County gis-public root: 61 services, none permit-pattern. Orange County ocgis.com root: 67 services, none.
- Sunnyvale: no Hub domain (data-sunnyvale 404; data.sunnyvale.ca.gov connect-timeout).
- Contra Costa gis.cccounty.us: polygon zoning layers only. Ventura maps.ventura.org: polygon land-use +
  Communication Facilities stale (newest 2025-01-10). SLO hub: polygon planning layers + a 1965-wells inventory table.
- San Diego city data.json + seshat /api: 404 / AccessDenied — the portal is a static site; CSVs are the interface.

### ARIZONA (modeled: Maricopa, Pima, Navajo, Pinal, Yavapai, Coconino, Mohave, Cochise, Yuma, Santa Cruz)

**Wire-ready:**
- **mesa-building-permits (Socrata dzpk-hxfb)** — updated 2026-07-15 (sample: PMT26-12214, new SFR
  in Hawes Crossing, status_date 2026-07-10); statuses enumerated live (Issued 25,387 / Finaled 82,767 /
  Approved / C of O Issued / C of C Issued / In Review / Under Review / Fees Due …); `type_of_work`
  vocab captured (keep Commercial/Industrial Projects, Com (PJT)/(MFR) project types, Additions,
  Multi-Family Residential, Single Family, Demolition types, ADUs, Renovations/Remodels; DROP
  Electrical/Plumbing/Mechanical/Fire Alarms/Fire Sprinklers at source); GeoJSON `location` point +
  `latitude`/`longitude`, NO zip column → the IL/Cambridge `spatial_zip_radius_mi` + `spatial_point_col`
  pattern, zero new code.

**Candidates:**
- **scottsdale-building-permits (MapServer/12, OpenData_Tabular)** — hosted TABLE, fresh (newest
  IssueDate 2026-07-10, #324234), statuses ACTIVE / FINALLED / PENDING / EXPIRED / WITHDRAWN / REFUND /
  ON HOLD / null (fail-closed handles null), `PermitType`, per-record `Latitude`/`Longitude` COLUMNS but
  NO zip and no geometry → needs a small additive arcgis option (attribute-bbox where on lat/lng columns,
  the Detroit-tables cousin). /13 Cases + /15 Certificates of Occupancy same shape.
- Maricopa County GIO/PermitHistory Permit History (Point): fresh 2026-07-15 but NO status column
  (CaseType/WorkClass/ApplicationDate case-queue) — no status_const semantic fits an application queue; flagged.

**Rejected with receipts:**
- Phoenix CKAN "Phoenix, AZ Building Permit Data": a HUD SOCDS **aggregate export** — org "External Data",
  author U.S. HUD, last_modified 2023-03-24, size 1,034 bytes. Not first-party, not per-record, stale.
  (Phoenix has NO first-party per-record permit dataset on its portal — q=building permit returns only this.)
- Tempe data.tempe.gov / Gilbert data.gilbertaz.gov: Socrata catalogs 404 (dead domains).
- Chandler data.chandlerpd.com DCAT: 404. Pima County gis.pima.gov + gismaps variants: 404.
- Tucson hub: zoning/subdivision/rezoning POLYGONS only, no permit records.

### MARYLAND (modeled: Baltimore County, Montgomery, Anne Arundel, Frederick, Charles, Howard, Harford, Baltimore city, Calvert)

**Wire-ready:**
- **montgomery-county residential (m88u-pqki) / commercial (i26v-w6bd) / demolition (b6ht-fw3x)** —
  `max(issueddate)` = 2026-07-14 (res + com, live receipts); statuses exactly {Open, Issued, Finaled,
  Stop Work} (+ Completed on demolition) → Open→proposed, Issued→approved, Finaled/Completed→operating,
  Stop Work→exclude; native `zip`; nested Socrata `location.latitude/longitude` point (wire-time note:
  readCol is flat-only today — either a dot-path readCol enhancement (additive) or location-type point
  parsing); `worktype` vocab captured (keep CONSTRUCT / ADD / ALTER / BUILD FOUNDATION / DEMOLISH /
  COMMERCIAL CHANGE OF USE; drop RESTORE AND / OR REPAIR re-roofs, INSTALL, REPLACE at source).
  Mechanical/Electrical/Fence/Sign datasets exist and are DROPPED as trades/noise (WA/MN/IL precedent).
- **baltimore-county-permits (bcgisdata …/DevelopmentManagement/ActiveDevelopment/MapServer/4)** —
  POINT geometry, native `ZIP`, newest ISSDATE 2026-07-14 (C25-01091); statuses {ISSUE, OPEN, CLOSED,
  EXPIRED, CANCELLED, BL-EXPIRED} → ISSUE→approved, OPEN→proposed, CLOSED→operating, rest excluded;
  DESCRIPTION_TYPE vocab captured (keep New Structure/Shell, New Dwelling, Addition, Alteration,
  Alteration/Addition, Razing, Grading, Foundation Only; drop Fence/Deck/Pool/Solar/Sign/Sprinkler/
  Tanks/Tents/Antennas noise). Hub layers /5 Electrical /8 U&O = trades/occupancy, dropped.

**Candidate (founder call):**
- **baltimore-city Housing and Building Permits 2019–Present**
  (`baltegis.baltimorecity.gov/mapping/rest/services/Housing/DHCD_Open_Baltimore_Datasets/FeatureServer/3`) —
  POINT layer, hub-modified nightly (2026-07-16T00:05), but newest IssuedDate = 2026-05-06 (~2-month
  issuance lag) and it is an issuance ledger with NO status and NO work-type column (only free-text
  Description + IsPermitModification). Wireable via status_const 'Issued' + IssuedDate IS NOT NULL +
  spatial scoping — but with no type column the minor-repair noise cannot be dropped at source
  (sample: "Repair one damaged rafter"). DECISION NEEDED: include-all vs skip (Boston precedent dropped
  Short Form minor jobs; here there is no column to do it with).

**Rejected with receipts:**
- Howard County kvz2-j5cj: STALLED — newest rows Nov 2025, rowsUpdatedAt 2025-12-04; also no
  status/point columns. → added to the nightly reprobe list.
- Anne Arundel gis.aacounty.org: Development Policy Area / land-use-plan POLYGONS only.
- Frederick / Harford: no ArcGIS Hub domains found (guessed hub hostnames 404).
- Baltimore city Socrata (data.baltimorecity.gov catalog): dead — the city moved to ArcGIS Hub (probed above).

### New standing answers from this pass
- **The recon-fetch pattern**: when the DB (pg_net) is down, recon runs on a GitHub runner —
  `recon-fetch.yml` + committed `scripts/recon/roundN.json`; receipts print into the job log
  (`----- BEGIN <id> -----` blocks) because the sandbox cannot reach the artifact blob store.
- **CKAN ids**: `package_show`'s top-level `id` is the PACKAGE id; the datastore relation is
  `resources[].resource_id`/`id` INSIDE the resources array — querying the package id yields
  "relation does not exist" even when `datastore_active: true`.
- **ArcGIS Hub DCAT hosts**: dataset distributions frequently live on a DIFFERENT host than the hub
  (bcgisdata.…, baltegis.…, maps.scottsdaleaz.gov, gis.anaheim.net, gis.slocounty.ca.gov,
  gis.tucsonaz.gov) — pin those hosts in the target allowlist or every candidate is skipped.

---

## 2026-08-23 — CA-METRO + SOCRATA SWEEP: 0 wired, and four traps worth more than the probes

Working the standing directive to dev-back the 3,332 facilities-floor pages, largest block first
(CA's 7 metro counties = 337 of CA's 360). **Nothing wireable found this pass.** The four failure
modes below each cost a probe and each would have cost a bad wire.

**1. `Sonoma County Construction Permits` (Socrata `88ms-k5e7`) — REJECTED ON STALENESS, and the
CATALOG SAID IT WAS FRESH.** The Socrata discovery API reported `updatedAt = 2026-08-23` (the day
of the probe). The data does not agree:

```
count            26,082
max(started)     2025-05-30
max(issued)      2025-05-30      ← ~15 months stale
```

⚠️ **STANDING ANSWER: a Socrata catalog `updatedAt` is a metadata-touch timestamp, not data
recency. Always `max()` the actual date column before believing a portal.** Same class as the AGO
item `modified` field. Everything else about this dataset was good — `application_type` enumerated
to **exactly 26,082** across 12 self-describing values, `status` 26+ verbatim values, `file_number`,
real ISO `started`/`issued` — which is precisely why the freshness gate has to come first.

⚠️ **Second trap in the same dataset: `address` was ABSENT FROM THE SAMPLED ROWS but PRESENT IN THE
SCHEMA.** Socrata omits null fields per row, so a 2-row sample is not a column list. Read
`/api/views/<id>.json`. (Had I trusted the sample I would have rejected it for the wrong reason —
the CA wire pass's older Sonoma rejection, "no city/ZIP/coords", is itself too strong: there is an
`address` column, populated on 19,737 of 26,082.)

**2. `data.oxnard.org` — the catalog entry is a GHOST.** Listed in the Socrata catalog as
`vmzx-48vx Building Permits`, but the domain now serves an **OpenGov budget portal**: the Socrata
resource path returns HTML (`OpenGov – Oxnard Finance and Budget Visualization`), not JSON.
**A Socrata catalog hit is not proof the domain still serves Socrata.** Ventura's 34 pages stay dark.

**3. `data.nola.gov` Building Permits — real, but ZERO YIELD.** A genuine Socrata dataset with
`the_geom` Point coordinates, `address`, `permittype`, `landuse` (35,720 rows). It would lift
**nothing**: LA's dark parishes are **Caddo 25, St. Tammany 18, Calcasieu 18, Lafayette 16,
Livingston 16, Bossier 12, Jefferson 11, Ascension 7, East Baton Rouge 4** — and **Orleans is
already fully lit (0 dark of 21 modelled rows)**. This is the Harris County shape in reverse:
a correctly-wired source with no dark page to land on. (It is also ~9 months stale,
`max(issuedate)` 2024-12-05.) **Check the target county's dark count BEFORE probing its source.**

**4. Sonoma's AGO `District_N_Building_Permits_WFL1` — NOT FIRST-PARTY.** 4,270 point records under
`@DylanA.src`, and one of its six fields is literally **`Sheet1__Project_Number`** — a spreadsheet
published to ArcGIS Online by a personal account, not the county's system of record. Permit Sonoma's
own `PRMDPublic` folder carries only basemaps, city limits and fire boundaries. **A `WFL1` suffix
plus a `Sheet1__` column name is the signature of an uploaded spreadsheet.**

**Also cleared with no hit:** Oakland (`data.oaklandca.gov` — parking permits and food vending only),
Berkeley, San Mateo County (`data.smcgov.org`) — no building-permit datasets on their Socrata
portals. Orange County CA and Contra Costa returned no permit services under AGO search.

⚠️ **Operational note: the Socrata discovery API 404s the ENTIRE multi-domain query if any one
`domains=` entry is unknown** (`{"error":"Domain not found: …"}`). Probe domains singly, or verify
each first — a batch that silently fails on one bad name looks like "no results anywhere".

---

## 2026-08-23 — OREGON STATEWIDE: REJECTED. ODOT publishes only Region 1

**Nothing wired.** OR carries **147 dark ZIP pages** and was the largest block in the
county-scoped-only cohort. Portland is already wired (`portland-building-permits`), which is why
Multnomah is 29/34 lit; the dark pages are everywhere else — Lane 37, Clackamas 19, Washington 19,
Marion 19, Jackson 18, Yamhill 12, Benton 9, Deschutes 6, Multnomah 5, Hood River 3.

**There is no statewide ODOT project layer to wire.** Four avenues, all closed:

| probe | result |
|---|---|
| `owner:daniel.warren_ODOT` (ODOT's AGO account) | **Region 1 ONLY** — `ODOT_Region1_100_Percent_Projects`, `ODOT_Region1_Ops_150_Percent_CountyWide`, `ODOT_Region1_ARTS`, `Region_1_DRAFT_21_24_STIP_Projects_v2`. Region 1 is the Portland metro, already covered. |
| `gis.odot.state.or.us/arcgis/rest/services` | **HTTP 500**; `/arcgis1006/` **times out at 25 s**; `/transgisportal/` **404** |
| `ODOT_Traffic_Construction` (23,120 rows) | **REJECTED — traveler information, not development.** It is `TripCheck_Construction_Data_Upload`: `eventTypeName`, `eventSubTypeName`, `incidentId`, `delayInfo`, `incidentDirection`, `odotSeverityDescript`. Road closures and incidents, which would flood pages with transient non-development content. |
| State-of-Oregon AGO org `uUvqNMGPm7axC2dD` | ~90 services with "project" in the name, but they are a multi-agency grab-bag (ODFW, OWRD, Business Oregon, drinking water, lidar, herbicide). The three closest: **`2024_2027_STIP_Project_Points_ATNI_redone` = 109 records and ATNI-FILTERED** (its own `ATNIBike`/`ATNIPed` fields show it is a tribal-consultation bike/ped subset, not the STIP); **`2024_2027_Pavement_projects_125` = 31 records**; **`Oregon_Projects_and_Developments_Approved` = 8 records** and actually energy-facility siting (`cap_kw`, `rotor_dia`, `hub_hgt`, `slrplnt_tp`). |

⚠️ **"ODOT" IS SHARED BY OREGON, OHIO AND OKLAHOMA.** A plain `q=ODOT` search returns
`msherron_ohiodot` and `wchen1_ohiodot` items (`District 9 Construction Overlaps`,
`Ellis_lines_Central_Ohio`) alongside Oregon's. Same class as the Kent DE/RI trap — **scope by
owner or orgid, never by the abbreviation.**

⚠️ **The org host `services.arcgis.com/uUvqNMGPm7axC2dD` is the STATE OF OREGON's shared org, not
ODOT's own.** Finding an ODOT layer there does not make a layer statewide, and the Region 1 naming
is the tell.

**Next lane for OR is county/city, not statewide**: Lane (Eugene, 37 pages) is the largest single
target in the state, then Marion (Salem, 19), Clackamas 19, Washington 19, Jackson (Medford, 18).
Unprobed.

---

## 2026-08-23 — NORTH DAKOTA RECON: no statewide source exists; Bismarck is wireable but needs two rulings

**Nothing wired yet — two founder decisions below.** ND was the only state with zero registry
entries: **155 ZIP pages, 12 counties, 100 % dark**, every county at 100 %.

### NDDOT publishes NO project layer — statewide lane REJECTED for ND

| probe | result |
|---|---|
| `ndgishub.nd.gov/.../All_Transportation` | 200 — **reference only**: Airports, Railroads, Roads, Mile Markers, Scenic Byways. No projects. |
| AGO `owner:NDGISHDP-DOT` (NDDOT's own account) | **11 items, all reference layers** — boundaries, county roads, railroads, mile markers, NDDOT districts |
| AGO `"North Dakota" AND (STIP OR "construction projects" OR "highway projects")` | 9 hits, **none** an NDDOT project layer |
| `gis.dot.nd.gov` · `www.gis.nd.gov` · `apps.dot.nd.gov` · `maps.dot.nd.gov` | 404 / `Couldn't resolve host name` |

Unlike its neighbours SD and MT — both wired off published STIP layers — **NDDOT does not publish
its program as a feature service.** Do not re-probe the hostnames above; they are guesses that do
not resolve, and a guessed host that 404s is not evidence about the publisher (which is why the
AGO owner-scoped enumeration is the receipt that matters here).

### The city lane: `Building Permit Activity` (City of Bismarck) — VERIFIED, not wired

`https://services1.arcgis.com/XxHmL09eFqJWI0gE/arcgis/rest/services/Map1/FeatureServer/0`
(layer `BuildingPermitMain`, owner `BismarckGIS`).

- **20,933 rows · `esriGeometryPoint` · native `SITE_ZIP` populated on 20,909 (99.9 %)** — no
  spatial-radius approximation needed.
- **FRESH: `max(APPLIED)` = 2026-08-21, two days before measurement**; `min(APPLIED)` 2022-09-16.
  (`max(ISSUED)` is 2026-10-07 — ~6 weeks future-dated. Real, not a Contra-Costa-style `2099`
  sentinel, but worth a bogus-date guard if wired.)
- **Both vocabularies complete, each summing EXACTLY to 20,933**: `STATUS` 21 values (FINALED
  10,873 · ISSUED 7,408 · FINALED WITH CO 794 · RECEIVED 551 · CLOSED 271 · VOID 195 · WITHDRAWN
  177 · APPROVED 164 · UNDER REVIEW 135 · SUBMITTED 128 · HOLD 73 · PENDING 64 · FINALED WITH TEMP
  CO 56 · DENIED 21 · OPEN 7 · FEES DUE 6 · OUT OF JURISDICTION 4 · REVISE AND RESUBMIT 3 · EXPIRED
  1 · INCOMPLETE 1 · CANCELLED 1) and `PermitType` 44 values.
- `SITE_CITY` is **BISMARCK 20,932 + one blank** — city only, **not** the Bismarck-Mandan MPO. So it
  reaches **Burleigh County's 13 ZIP pages**, not Morton's 8. (`MPO Building Permits` is a separate,
  older item and was not evaluated.)

#### ⛔ DECISION 1 — the layer carries OWNER PII

`BuildingPermitMain` exposes **`OWNER_NAME`, `OWNER_FIRST`, `OWNER_LAST`, `OWNER_ADDR1/2`,
`OWNER_CITY`, `OWNER_STATE`, `OWNER_ZIP`, `OWNER_EMAIL`, `OWNER_PHONE`, `OWNER_CELL`, `OWNER_FAX`,
`OWNER_PAGER`**, plus `APPLICANT_NAME` and `CONTRACTOR_NAME` — personal contact details of private
individuals, on a residential permit ledger.

The city publishes it openly, but **republishing it on homesignal.net is a different act**, and
PII is an explicit §12 stop. It is technically avoidable — `column_map` selects fields and the
additive `out_fields` option restricts what is actually fetched, so no owner column need ever leave
the source — but the decision to wire a PII-bearing source at all is the founder's, not a session's.
**Recorded, not decided.**

#### ✅ WIRED 2026-08-23 — `bismarck-building-permits`, on the founder's "wire" with both calls
settled as recommended: `out_fields` locked to non-owner columns, and the WA/MN/IL drop-trades
default. See the entry + `test/bismarck-connector.test.mjs`.

Two things the existing suite caught that recon had not:

* **`HOLD` was bucketed `proposed` and the stalled-status lint rejected it.** Correctly — a
  permit on hold is not progressing, and calling it proposed claims motion it does not have.
  Moved to `exclude` (the ruling's endpoint) and pinned by an assertion.
* **`file_date_kind: "applied"` is not a valid member** (`filed|issued|scheduled|estimated|
  decided|awarded|completed|hearing`). It was an invented value; corrected to `filed`.

### ✅ GO-LIVE VERIFIED 2026-08-23 — and a CORRECTION to the page count I published

Deployed (`deploy-edge-functions`, run 32664271716, merge `3a7e7248`), re-cached the 13 Burleigh
ZIPs through the live engine (13/13 HTTP 200), collected and materialized.

**1,021 Bismarck records live, and every invariant clean: 0 missing `record_url`, 0 missing
coordinates, 0 unclassified.** The recency window is exact — oldest `file_date` 2025-08-25, newest
2026-08-21, i.e. the 365-day boundary.

**THE PII FENCE HOLDS IN PRODUCTION, measured not assumed:** across all 1,021 cached site objects,
**0 carry any key matching owner / applicant / contractor / email / phone**, and 0 match a
PII-shaped JSON key by regex. The fixture proved it offline; this proves it in the cache.

⚠️ **CORRECTION — it lifts 3 ZIP pages, not the 13 I claimed** (in PR #878 and its merge commit).
Records land only where the source actually has data:

| 58503 | 520 | 58504 | 301 | 58501 | 200 | **other 10 Burleigh ZIPs** | **0** |
|---|---|---|---|---|---|---|---|

`app_refresh_zip` on the three: `development=200/200`, `520/520`, `301/301`, all `quality=pass`.
The other ten — Tuttle, Wing, Baldwin, Braddock, Driscoll, Menoken, Moffit, Sterling, and the
58505 state-government ZIP — are rural Burleigh, outside Bismarck city limits, and correctly get
nothing.

**This is the coverage-gate-vs-record distinction this very document already records** ("the
workbook's Live column is COVERAGE-GATE based, not record based"), and I walked into it anyway:
declaring `{ND, Burleigh}` makes 13 pages *eligible*, which is not the same as 13 pages *carrying
records*. **Count `development_reports` sites with a non-null `source_registry_id` before quoting a
page lift** — the coverage declaration is never the number.

So ND moves **155 dark → 152 dark**.

### ❌ MINOT / WARD (24 pages) and GRAND FORKS (21 pages) — no wireable source

**Grand Forks** — `owner:GrandForksGIS`, **256 items** enumerated: utilities (water/sanitary/storm
in exhaustive detail), parcels, address points, subdivisions, `Land Use Zoning`, `Land Use Current`,
`Land Use Proposed`, historical districts. **No permit dataset of any kind.**

⚠️ **CROSS-BORDER LOOKALIKE — do not wire `@mycity_admin`.** A search for "Grand Forks" + permit
surfaces `OCP Development Permit Areas`, `Sensitive Ecosystems`, `Wetlands and Riparian Areas`,
`Existing & Future Dike Footprint`. **`OCP` = Official Community Plan, a British Columbia planning
instrument** — that is **Grand Forks, BC, Canada**, not North Dakota. Same class as the Kent DE/RI
trap, one country further out. The give-away is vocabulary, not name.

**Ward County** — `owner:WardCountyGIS`, **82 items**: parcels, sections, zoning (current, proposed,
archived), roads, culverts, flood hazard, foreclosures. **No permit dataset.**

**Minot** — `owner:Aleesha` is the city's account, **458 items**, and its real server is
**`maps.minotnd.org`** (recovered by walking item service URLs). It publishes no building-permit
ledger, but it does publish capital-project layers — the municipal analogue of a DOT STIP. Both were
probed and both fail:

- **`InfrastructureProjects_public`** (77 polygon records, rich schema: `projname`, `projdesc`,
  `projid`, `projtype`, real `planstart`/`planend`/`actstart`/`actend` Date fields, costs, funding
  sources). **REJECTED: `projphase` is the single value `"1"` on all 77 rows** — an opaque numeric
  code with nothing to map verbatim. This is exactly the San Jose `planningpermits30` rejection
  ("every row carries the single opaque status code '30'"), and opaque-coded values are an explicit
  stop. `projtype` is fine by contrast — 9 self-describing values summing to exactly 77 (Facilities
  25, Flood Control 13, Water Distribution 11, Active Transportation 10, Transportation 6, Signals
  & Lighting 5, Other 3, Stormwater 3, Sanitary Sewer 1).
  Note also `max(planstart)` = **2031-01-02** — a capital plan reaching years ahead, so its dates
  are *planned* starts, not filings.
- **`Street_Improvements_Construction_Projects`** (`maps.minotnd.org`) has a proper `Status` string
  and real dates, but holds **9 records**. Its siblings (Flood Control, Patching, Water/Sanitary/
  Storm Sewer, Street Light & Traffic Signal) are the same shape and scale — five registry entries
  for a few dozen records between them, each carrying staff `Contact`/`Email`/`Phone` columns. Not
  a worthwhile trade.

**Minot's 24 and Grand Forks' 21 pages stay dark.**

### 🔚 NORTH DAKOTA — FINAL STATE

Every ND avenue is now probed and recorded: **statewide (NDDOT publishes no project layer),
Bismarck (WIRED), Fargo/Cass, Minot/Ward, Grand Forks.** ND ends at **152 of 155 pages dark** —
Bismarck's 3 are the only lift available. The remaining 8 counties (Richland, Ramsey, Williams,
McKenzie, Stark, Morton, Dickey, McPherson, 57 pages) are small rural jurisdictions; on the
evidence from the state's four largest cities, none is likely to publish a per-record permit feed.
**Treat ND as closed unless a new source appears on the nightly reprobe list.**

### ❌ FARGO / CASS COUNTY — no wireable source (30 pages stay dark)

- **City of Fargo publishes no permit layer.** Its GIS account (`owner:darylmasten`) carries **59
  items** — zoning, parcels, floodplains, trees, watermain breaks, road paving, police beats — and
  **not one permit dataset**.
- ⚠️ **The real host is `gis.cityoffargo.com`, recovered by walking an item's service URL** — NOT
  the `gis.fargond.gov` / `opendata.fargond.gov` I guessed, which fail with
  `SSL peer certificate ... was not OK`. Those two are not Fargo's GIS server at all, so that TLS
  error is **not** a blocker and must not be recorded as one. (The Frisco lesson again: recover the
  host from the item, never from a guess.)
- Its 15 folders (Aerials, Assessors, Basemap, General, OpenData, Planning, Routing,
  SpecialAssessmentBoundaries, Utilities …) contain **no Permits folder**.
- **`General/SitePlans/0` is the near-miss** — 3,279 point records and genuinely current (35 dated
  2026, 9 in 2024). But its only fields are `ADDRESS`, `NAME`, `SECTION` and a **free-text `DATE`**
  (`M/D/YYYY`, including a literal `N/A`). **No status column, no type column, no case number, no
  record URL.** Wiring it would mean inventing a status via `status_const` and a type via
  `use_type_const` — and "a site plan is on file" does not state proposed / approved / operating.
  **Absent fields stay absent**; this is the Baltimore-city shape (issuance ledger with no status
  and no work-type → founder call, logged not wired) and the North Richland Hills shape.
  ⚠️ Note the date trap: `DATE LIKE '2026%'` returns **0** and looks like a dead layer — the year
  is at the END in `M/D/YYYY`. `LIKE '%/2026'` returns 35. Probe the format, never the prefix.
- **`General/Plats`** carries Annexation / Dedication / Vacation plat *boundaries* — legal boundary
  actions, not development filings.
- **West Fargo** (`map.westfargond.gov`, `@prowest_westfargo`) has Commercial/Residential Civil Site
  permitting layers, but the commercial one holds **28 rows** and its schema is saturated with PII
  (`ApplicantPhoneCOMCVL`, `ApplicantRepEmailCOMCVL`, `SuperPhoneCOMCVL`, `WorkEmailCOMCVL`,
  `BillEmail` …). Not worth wiring at that volume.

**Cass County's 30 pages stay dark.** Minot (Ward, 24) and Grand Forks (21) are unprobed.

#### DECISION 2 — the type whitelist is a judgment call

Of the 44 `PermitType` values, most volume is **trades, not development**: BUILDING MECHANICAL
6,524 · BUILDING ELECTRIC 3,691 · BUILDING PLUMBING 1,659 · BUILDING SIGN 633 · BUILDING DOCUMENTS
632, plus the FIRE\_\* and minor ENG\_\* classes. The WA/MN/IL precedent drops trades at source; the
MI precedent kept them because the founder specified the Detroit trio. Proposed keep-list on the
WA/MN/IL default: BUILDING RESIDENTIAL 2,631 · BUILDING COMMERCIAL 1,042 · STORMWATER CONSTRUCTION
SITE MANAGEMENT 415 · BUILDING SEPTIC 144 · BUILDING MANUFACTURED HOME 126 · BUILDING DEMOLITION 58
· BUILDING CHANGE OF OCCUPANCY 39 · BUILDING FLOODPLAIN DEVELOPMENT 29 · BUILDING COMMERCIAL
ALTERATION 1 — **~4,485 of 20,933**. Whether ENG WATER SEWER STORM (1,008) and ENG CONCRETE (723)
count as development is the open half.

### Scale, stated plainly

Bismarck lifts **13 of ND's 155 dark pages (8.4 %)**. Covering ND properly means Fargo (Cass, 30),
Minot (Ward, 24) and Grand Forks (21) as separate city passes — ND has no single lever.

---

## 2026-08-23 — WHAT ACTUALLY DRIVES A DARK ZIP PAGE (all 50 states measured)

Ran to answer one question before spending more effort on statewide recon: **does having a
statewide entry actually light pages, or does it fall short the way CA's candidate did?** Measured
over all 12,722 modelled ZIP pages via `public.app_zip_source_ids` (a page is "dark" = cached and
rendering, but `dev_rows = 0`, i.e. sitting on the EPA facilities floor with no permit/project record).

| cohort | states | ZIP pages | dark | % dark |
|---|---|---|---|---|
| has a statewide registry entry | 35 | 10,117 | 1,752 | **17.3 %** |
| county-scoped entries only | 14 | 2,450 | 1,425 | **58.2 %** |
| **no registry entry at all** | **1 (ND)** | 155 | 155 | **100 %** |

**A statewide entry cuts the dark rate from 58.2 % to 17.3 %.** That is the clearest evidence yet
that the statewide lane is the efficient one, and it holds across 35 independent states.

### The finding underneath it: REACH, not presence

Having a statewide entry is not the variable — how much of the state it **reaches** is. Per-state,
comparing `source_ids @> [statewide_rid]` against dark pages:

| statewide entry | pages reached | % dark |
|---|---|---|
| `ctdot-project-work-areas` | 288 / 288 | **0.0** |
| `ridot-rhode-restore-projects` | 81 / 81 | **0.0** |
| `penndot-transportation-projects` | 558 / 560 | **0.0** |
| `txdot-projects-info-all` | 663 / 668 | 0.3 |
| `massdot-highway-projects` | 624 / 627 | 0.5 |
| … | | |
| `mt-mdt-stip-lines` | 61 / 125 | 50.4 |
| `udot-active-projects` | 109 / 310 | 64.8 |
| `akdot-stip-24-27` | 28 / 101 | 72.3 |
| `iowa-dot-bid-projects` | 60 / 225 | **73.3** |

The relationship is close to deterministic: reach ≈ 100 % → dark ≈ 0 %; reach ≈ ⅓ → dark ≈ 65-73 %.

⚠️ **So "wire a statewide DOT source" is NOT a uniform win, and the expected yield is predictable
BEFORE wiring.** The high-reach entries are dense and/or **line** geometry over highway corridors
in compact states (CT/RI/PA/MA/TX — a polyline intersects many ZIP radii); the low-reach ones are
sparse **point** layers in large states (UT 358 points over 310 ZIP pages → 35 % reach). When
sizing a candidate, estimate reach from record count × geometry type × state area — do not assume
a PennDOT outcome for a Wyoming-shaped state.

### 🎯 NORTH DAKOTA — the single largest untouched block

**ND has ZERO registry entries of any kind: 155 ZIP pages, 12 counties, 155 dark (100 %).** It was
invisible to the earlier "13 states without a statewide entry" framing because it is not in the
county-scoped cohort either — it is in neither. Its neighbours SD and MT are already wired from
their STIP layers, so the same shape is the obvious first candidate.

Not yet reconned — recorded, not claimed. `gis.dot.nd.gov` and `www.gis.nd.gov` both 404; the live
host is **`ndgishub.nd.gov/arcgis/rest/services`** (ArcGIS 11.5, 200), whose only transport-shaped
service is `All_Transportation`, which by name is likely a road *reference* layer rather than a
project layer (the Caltrans `CHhighway` shape). Confirm before wiring.

---

## 2026-08-23 — CALTRANS SB1 STATEWIDE: REJECTED ON STALENESS (and the CA lane corrected)

**Nothing was wired. `SB1/BuildingCA_Projects` is stalled ~15 months.** Recorded because an
unusable source is documented, never wired — and because the *reason* CA is dark turned out not
to be the reason assumed when this pass started.

**Why it was probed:** CA is one of 13 states with no statewide registry entry, and it holds 360
of the 3,332 facilities-floor ZIP pages — the largest single-state block.

**Candidate:** `https://caltrans-gis.dot.ca.gov/arcgis/rest/services/SB1/BuildingCA_Projects/MapServer/0`
(Rebuilding California / SB1), 17,441 rows, `esriGeometryMultipoint`, host 200 via pg_net.

It got further than most: **all three vocabularies enumerated live and each summed EXACTLY to
17,441** — `ProjectStatus` (Completed 9,429 · In Progress 5,290 · Planned 2,661 · null 61),
`Category` (5 values), `Program` (18 values, so no `$limit` truncation). Multipoint needed no
connector work — `featurePoint()` has handled `points` since the Lake County IL fix.

**Two findings worth keeping even though the source was rejected:**

1. 🔑 **A DOT project layer can carry JURISDICTION CENTROIDS, not project locations — check
   before wiring, the ratio is the instrument.** Compare distinct geometry points to distinct
   `CityName` values *within one county* (across the whole state the first-N sample clusters by
   insertion order and the ratio lies). Los Angeles County, 400-row samples:

   | filter | features | distinct points | distinct cities | verdict |
   |---|---|---|---|---|
   | `IsOnSHS='No'` | 400 | 97 | 75 | ≈ one point per city — **centroids** |
   | `IsOnSHS='Yes'` | 400 | **361** | 161 | per-project geometry |
   | `Category='Local Streets and Highways'` | 400 | **63** | 64 | **one point per city, exactly** |

   Wiring the unfiltered layer would have stacked hundreds of distinct projects onto a handful of
   city-hall pins. `IsOnSHS` is the clean per-row discriminator (Yes 6,280 + No 11,161 = 17,441
   exactly) — worth remembering for any other state DOT layer that mixes state-highway projects
   with pass-through local grants.

2. ⚠️ **`DateUpdated` is FREE TEXT, not a date — and two sample rows said otherwise.** The first
   rows sampled were ISO (`2023-11-22`, `2024-11-25`) and the field is `length: 10`, which is
   exactly the shape that makes a lexicographic `extra_where` compare look safe. The pattern
   check disagreed: `DateUpdated NOT LIKE '____-__-__'` returns **396 of 6,280** SHS rows, whose
   values include `02-21-2025`, `03/20/2024`, `10/28/2020` — and the literal string
   **`"Date Updated"`, the column header stored as a data value**. This is the
   `nyc-dob-permit-issuance` defect class (TEXT `MM/DD/YYYY` vs an ISO literal, matching nothing).
   **Never conclude a string date's format from sampled rows; run the negative pattern count.**

**THE REJECTION — three independent instruments agree:**

```
max last_edited_date                     ≈ 2025-05-23   (epoch 1748025937000)
max created_date                         ≈ 2025-03-26   (min 2025-02-04 → a bulk republish, not per-project)
newest well-formed DateUpdated              2025-05-05   (order-by-desc freshness probe)
rows with DateUpdated >= '2026-01-01'                0
```

Measured 2026-08-23 → **~15 months stale**. Same class as Fort Lauderdale (2021-01-05), Worcester
(2025-09-09), St. Paul (2025-06-30), Syracuse (2025-08-16), KCMO (2025-05-09). → nightly reprobe list.

**Rest of the Caltrans server checked and empty for this purpose:** `HQstatewide` is climate
adaptation / sea-level rise; `CHhighway` is highway *reference* data (bridges, postmiles, AADT,
CCTV, rest areas); `HQMaint/CEPS` and `HQohsip` carry no project records. `SB1/project_point_single_referenced_pro_2_9_12_20250528`
is the same May-2025 vintage by its own name.

### 🛑 RETRACTED WITHIN THE HOUR — "CA is 7 metro-county passes, not one statewide entry"

That claim was published here and is **WRONG**. It read the county spread of CA's 360 dark pages —
Orange 85 · San Diego 53 · Alameda 51 · Contra Costa 43 · Sonoma 40 · Ventura 34 · San Mateo 31 =
337 of 360, "93.6% in 7 counties" — as evidence that CA is metro-shaped and that a statewide source
would only lift pages incidentally.

**It is a CEILING, not a concentration.** The 42-remaining-states build seeded **the top 10 counties
per state**. California therefore has **10 modeled counties, and ALL 10 carry dark pages**. Seven of
ten holding 94% of the pages is just the size distribution of ten counties; it says nothing about
whether the dark pages cluster. The same artifact shows up across every state in this cohort —
measured 2026-08-23:

| state | modeled counties | counties carrying dark pages | dark / total ZIP pages |
|---|---|---|---|
| CA | 10 | **10** | 360 / 523 |
| OR | 10 | **10** | 147 / 200 |
| NM | 10 | **10** | 134 / 158 |
| WY | 11 | 10 | 91 / 103 |
| MS | 10 | 9 | 104 / 114 |
| LA | 10 | 9 | 127 / 177 |
| ID | 10 | 9 | 96 / 111 |

**What follows from the corrected reading:** dark pages are spread across essentially *every*
modeled county in these states, which is the condition under which a **statewide source is the
efficient lever** — the opposite of what the retracted paragraph concluded. The statewide lane for
CA is not closed; **Caltrans SB1 is rejected on STALENESS ALONE** (the receipts above), and a
different fresh statewide CA source would be a legitimate candidate.

⚠️ **The generalisable trap, because it was hit twice in one investigation:** a "top-N counties hold
X%" statistic is meaningless while N is close to the number of counties that exist in the data. The
first version of this check also reported "every state has ≤10 dark counties" as concentration —
same ceiling, same mistake. **Always print the denominator (modeled counties) next to any
concentration claim.**

County/city passes remain independently worthwhile for these metros (Anaheim and the City of San
Diego are already live entries, and San Diego County's 53 dark pages are its OTHER cities — Chula
Vista, Oceanside, Escondido, Carlsbad …). But that is a second lane, not a replacement for the
statewide one, and this document should not have said otherwise.

---


The DB is back; every recon verdict re-verified LIVE at wire time (pg_net + a runner
`csv_stats` sweep — the new additive recon-fetch aggregate that prints distinct-value
counts + max dates for CSVs far over the 2 MB log cap).

### Wired (2 entries; receipts in each entry's `_receipts`)
- **san-diego-approved-permits** — the FIRST `csv` entry, on the new ADDITIVE
  `sources/csv.ts` connector (published-CSV portals; fetch-ONCE-per-cache-window module
  memo + include_types/recency/column projection applied at parse time; same
  coverage-gate/fail-closed/anti-fabrication contract; offline unit-tested incl. a
  bidirectional gate proof, 18 checks). FRESH SAME-DAY: max APPROVAL_ISSUE_DATE
  2026-07-15 over 28,515 YTD-2026 rows (15.0 MB file; runner receipt run 29508593119).
  Vocab VERBATIM: 151 type|status combos enumerated; kept 10 construction/land-use types
  (Combination Building Permit, Building Permit, Demolition, Grading, Construction
  Change - Building, Conditional Use, Neighborhood Development, Coastal Development,
  Parcel Map, Master Plan Establish); DROPPED at parse: Traffic Control (5,807), No-Plan
  trades combos, Photovoltaic SB 379, Construction Noise, Transportation, ROW permits,
  Electrical/Mechanical/Plumbing, Fire Pmt variants, Sign Pmt + paperwork classes.
  Statuses Issued/Inspecting/Inspection Followup→approved, Closed→operating,
  Cancelled→exclude. NO ZIP column → `spatial_zip_radius_mi: 3` on each row's OWN
  GIS_LATITUDE/GIS_LONGITUDE — which also self-excludes the file's garbage-coordinate
  rows (observed max GIS_LONGITUDE=324108.6; a bad point can never sit near a centroid).
  **RECORD-PRECISION record_url VERIFIED**: the OpenDSD API discriminates real vs bogus
  (ApprovalId 2618042 → full record matching the CSV row; 999999999 → "could not be
  found"), so `opendsd.sandiego.gov/web/approvals/{APPROVAL_ID}` is a real per-record
  official page (the earlier SPA-shell probe alone was NOT sufficient — the API check is
  what verified it).
- **anaheim-land-use-cases** (arcgis, services3/hPs600I3X0RTaaaq
  `Open_Data_Land_Use_Permits/FeatureServer/0`): a GEOMETRY-LESS TABLE → rows geocode via
  `Location_Primary_Address` (Boulder precedent; v20 geofence applies). FRESH: newest
  Application_Received 2026/06/30 (PAZ2026-00384). No ZIP column; every address embeds
  "…, Anaheim, Ca 92xxx" → `zip_where_template` LIKE (receipt: 92805 → 6,333 all-time).
  23 statuses VERBATIM (returnDistinctValues 2026-07-16); 'Modified' left unmapped ON
  PURPOSE; Closed/Complete excluded (MN 'Closed' precedent). **STANDING ANSWER: dates
  here are `yyyy/mm/dd` STRINGS — `recency_days` (which emits an ArcGIS `DATE '…'`
  literal) would fail; recency rides in `extra_where` as a string compare
  (`Application_Received >= '2025/07/01'`, live-verified: 845 of 26,883 rows).**
  'Sex-Oriented Business' type dropped at source (licensing, not development).
  Smoke receipt: 92805 → 40 facilities + 187 dev records through the live engine.

### New standing answers from this pass
- **WORKER_RESOURCE_LIMIT (546) on big-file parse**: the naive per-char `field += ch`
  CSV parse blew the edge worker's CPU budget on the 15 MB San Diego file (37 s → 546).
  `parseCsv` is now SLICE-BASED (indexOf for quoted spans; no string concat churn):
  ~15 MB in <400 ms, behavior unit-test-identical. Any future big-text parsing in the
  engine must be slice-based from the start.
- **recon-fetch `csv_stats`** (additive): a targets entry may carry
  `csv_stats: {group_by: [cols], max: [cols], top: N}` — the runner parses the FULL CSV
  before the 2 MB truncation and prints aggregate receipts (the vocab channel for files
  pg_net can't carry).
- **An SPA shell that returns 200 for real AND bogus ids proves nothing** — check the
  app's underlying API for real-vs-bogus discrimination before accepting a per-record
  URL template (OpenDSD: HTML identical, API discriminates → template VERIFIED).

### Rejected with receipts (do not re-derive)
- **san-jose planningpermits30 (CKAN 711a7de0…, fresh same-day) — FIRM REJECT**: every
  row in the 30-day window carries the single opaque numeric status "30" (no documented
  semantics — nothing to map verbatim; fail-closed), and the type mix is
  paperwork-dominated (Over the Counter 64 / Zoning Verification Letters 32 / Tree
  Removal 32 vs 7 Development Permits). The 60-180-day companion is the same shape.
  Wiring would require guessing what "30" means — v18 forbids it.
- **sonoma m689-iiuu / 88ms-k5e7** (recon verdict stands): bare street addresses, no
  city, no ZIP, no coords → cannot scope at source, cannot geocode reliably.
- **san-diego OpenDSD /web/approvals SPA shell**: identical HTML for real/bogus — only
  the API check above rescued the template (kept here as the receipt for WHY).

---

## 2026-07-16 — ARIZONA WIRE PASS (state 3 of the four-state run)

All recon verdicts re-verified LIVE at wire time (pg_net; fresh-date + verbatim vocab).

### Wired (2 entries; receipts in each entry's `_receipts`)
- **mesa-building-permits** (Socrata data.mesaaz.gov dzpk-hxfb): FRESH — max issued_date
  2026-07-14 (newest row PMT26-12214, new SFR in Hawes Crossing, matches recon). 22
  statuses VERBATIM via SoQL group-by **incl. BOTH hyphen and en-dash "Finaled – C of C
  Required" variants** (both mapped); Closed excluded (MN precedent). ~100 type_of_work
  values enumerated over TWO probe pages — **standing answer: Socrata group-by is capped
  by $limit and silently truncates the vocabulary; page with $offset until exhausted**
  (the A–R page alone was missing Single Family (Detached) 18,461 + 12,555 across the
  dataset's two prefix eras). Kept 47 construction/land-use values; dropped at source:
  Electrical/Plumbing/Mechanical/Fire, Swimming Pool (9,216+5,500), Sign Permits (5,534),
  Use Permits/COO/Records, "Other Commercial" (5,795 — ambiguous), mobile-home/park-model
  classes, "-- Not Selected --" + 12,868 blanks (fail-closed). NO ZIP column → spatial
  within_circle on the native `location` point column (IL/Cambridge pattern, zero new
  code). Smoke receipt: 85201 (Mesa) → 170 fetched / 170 emitted, 0 unmapped.
- **scottsdale-building-permits** (classic ArcGIS Server maps.scottsdaleaz.gov
  OpenData_Tabular/MapServer/12): FIRST consumer of the additive arcgis
  `spatial_latlng_cols` option (geometry-less TABLE with per-record Latitude/Longitude
  COLUMNS → the envelope is AND'd into WHERE; a geometry param is meaningless on a
  table). FRESH: newest IssueDate 2026-07-10 (#324234). 7 statuses verbatim
  (ACTIVE→approved, FINALLED→operating, PENDING/ON HOLD→proposed, rest excluded; nulls
  fail closed). ~190 PermitType values enumerated; 70 construction/development classes
  kept verbatim; TI/signs/pools/fences/patio/solar/water-heater/minimum-charge noise
  dropped at source. **STANDING ANSWER (found live): classic ArcGIS Server on IIS caps
  GET query strings at 2,048 chars (404.15) — a long verbatim type whitelist 404s as a
  GET. `getWithBackoff` now auto-switches to a form-encoded POST when the query URL
  exceeds ~1,900 chars (ArcGIS accepts identical params via POST); behavior-identical
  for short queries (offline-tested).** Re-smoke receipt: 85251 (Scottsdale) → 18/18
  emitted, 0 quarantined.

### Not wired (recon verdicts stand)
- **Maricopa County GIO/PermitHistory**: fresh but an application QUEUE with no status
  column — no status_const semantic fits (an application is not an issuance).
- **Phoenix**: no first-party per-record permit dataset (the CKAN hit is a 1 KB HUD
  SOCDS aggregate, stale 2023). Tempe/Gilbert/Chandler/Pima portals dead or polygon-only.

---

## 2026-07-16 — MARYLAND WIRE PASS (state 4 of the four-state run, closing the trio)

All recon verdicts re-verified LIVE at wire time (pg_net; fresh-date + verbatim vocab).

### Wired (4 entries; receipts in each entry's `_receipts`)
- **montgomery-county-residential/-commercial/-demolition-permits** (Socrata
  data.montgomerycountymd.gov m88u-pqki / i26v-w6bd / b6ht-fw3x): FRESH — max issueddate
  **2026-07-15** (res + com live receipts). Statuses VERBATIM: Open→proposed,
  Issued→approved, Finaled (+Completed on demolition)→operating, Stop Work→exclude.
  worktype vocab VERBATIM (res: CONSTRUCT 84,198 / ALTER 52,593 / ADD 43,607 / BUILD
  FOUNDATION; com adds COMMERCIAL CHANGE OF USE 1,019 + DEMOLISH); RESTORE AND / OR
  REPAIR re-roofs + INSTALL/REPLACE noise dropped at source; blanks fail closed. Native
  `zip`; coordinates ride the nested Socrata `location` column → FIRST consumer of the
  additive **socrata dot-path readCol** (`location.latitude`/`location.longitude`; an
  exact column of that name always wins; offline-tested with flat-ref regression).
  Recency on `addeddate` (not issueddate) so Open applications stay visible
  pre-issuance. Mechanical/Electrical/Fence/Sign companion datasets dropped as
  trades/noise (WA/MN/IL precedent).
- **baltimore-county-permits** (the county's own ArcGIS Server bcgisdata
  DevelopmentManagement/ActiveDevelopment/MapServer/4 — the Hub *distribution* host):
  FRESH — newest ISSDATE **2026-07-15** (R24-07845/R26-03840; esriFieldTypeDate →
  recency_days valid). 6 STATUS values VERBATIM: ISSUE→approved, OPEN→proposed,
  CLOSED→operating, EXPIRED/CANCELLED/BL-EXPIRED excluded. DESCRIPTION_TYPE vocab is
  the "Comm. Permit - X"/"Res. Permit - X" format (the recon note paraphrased — the
  IN-list is byte-exact from the live enumeration): 11 construction/land-use classes
  kept; Sign/Pool/Deck/Fence/Solar/Tanks/COO/Sprinkler/Towers/Temporary/Retaining-Wall/
  Bulkhead/Piers/Moving/Storm-Water/Cranes/Bridge/Access-Point + Env-Health variants
  dropped at source. Native ZIP + per-record LATITUDE/LONGITUDE columns; recency on
  APPL_DATE keeps OPEN applications (ISSDATE null pre-issuance).

### Not wired (unchanged verdicts, receipts above)
- **baltimore-city Housing/Building Permits (baltegis …/FeatureServer/3)** — still the
  recon's DECISION NEEDED: an issuance ledger with NO status and NO work-type column, so
  minor-repair noise ("Repair one damaged rafter") cannot be dropped at source; wiring
  include-all would flood pages with trivial jobs (Boston dropped Short Form for exactly
  this). **Founder call, logged, non-blocking** — wire via status_const + include-all
  only on explicit direction.
- **Howard County kvz2-j5cj**: STALLED (newest rows Nov 2025) → stays on the nightly
  reprobe list. Anne Arundel: polygon layers only. Frederick/Harford: no Hub domains.

## 2026-07-16 — PENNSYLVANIA WIRE PASS (Tier 1 state 1 of 17, founder wire order)

**Two metros wired, one NEW connector built (Carto — the founder-flagged Philadelphia
platform), zero guessed values.** All receipts are live pg_net/recon-fetch pulls from
2026-07-16; nothing wired on training knowledge.

### NEW CONNECTOR — `sources/carto.ts` (Carto SQL API)
Philadelphia's open data runs on **Carto** (`phl.carto.com/api/v2/sql`), a raw
PostgreSQL/PostGIS SQL-over-HTTP API — not Socrata/ArcGIS/CKAN. Built the additive
`sources/carto.ts` mirroring the CKAN connector's contract exactly: registry-driven
(`CartoRegistryEntry`: `sql_url`, `table`, `geom_col`, column_map, verbatim
`status_to_bucket`/`type_map`, `extra_where`, `recency_days`), bidirectional coverage
gate, fail-closed on blank/unmapped status, quarantine-don't-stop on the Carto SQL
`error` array, per-record `record_url` with dataset-precision fallback. Carto-specific
mechanics: geometry extracted in the SELECT (`ST_Y(the_geom) AS __lat, ST_X(the_geom)
AS __lng` — records place by their OWN PostGIS point), **ZIP+4 handled with a prefix
`LIKE '<zip>%'`** (Philly stores `19143-3005`) and the emitted `zip` truncated to 5,
recency as a PostgreSQL interval (`<date> > now() - interval 'N days'`). 16 offline
fixture tests (`test/carto-fixture.test.ts`) — incl. the bidirectional gate proof
(Allegheny + Utah ZIPs → 0 fetches) and the SQL-error quarantine.
**Runner + status:** discovered by `scripts/run-unit-tests.mjs` and executed in the
`unit` CI job; 16/16 pass. Until 2026-07-30 this suite lived at
`scripts/carto.fixture-test.ts`, which **no workflow or runner ever referenced** — the
"all passing" claim previously here attested to nothing, because the suite had never
run in CI since it was written. It passes now, and a regression in it now goes red.

### WIRED — philadelphia-li-permits (Carto, City of Philadelphia L&I)
- **FRESH**: newest `permitissuedate` **2026-07-10** (live receipt; the city loads in
  batches — a ≤1-week lag is its normal cadence, confirmed against its own metadata).
- Table `permits` (L&I permit ledger). Scoped at source with `extra_where`:
  `permittype IN ('Building','Residential Building','Demolition','Zoning')` — drops
  Electrical/Plumbing/Mechanical/Fire-Suppression trades noise (WA/MN/IL precedent) —
  AND `typeofwork` whitelist of 12 kept values from the live scoped enumeration (New
  Construction / Full Demolition / Addition and/or Alteration variants / Foundation
  Only / Shell Only / Change of Use...); re-roof/siding/repair minor classes dropped.
- Statuses VERBATIM from the scoped live enumeration: Issued (9,302)→approved,
  Completed (2,611)→operating, Amendment-in-review variants→proposed;
  Expired/Cancelled/Amendment Denied/Withdrawn/Stop Work/Refused/Denied→exclude.
- Native `zip` (ZIP+4 → prefix LIKE), geometry `the_geom` per record. `record_url`:
  dataset-precision (the SQL endpoint is the machine URL — **OpenDataPhilly is 404/
  retired**, so the Boulder machine-endpoint precedent applies; no per-row URL column
  exists and templating one would be guessing).

### WIRED — pittsburgh-pli-permits (CKAN, WPRDC — connector REUSED, zero new code)
- **FRESH**: newest `issue_date` **2026-07-15**, 63,520 rows (live datastore_search_sql
  receipt). Resource `f4d1177a-f597-4c32-8cbf-7885f56253f6` (PLI Permits) on
  `data.wprdc.org` — the founder's PA note said Pittsburgh=CKAN; confirmed live.
- `extra_where`: `"permit_type" IN ('BUILDING','Building & Development Application',
  'Demolition Permit','Land Operations Permit')` — 14 verbatim permit types enumerated;
  Electrical/Mechanical/HVAC/Fire/Sign/Occupancy noise dropped at source.
- 13 verbatim statuses mapped: Issued→approved, Completed→operating, In Review/Ready
  For Issue/Application Finalization/Applicant Revisions/Amendment-*→proposed,
  Expired/Revoked/Stop Work→exclude. Native `zip_code` + per-record
  `latitude`/`longitude`. `dataset_url` = the WPRDC dataset page (human-linkable).

### Rejections / not wired (receipts)
- **Allegheny County ACCD permits (WPRDC)** — NOT a building-permit ledger: the live
  column set is a stormwater engineering extract (Acres / PreImperv / Dschrg_Pts...),
  no zip, no address, coverage label "2020-2025". Rejected on schema, not URL.
- **OpenDataPhilly.org** — HTTP 404, portal retired; datasets live on phl.carto.com
  directly (hence the machine-endpoint record_url above).
- **Six county-hub URL guesses 404'd** (Bucks/Chester/Lancaster/York/Delaware/Centre +
  allentown domain guesses); **Montgomery County PA DCAT hub live but 0 permit
  datasets** in its catalog. Per the corrected-URL-retry rule these were re-probed
  against their real portals where findable; none exposes a first-party per-record
  permit API. Logged for the nightly reprobe list, non-blocking — their ZIPs ship on
  the EPA facilities floor.

### PA go-live results (2026-07-16, DB-verified)
- **560/560 modeled PA ZIPs cached** (incl. the Philadelphia County expansion —
  migration `philadelphia_county_zip_expansion`: county root + 46 zip pages; PA
  514→560, 0 dup slugs, 0 orphans). Centroids zipcodes v3.0.0, 0 quarantined.
- **551 pass + 9 coverage_coming honest empties; 0 unsourced, 0 count mismatches,
  0 point sites missing coords.**
- **72 of 560 ZIPs dev-backed (13%), 15,246 dev records**: philadelphia-li-permits
  10,490 records / 45 ZIPs; pittsburgh-pli-permits 4,756 records / 27 ZIPs.
- **Bidirectional coverage-gate receipt**: philadelphia-li-permits appears ONLY on
  Philadelphia County pages; pittsburgh-pli-permits ONLY on Allegheny County pages.
- Smoke receipts: 19143 → 430 sites (fac 30 + dev 400; carto emitted 400/405, 0
  unmapped, 0 blank; Expired 3 / Cancelled 2 excluded); 15213 → 283 sites (fac 40 +
  dev 243; ckan emitted 243/246; Revoked 3 excluded).
- **522 pages auto-indexable** under the substance gate (no manual flip);
  nationwide indexable after PA: 4,929.

## 2026-07-16 — FLORIDA WIRE PASS (Tier 1 state 2 of 17, founder wire order)

**Three metros wired (Miami, Orlando, Tampa), all on EXISTING connectors — zero new
code.** All receipts are live pg_net probes from 2026-07-16 (response ids 1413-1447);
nothing wired on training knowledge.

### REJECTED AT SMOKE — miami-building-permits (ArcGIS, City of Miami)
> 🔴 **THIS SECTION IS SUPERSEDED — MIAMI IS WIRED AND DELIVERING (found 2026-08-17).** A later
> pass RE-WIRED this same AGO layer on **2026-07-25** (registry entry `miami-building-permits`,
> radius 1.5 mi after a measured 13 MB-row volume correction) and this rejection section was
> never updated. Live measurement 2026-08-17: **34,307 cached records across 24 Miami-Dade ZIP
> pages, 0 quarantined, 0 fetch failures in 7 days.** The 2026-08-17 edge-probe stamp audit
> (3 rounds, ~210 ms each) independently confirmed the slow-host condition below is gone.
> The rejection text is retained as the dated receipt; do not act on it. Full reconciliation:
> QUEUE.md "MIAMI RECONCILIATION".
**Wired provisionally, then REJECTED on live-smoke evidence — ENGINE-UNREACHABLE
WITHIN THE WORKER BUDGET (slow host, not a block).** Five smoke rounds with
receipts: the layer's host answers Supabase edge-runtime requests ~30-60s per
request REGARDLESS of size (the identical scoped query returns in seconds from
pg_net), so the report burns its wall/CPU budget on fetch alone — 546 at 3mi
(141s), 546 after the out_fields projection (111s), 546 at 1.5mi (~1,400 rows,
115s), 504 at the gateway wall limit with a single page_size=2000 request. A
**Detroit control report ran 200 with 734 arcgis records mid-investigation**, so
the arcgis path itself is healthy — this is host-specific latency toward edge
egress. Two ADDITIVE connector options shipped from the investigation and stay
(both default-off, existing entries byte-identical): **`out_fields`** (project
mapped columns — dense-metro wide rows at outFields=* are a CPU hazard) and
**`page_size`** (fewer, larger pages for slow hosts). Miami-Dade ships on the
facilities floor; → nightly reprobe list (revisit if host latency or the engine
budget changes).

#### (recon detail, kept for the record)
- **FRESH**: max `IssuedDate` = **2026-07-15** (epoch 1784153820000, live statistics
  probe). Hub-catalog `modified` 2026-07-16.
- `Building_Permits_Since_2014/FeatureServer/0` (services1.arcgis.com/CvuPhqcTQpZPT9qY)
  — point features, one row per permit, Latitude/Longitude + real geometry.
- 5 statuses VERBATIM (returnDistinctValues): Active→approved, Final→operating,
  Hold→proposed (Scottsdale ON HOLD precedent), Expired/Revoked→exclude.
- 22 `ScopeofWork` values enumerated; kept: NEW CONSTRUCTION / DEMOLITION / ADDITION
  AND REMODELING / PHASED PERMIT. Dropped at source: ELECTRICAL/PLUMBING/MECHANICAL/
  FIRE/ELEVATOR/BOILER trades, SIGN, LANDSCAPING, TREE PERMIT, BUILDING ROOFING
  (re-roofs), SPECIAL/TEMPORARY EVENTS, ANNUAL FACILITY, BUILDING RECERTIFICATION,
  SHOP DRAWINGS, COOKIE CUTTER (ambiguous city jargon — dropped, not guessed),
  REMODELING/REPAIRS (minor-repair mix — Boston Short-Form precedent).
- No ZIP column → `spatial_zip_radius_mi: 3` (Denver pattern; records keep their OWN
  parcel points). record_url dataset-precision (no per-row URL column).
- **Smoke fix**: the first smoke on 33127 timed out at 120s — the envelope query
  without a source-side type filter fetched every scope in dense Miami. Added
  `extra_where` with the 4-type ScopeofWork IN filter (noise dropped AT SOURCE, the
  standing rule); scoped citywide count = 11,453 rows/365d, fast.
- **Smoke fix 2 — NEW additive arcgis `out_fields` option (Miami is its first
  consumer)**: even scoped, the report hit the edge worker CPU limit (HTTP 546 —
  the CA WORKER_RESOURCE_LIMIT class). Cause: `outFields=*` on 44-column permit
  rows over a dense central-Miami envelope (~1.3 MB per 1,000-row page). The
  connector now accepts an optional `out_fields: [...]` projection (absent ⇒ `*`,
  every existing entry byte-identical); Miami projects its 6 mapped columns.
  **Standing answer: on dense-metro ArcGIS layers, project the mapped columns —
  never ship outFields=* wide rows through the worker.**

### REJECTED AT SMOKE — orlando-permit-applications (Socrata, City of Orlando)
**Wired provisionally, then REJECTED on live-smoke evidence — ungeolocatable at
source (Somerville precedent).** The dataset is fresh same-day and rich, but:
`geocoded_column` is populated on only **67,257 of 1,104,026 rows (6%)** and just
**6 rows in the last 365 days** — a stale one-time geocode, so `within_circle`
scoping returns ~nothing (smoke on 32801: 3 rows, all geocode-quarantined);
`permit_address` is street-only (no ZIP embedded, receipts: "10084 TIDAL WAVE ST",
"240 S SEMORAN BLVD"); there is no ZIP column. No source-side ZIP scope exists →
per-ZIP pages cannot be honestly filled. Orange County ships on the facilities
floor. Entry removed before go-live; the recon detail below is kept for the
nightly-reprobe record (if the city revives its geocode pipeline, wire it).

#### (recon detail, kept for the record)
- **FRESH same-day**: max `processed_date` AND max `issue_permit_date` = **2026-07-16**
  (live SoQL probe). Dataset ryhf-m453 on data.cityoforlando.net, updated daily.
- 66 `worktype` values enumerated; 19 construction/land-use types kept verbatim (New
  167,170 / Alteration 108,474 / Comm 54,124 / Addition 35,841 / Townhomes / MF / MFHR /
  Duplex / MixedUse / HotelMotel / ADU / Foundation / Construct / ChangeUse / ChangeOccu /
  Conversion / Demo / DEM / SFSubd). Dropped at source: Repair 137,791, Roof 87,196,
  LowVoltage 52,284, Fence, Pool, Irrigation, Solar, FireSupp, ELE/MEC/FIR/GAS trades,
  Dumpster, AlrmStickr; blank worktype (60,150) fails the whitelist closed.
- Statuses VERBATIM: Open→proposed, Finaled/Completed→operating; Void/Stop Work/Hold/
  Hardhold/HardHold→exclude. **`Closed` (385,290 rows) left UNMAPPED ON PURPOSE** — it
  spans completed AND dead applications with no disambiguating column; fail-closed, it
  surfaces in `unmapped_statuses`, never guessed. Note: 25,273 `Open` rows carry an
  issue date (the city keeps status Open post-issuance) — mapped verbatim to proposed
  per the city's own label.
- No zip column → Socrata point col `geocoded_column` + `within_circle` spatial scoping
  (the Chicago pattern, zero new code).

### REJECTED AT SMOKE — tampa-single-family-permits (ArcGIS, City of Tampa)
**Wired provisionally, then REJECTED on live-smoke evidence — ENGINE-UNREACHABLE.**
The city server's WAF returns **HTTP 403 to Supabase edge-runtime egress** while the
IDENTICAL URL returns 200 from pg_net (DB-host egress) — verified byte-for-byte, and
UA variation makes no difference (Deno UA and browser UA both 200 from pg_net), so
it is an IP-range block, not a header rule. The engine runs on the edge runtime, so
the source cannot be fetched at report time; wiring it would cache permanent
quarantines. Layer stays verified live/fresh (receipts below) — revisit only if the
engine's egress path changes. Hillsborough/Tampa ships on the facilities floor.

#### (recon detail, kept for the record)
- **FRESH**: max `LASTUPDATE` = **2026-07-15**; 1,020 rows — a live snapshot of current
  single-family permits on the CITY'S OWN ArcGIS Server
  (arcgis.tampagov.net OpenData/Planning/MapServer/32, Accela-backed).
- **Granularity verified**: one row per `RECORD_ID` (groupBy count = 1 across sample) —
  per-permit, not a task log.
- Native `ZIP` column + per-row geometry. Statuses VERBATIM (the snapshot carries only
  two): Issued→approved, Revision→proposed. APPLICATION_TYPE verbatim include:
  "Residential New Construction and Additions (1 and 2 Family)" + "Residential New
  Construction and Additions".
- Found via the Hub domains API (`orgId IbNXlmt2RVVRCZ6M`) → org-scoped AGO search →
  the item's `url` pointed at the city server (the Hub DCAT only exposed Experience
  Builder apps).

### Rejections / not wired (receipts)
- **Fort Lauderdale Building/Land Use Permits (gis.fortlauderdale.gov MapServer/27)** —
  perfect schema (PERMITTYPE/PERMITSTAT/APPROVEDT/FULLADDR) but **STALLED: max
  LASTUPDATEDATE = 2021-01-05**. → nightly reprobe list. Broward ships facilities-floor.
- **Broward County GeoHub** (corrected URL geohub-bcgis.opendata.arcgis.com, live 200):
  0 permit/construction/demolition datasets in the DCAT — GIS layers only.
- **Hillsborough County GeoHub** (corrected URL gis2017-…-hillsborough, live 200):
  0 permit datasets; the county's permit reports live behind HillsGovHub (Accela app,
  no public dataset). Tampa city covers the metro core.
- **Miami-Dade County hub** (gis-mdc, 200 after a transient 500): 0 permit datasets —
  county GIS only; the CITY ledger above carries the metro.
- **Tampa "Active Residential / Commercial Permits"**: exists only as an Experience
  Builder app; no public Feature Service in the org (org-scoped search receipt) — the
  SF layer is the city's public permits dataset.
- **St. Petersburg**: stat.stpete.org redirects to the city CMS (no Socrata catalog);
  no first-party permit API found. Facilities-floor.
- First-pass 404s (domain-not-found): hub-hillsboroughcounty, open-broward,
  data-fortlauderdale, data-pbcgov, data-ocfl, data-pinellas-egis, data-capegis,
  data-sarasotacounty, hub-colliercountyfl — all re-run against their REAL portals
  above where one exists; Palm Beach/Pinellas/Lee/Sarasota/Collier/St. Johns have no
  first-party per-record permit source found this pass → facilities floor.

### FL go-live results (2026-07-16, DB-verified)
- **441/441 modeled FL ZIPs cached** (zipcodes v3.0.0 centroids, 0 quarantined) across
  10 county roots — **the facilities floor**: 0 permit sources survived smoke.
- **425 pass + 16 coverage_coming honest empties; 0 unsourced, 0 count mismatches, 0
  point sites missing coords; 8,807 EPA facilities.**
- **398 pages auto-indexable** under the substance gate (facilities >= 3); nationwide
  indexable after FL: 5,327.
- All four metro rejections (FTL stalled / Orlando ungeolocatable / Tampa WAF /
  Miami slow-host) + hub no-dataset verdicts are on the nightly reprobe list.

## 2026-07-17 — OHIO WIRE PASS (Tier 1 state 3 of 17, founder wire order)

**Three metros wired (Cincinnati, Columbus, Cleveland), all on EXISTING connectors —
zero new code.** All receipts are live pg_net probes 2026-07-16/17 (ids 1942-1969);
nothing wired on training knowledge.

### WIRED — cincinnati-building-permits (Socrata BLDS, Hamilton County)
- **FRESH same-day**: rowsUpdatedAt 2026-07-16; max issueddate/applieddate 2026-07-14.
- Dataset uhjb-xac9 — a **BLDS-standard ledger** (the Boulder class): native
  `originalzip`, `latitude`/`longitude`, per-record **`link`** column (record
  precision), `statuscurrentmapped` normalized statuses.
- Statuses VERBATIM from statuscurrentmapped: Permit Issued (21,999)→approved,
  Permit Finaled (139,840)→operating, Application Accepted/In Review/Approved→
  proposed; Withdrawn/EXPIRED/DENIED/HOLD/VOIDED/REVOKED/APP_EXP/W-REFUND/XCLOSED→
  exclude; raw-code oddballs surface in unmapped_statuses (fail-closed).
- permittypemapped: **Building 44,298 + Wrecking 5,703 kept**; HVAC (48k)/Plumbing
  (44k)/Signs/Elevator/Fire/Excavation-Fill/Repair/Fences/Parking/Misc/Temp dropped
  at source.

### WIRED — columbus-building-permits (ArcGIS, Franklin County)
- **FRESH**: max ISSUED_DT 2026-07-15; the dataset self-describes nightly updates;
  hub modified 2026-07-16. Found via the Hub domains API (orgId 9yy6msODkIBzkUXU) →
  the DCAT GeoService distribution (org-scoped item search only surfaced the two
  archival "Historic Building Permits" services — the DCAT is the reliable path).
- 4 statuses VERBATIM: Permit Issued→approved, Final Inspection Approved +
  Certificate of Occupancy Issued→operating, Expired Permit→exclude.
- GENERAL_TYPE (12 values): all **New Structure** + **Demolition** classes kept
  (1,2,3 Family / Multi Family / Commercial / Unspecified); "- Other" catch-alls,
  Graphics Permit (signs), Other, null dropped/fail-closed.
- Native `B1_SITUS_ZIP` + per-record **ACA_URL** (Accela) — record precision.

### WIRED — cleveland-issued-building-permits (ArcGIS, Cuyahoga County)
- **FRESH**: max ISSUE_DATE 2026-07-11 — consistent with the dataset's stated
  weekly-Sunday cadence. 197,652 rows, 2015-present. Found via corrected-URL retry:
  the recon guess data-clevelandgis 404'd; the real portal is
  **data.clevelandohio.gov** (ClevelandGIS org, launched 2024).
- An **issuance ledger** (no permit-level status column; CURRENT_TASK_STATUS is
  task-level) → the Detroit **status_const** pattern, guarded by
  `ISSUE_DATE IS NOT NULL` in extra_where.
- PERMIT_TYPE: Building Permit + Construction Project kept (Code Enforcement /
  Historical / Velocity Hall dropped); PERMIT_SUBTYPE: Building / Building Permits /
  Commercial / Residential kept (Elevator, Escalator, Mechanical, Install,
  Amusement Device trades dropped at source).
- Per-record **ACCELA_CITIZEN_ACCESS_URL** + LAT/LON columns; no ZIP column →
  spatial ZIP scoping (3 mi).

### Rejections / not wired (receipts)
- **Cuyahoga County hub** (data-cuyahoga, 200): no permit datasets in the DCAT —
  the CITY ledger above carries the metro (consistent with the meetings-side note
  that Cuyahoga runs bespoke systems).
- **Akron/Summit hub** (data-summitgis, 200): no permit datasets in the DCAT.
- **Hamilton County CAGIS root** (cagis.hamilton-co.org/arcgis): 404 — service root
  not public at that path; Cincinnati's BLDS dataset carries the metro.
- **Franklin/Dayton/Toledo hub URL guesses**: 404 (domain-not-found) — no first-party
  per-record permit source found for Dayton/Toledo this pass → facilities floor;
  nightly reprobe list.


## 2026-07-17 — ENGINE HARDENING: fail-loud communities lookup (founder directive)
**Bug (observed live during the FL verifier walk):** the two communities reads that
GATE content — `resolveCommunityIds` (civic-notices layer) and the `commRows`
state/county read (EVERY connector's coverage gate) — discarded the PostgREST
`error`, so a read that failed under load silently resolved to "no communities" and
closed every gate. Receipts: OH smoke 44114/43215 returned 200 with
`arcgis_reports: []` and dev 0 while the identical ZIPs returned thousands of
records minutes earlier (Cleveland 44113 → 4,566), coinciding with both nationwide
verifier walks hammering PostgREST. A page cached in that window would be wrongly
downgraded to facilities-floor/empty — the exact "plausible but wrong" failure the
anti-fabrication rules exist to prevent.
**Fix (engine, additive):** `mustReadCommunities()` — 3 attempts with backoff, then
THROW; a new top-level handler wrapper converts the throw into an explicit JSON 500.
**A 500 is never collected** (the batch collect requires 200 + a `sites` key) and the
refresh cron's transient-safe upsert never sees it — so no report can ever again be
cached with silently-closed gates. **Standing answer: a gate-critical read NEVER
fails soft — wrong data is worse than no data.**

### Fail-loud fix — LOAD-TEST RECEIPTS (2026-07-17, fix deployed mid-verifier-walk)
Re-ran the exact ZIPs under the same nationwide verifier load that reproduced the bug:
- Cleveland 44113 → 200, dev **4,566** (exact match to pre-load run)
- Cleveland 44114 → 200, dev **3,450** (was WRONGLY 0 under the old code)
- Columbus 43215 → 200, dev **1,706** (was WRONGLY 0 / 504 — the entry fires and
  completes; the earlier Columbus 504 was load contention, NOT the Miami slow-host class)
- Cincinnati 45202 → 1,561 / Philadelphia 19143 → 400 / Pittsburgh 15213 → 243 —
  regression-exact
- Columbus-suburb 43230 → explicit **504 IDLE_TIMEOUT** — the fail-LOUD outcome:
  visible, retryable, never collected. No silent empty anywhere.
**Cache-integrity audit of already-live pages:** the only covered-city zeros are
HONEST — Philadelphia 19110: source-side scoped count = 0 (verified against
phl.carto.com); the 8 Pittsburgh dev-zero 152xx ZIPs: zero rows in the PLI feed at
all (suburb/campus ZIPs outside city jurisdiction; verified against WPRDC SQL).
No cached page was wrongly downgraded.
**Follow-up logged (non-blocking):** the Miami slow-host rejection was measured
while verifier walks were running — the evidence (pg_net fast vs edge slow,
Detroit control passing) still points at the host, but re-test Miami in an idle
window before Florida's next reprobe pass.

## 2026-07-17 — NEW JERSEY WIRE PASS (Tier 1 state 4 of 17, founder wire order)

**Facilities-floor state — no wireable per-record source survived recon** (all
receipts live pg_net/recon-fetch 2026-07-17). NJ is unusual: the STATE mandates
permit reporting, but the mandated dataset is aggregate-by-design.

### Rejections / not wired (receipts)
- **NJ Construction Permit Data (data.nj.gov w9se-dmra, NJ DCA)** — the one
  statewide mandated dataset (N.J.A.C. 5:23-4.5(d)), fresh monthly (data through
  2026-07-07, updated 07-08), 60-month rolling window. **Rejected: no honest ZIP
  scope exists.** The DCA's own description states: "We do not get property
  address, geocoding, owner names, type of work… What we have here is all we get."
  Columns are municipality code + tax block/lot + fees/status/use-group. Mapping
  municipality→ZIP would be guessed geography (USPS city ≠ NJ municipality;
  townships/boroughs overlap ZIPs) — the Orlando/Somerville class. Logged as a
  possible FUTURE muni-level area enrichment if an authoritative muni→ZIP
  crosswalk is ever adopted (founder decision, non-blocking).
- **Jersey City (data.jerseycitynj.gov — real portal found, Opendatasoft not
  Socrata)**: the 36 permit-tagged assets are a planning-application DOCUMENT
  library (per-case PDFs: staff reports, affidavits, notice packages) — no
  structured per-record ledger to map verbatim. Reject on schema.
- **Newark (data.ci.newark.nj.us)**: 503 Cloudflare bot-challenge to non-browser
  clients on repeated probes — engine-unreachable class (the Tampa precedent).
  Newark's **NewGIN** AGO hub (found via corrected-URL retry) carries only
  environmental/zoning layers (TRI/NJDEP facilities, permitted-use zones) — no
  permit ledger.
- **NJ DCA hub (njdca-data-hub-njdca.hub.arcgis.com)**: "Building Permit Data" /
  "Demolition Permit Data" / "Raw Permit Data" are hub DOCUMENTS whose GeoService
  links point back at the same muni-level DCA reporter page — not feature services.
- **NJGIN state catalog** (6.8 MB DCAT): permit-ish titles are NJDEP air-quality
  facility layers (environmental registries, already covered by the EPA floor),
  a 2018 archive, and DOT status layers — no construction-permit ledger.
- **County hub guesses** (Bergen/Morris/Monmouth/Middlesex/Hudson): domain-not-found
  404s; no first-party county hubs located. → nightly reprobe list.

## 2026-07-17 — CONNECTICUT WIRE PASS (Tier 1 state 5 of 17, founder wire order)

**Facilities-floor state** (receipts: recon-fetch run 29547920571 + pg_net
1995-1997). CT's 169-town home rule means no county governments and no
consolidated per-record permit ledgers anywhere we could find.

### Rejections / not wired (receipts)
- **data.ct.gov (state Socrata, live + fresh)**: every permit hit is an AGGREGATE —
  "Monthly Building Permits Issued by Units in Structure", "Annual Housing Permit
  Data By Town, 1990-2024" (DECD survey, town-level annual counts), CAMA/parcel
  assessor extracts, liquor-license availability by town. No per-record source.
- **Hartford (data.hartford.gov)**: the city's Socrata portal is DECOMMISSIONED —
  the domain now returns "Cannot GET /api/catalog/v1" and the central Socrata
  discovery API returns "Domain not found: data.hartford.gov". Third-party guides
  still cite it (stale).
- **Stamford**: recon domain DNS-dead (fetch failed).
- **New Haven**: city site offers PDF permit applications + a city-plan GIS page —
  no structured ledger.
- **Bridgeport / Norwalk / New Haven hub guesses**: domain-not-found 404s.
→ all on the nightly reprobe list.

## 2026-07-17 — MISSOURI WIRE PASS (Tier 1 state 6 of 17, founder wire order)

**Facilities-floor state** (receipts: recon runs 29548344593/29548658065 + pg_net
1998-2004).

### Rejections / not wired (receipts)
- **Kansas City "Permits - CPD Dataset" (data.kcmo.org ntw8-aacc)** — a perfect
  BLDS-class ledger (native originalzip, lat/lng, per-record CompassKC link,
  permittypemapped) but **STALLED: max :updated_at = 2025-05-09** (14 months;
  confirmed in-data, not just catalog metadata). The companion status-change
  dataset stalled 2024-10. **Top of the nightly reprobe list** — if KCMO revives
  the feed it wires in minutes.
- **St. Louis Regional Data Exchange (rdx.stldata.org, CKAN)** — hosts the city's
  building-permits database (updated ~monthly per the city site) but the host is
  **UNREACHABLE from BOTH egress paths** (pg_net 30s+60s timeouts AND GitHub-runner
  fetch failed ×2) — engine could never fetch it. → nightly reprobe list.
  - ✅ **RE-PROBED 2026-08-05 against governance §0 and the verdict is UNCHANGED — now with the
    mechanism rather than a summary.** The two paths named above are `pg_net` and a GitHub runner;
    **neither is the Deno edge runtime the engine runs on**, which is why this was re-opened. It
    reproduces exactly on all three URLs (`/`, `/api/3/action/status_show`,
    `/api/3/action/package_search?q=permit`), 60 s timeout each, and the timing breakdown is the
    answer: **`DNS time: 70.867 ms, TCP/SSL handshake time: 59929.462 ms, HTTP Request/Response
    time: 0.000 ms`**. DNS resolves in 71 ms; the **TLS handshake consumes the whole 60 s and never
    completes**; the request is never sent. That is a packet **blackhole** — not a `Connection reset
    by peer` (Dayton), not a WAF 403 (Tampa/El Paso), not a DNS failure.
  - **This is NOT the `EDGE_EGRESS_BLOCKED` class, and the distinction is the point.** That verdict
    requires a **positive control** — a path that demonstrably works, as Dayton had (`pg_net` 200 /
    413,143 bytes / 212 features on the exact connector URL). Here **no path returns anything**, so
    there is nothing to justify wiring it to test the edge runtime. Class: **`unreachable`**.
- **St. Louis city's own portal (stlouis-mo.gov/data)**: building permits ship as
  a ~monthly 30 MB Microsoft Access ZIP download — no API, not wireable as data.
- **Springfield (gisdata-cosmo hub, live)**: 0 permit/construction datasets in the
  DCAT (GIS base layers only).
- **St. Charles hub**: CONT_0001 item-inaccessible; **Columbia/Boone + both St.
  Louis hub guesses**: domain-not-found 404s.

## 2026-07-17 — TENNESSEE WIRE PASS (Tier 1 state 7 of 17, founder wire order)

**One metro wired (Nashville) on the existing arcgis connector — zero new code**
(receipts: recon run 29551286796 + pg_net 2005-2010).

### WIRED — nashville-building-permits-issued (ArcGIS, Metro Nashville-Davidson)
- **FRESH**: max Date_Issued **2026-07-15**; hub modified 2026-07-16; 28,790 rows.
- **Platform migration found by corrected-URL retry**: Nashville moved Socrata →
  **ArcGIS Hub** (the old data.nashville.gov catalog path now 404s "Cannot GET",
  and the central Socrata discovery API says Domain not found). The Hub DCAT
  exposes `Building_Permits_Issued_2/FeatureServer/0` on services2.arcgis.com —
  the healthy host class. **Standing answer: a "Cannot GET /api/catalog/v1" from
  a former Socrata domain means PLATFORM MIGRATION, not a dead portal — pull the
  domain's Hub DCAT before rejecting.**
- Issuance ledger (no status column) → Detroit **status_const** pattern, guarded
  `Date_Issued IS NOT NULL`. Native **ZIP** + **Lat/Lon** columns.
- 34-value verbatim Permit_Type_Description domain; **12 construction/land-use
  classes kept** (Residential/Commercial New, Addition, Foundation, Shell,
  Structural Frame, Tenant Finish Out + Demolition); Rehab/storm/fire repairs,
  Roofing-Siding, Signs, Tree Removal, U&O, Change-Contractor, Amend, Moving,
  Temporary dropped at source.

### Rejections / not wired (receipts)
- **Memphis (data.memphistn.gov)**: same "Cannot GET /api/catalog/v1" AND the Hub
  retry finds no permit ledger — the central discovery API has no such domain and
  no Hub DCAT answers. No first-party per-record source found.
- **Chattanooga**: recon domain is a dead Pantheon shell ("No Site Detected").
- **Knoxville hub**: GWM_0003 permission error — the AGO org exists but its hub is
  PRIVATE; **Knox County KGIS**: 401 Unauthorized at the REST root.
- **Shelby / Rutherford hub guesses**: domain-not-found 404s.
→ all on the nightly reprobe list. Memphis/Knoxville ZIPs ship facilities-floor.

## 2026-07-17 — OREGON WIRE PASS (Tier 1 state 8 of 17, founder wire order)

**One metro wired (Portland) on the existing arcgis connector — zero new code**
(receipts: recon run 29557291700 + pg_net 3806-3813).

### WIRED — portland-building-permits (ArcGIS, City of Portland)
- **FRESH**: max ISSUEDATE **2026-06-10**; 36,263 rows. Layer lives on the custom
  **portlandmaps.com/od/rest** AGS host (the recon `portlandmaps.com/arcgis/rest`
  root has an empty top-level `services[]` — the `/od/rest/services/
  COP_OpenData_PlanningDevelopment/MapServer/89` tree is the real one, found via
  the PDX Hub search on gis-pdx.opendata.arcgis.com). Standing answer: when a
  city's AGS root looks empty, search its Hub for the dataset's GeoService URL.
- **No ZIP column** (X_COORD/Y_COORD state-plane + Shape point geometry) →
  `spatial_zip_radius_mi: 3` (envelope on geometry, records keep own points),
  with `out_fields` projection (7 mapped cols).
- 7 STATUS values VERBATIM: Issued + Approved to Issue→approved, Final + Under
  Inspection→operating, Application + Fees Due→proposed, Expired→exclude.
- NEWCLASS (construction axis, 6 values): New Construction / Addition /
  Replacement / First / Move kept; Alteration + null dropped at source. NEWTYPE
  (occupancy: Business/Rowhouse/Duplex/Hotel/Mercantile/…) rides in the title.
- Coverage gated to Multnomah/Washington/Clackamas; the spatial envelope
  self-limits to the city footprint regardless.

### Rejections / not wired (receipts)
- **Eugene / Bend / Medford-Jackson / Washington Co / Clackamas Co hub guesses**:
  domain-not-found 404s. **Salem hub**: GWM_0003 permission error (private).
  No first-party per-record permit source located for those → facilities floor.
→ nightly reprobe list.

## 2026-07-24 — WISCONSIN / MADISON CONNECTOR RESTORATION WIRE PASS

**One connector RESTORED as committed, reproducible config (registry-only — zero
adapter/engine code changes): `madison-planning-projects`** (receipts: pg_net
82715-82721, 82973-82978; golden-set SQL in this section).

### Why a "restoration"
The connector existed ONLY in an uncommitted deployed engine (never in git — pickaxe
`--all -S"madison-planning-projects"` = 0 across both repos; not in any PR; not in the
parked bundle). It produced 2,452 cached records across 20 Dane County ZIPs, then
vanished on 2026-07-17 when the engine was redeployed from committed source
(deploy-edge-functions.yml build; classification: accidental regression / build
omission). The 20 ZIPs froze and aged into `failed_ingest`. This pass reconstructs the
entry from forensic evidence and commits it so a rebuild can never drop it again.

### RESTORED — madison-planning-projects (ArcGIS, City of Madison)
- **Upstream ALIVE + schema intact** (re-verified 2026-07-24, HTTP 200): layer 0
  "Current Planning Project Points" of `maps.cityofmadison.com/arcgis/rest/services/
  Planning/Current_Planning_Projects/MapServer`, esriGeometryPoint, 598 features; all
  identified fields present (RECORD_RecordID / RECORD_Status / Project_Description /
  ProjectURL / DATES_SubmittedDate / APO_ADDRESS_PARTIAL_LINE).
- **Field map recovered by matching live features to cached output** (e.g.
  LNDUSE-2015-00037): case_number←RECORD_RecordID, status_raw←RECORD_Status,
  title←Project_Description, record_url←ProjectURL (100% populated upstream, 0 blank;
  equals the `development.cfm?record={case_number}` template on ALL 502 golden cases →
  template kept as insurance, precision "record"), file_date←DATES_SubmittedDate
  (epoch ms), address←APO_ADDRESS_PARTIAL_LINE, geometry←source point (__lat/__lng).
- **NO ZIP column** → `spatial_zip_radius_mi: 3`, recovered EXACTLY from the golden
  set: box-membership fit over 502 projects × 20 centroids gives R ∈ [3.0026, 3.0028)
  → the engine-standard 3 mi. ArcGIS's own envelope intersect at R=3 reproduces
  per-ZIP membership EXACTLY (53703: 231/231, 53562: 48/48, 53598: 1/1; 0 diff).
- **Status policy — every upstream status enumerated, fail closed**: 13 statuses
  mapped VERBATIM from the golden set (proposed: In Process, Application Under Review,
  Additional Info Required, Waiting for Fees; approved: Final Approval Granted,
  Recorded, "Approved, Final Review Pending", "Approved, Under Final Review", Approved
  and Recorded, Approved Preliminary Plat; operating: "Approval Granted, Completed",
  "Approved, Demolished", "Approved, Constructed" — commas exact) + 4 explicit
  exclusions ("Approval(s) expired" AND "Approval(s) Expired" — the source emits BOTH
  casings and returnDistinctValues showed only one (silently truncated distinct — the
  Mesa $limit lesson, spatial variant); Inactive; Placed on File or Denied — all
  lapsed/dead/denied, all 0-in-golden). Any FUTURE status surfaces as unmapped
  (dropped + reported), never silently bucketed.
- **No type_map** (golden = 100% use_type "unclassified"), **no recency filter**
  (planning projects kept regardless of age; golden spans 2015+), Web_Planning_Project
  omitted ('Y' on all 598 rows — a no-op filter).

### Golden-set comparison (run WITHOUT deploying, via pg_net + SQL)
Golden = the 2,452 cached records (20 ZIPs, 502 distinct cases, frozen 2026-07-17):
- **reproduced: 501/502**; **URL mismatches: 0**; **duplicate case rows: 0**;
  **unmapped: 0**; per-ZIP spot membership identical (3 ZIPs, 0 diff both directions).
- **cache-only: 1** — LNDCSM-2026-00010 ("Approved, Under Final Review" at freeze) is
  ABSENT from today's upstream (city-side deletion since 2026-07-17). Explained; kept
  in cache under last-known-good semantics until the next refresh naturally supersedes.
- **new-only: 2** — LNDUSE-2017-00052 (Final Approval Granted), LNDUSE-2025-00023
  ("Approved, Final Review Pending"): real mapped projects, template-true URLs.
  +0.4% = normal upstream drift over 7 days, not false-positive expansion.
- Current upstream: 598 features → 503 pass the mapped set, 95 excluded by the dead
  statuses, 0 unmapped, 0 blank.

### Tests (committed)
- `test/madison-connector.test.mjs` (CI `unit` job): registry contract, status policy
  (17 enumerated, no dual-bucket, fail-closed), normalization vs the committed
  7-real-feature fixture `fixtures/madison/planning-projects-sample.json` (captured
  live 2026-07-24; stable public records, not a full-payload snapshot), edge shapes.
- `test/arcgis-fixture.test.ts` (discovered by `scripts/run-unit-tests.mjs`, executed in
  the `unit` CI job; 31/31 pass — carto/ckan/csv follow the same pattern at
  `test/{carto,ckan,csv}-fixture.test.ts`): the ACTUAL
  `arcgisForZip` with mocked fetch — coverage gate (Dane yes / Milwaukee no / Utah
  no / 0 fetches out of coverage), spatial envelope params, pagination
  (exceededTransferLimit + resultOffset), deterministic source_ids, dedup, empty
  response (honest 0), ArcGIS error object (quarantined fetch failure, never
  0-success), missing-centroid skip.

### Rollback
Remove the single `madison-planning-projects` entry from
`supabase/functions/get-address-report/jurisdiction-registry.json` (and the two test
files), redeploy via `deploy-edge-functions.yml` — the engine is otherwise byte-
identical; no other connector is touched. Cached Madison records persist under the
collector's last-known-good guard (dev>0 rows are never overwritten by an empty
response), exactly as they persisted after the original regression.

## 2026-07-25 — BATCH 4 (corrected-URL discovery: El Paso TX, Fairfax VA, + 9 counties)

**WIRED — `fairfax-active-site-construction`** (VA / Fairfax). `www.fairfaxcounty.gov/mercator/rest/services/LDS/DevelopmentTracker/FeatureServer/1` ("Active Site Construction - Centroid Point", 2,183 rows, point geometry). Corrected-URL find: Fairfax's server is under `/mercator/`, not a `data.`/`opendata.` host. Freshness gate passed BEFORE wiring — max `last_edited_date` 2026-07-25 (same day), `RECORD_STATUS_DATE` 2026-07-22. `LINK_URL` populated on every row (`IS NULL` count = 0) giving **record-precision** Accela ACA deep links. `RECORD_STATUS` verbatim: Approved 1,170 + Revised 871 → approved; Closed 133 → operating; Denied/Expired/Voided/Withdrawn/Revised-Pending Customer → exclude. 9 of 11 `APPTYPEALIAS` plan types kept (Bond Reduction/Bond Extension dropped at source). Spatial ZIP scoping — `ZIP_CODE` NULL on 457/2,183 (21%) and mixes 5-digit with unpunctuated ZIP+4. No `recency_days` on purpose: the county already scopes the layer to active construction; a 365d cut on `SUBMITTED_DATE` would keep only 371 of 2,183. **Production result: 46 of 47 modeled Fairfax ZIP pages, 8,112 records, 0 missing record_url, 0 missing coords, 100% record-precision URLs.**

**REJECTED — El Paso TX `gis.elpasotexas.gov` (WAF blocks the Supabase edge runtime).** Wired and deployed, then **retired the same day** on measured production evidence. The city's own ArcGIS Server (v11.3, `Planning/NewResidential` FeatureServer layer 1, 42,677 rows, 605 in the trailing 365d) answers **pg_net with 200** but returns **HTTP 403 to the edge-function runtime** on the identical query — recorded verbatim in the run report for all 143 El Paso ZIPs: `"fetch failed: HTTP 403 for https://gis.elpasotexas.gov/arcgis/rest/services/Planning/NewResidential/FeatureServer/1/query?..."`. Result was `fetched: 0, emitted: 0` on every ZIP. **This is the Tampa precedent** (FLORIDA WIRE PASS: live + fresh on the city's own server, identical URL 200 from pg_net, WAF 403s edge egress by IP range). The entry was removed so the daily refresh does not fire 143 doomed requests; El Paso goes on the **nightly reprobe list**. Not a schema or config problem — the source is well-shaped and would be wireable if egress were allowed.

**REJECTED — El Paso `Planning/NewCommercial`** (11,322 rows / 524 in 365d): a groupBy over the 365d window returns a **single blank `Record_Typ` group** (n=524) and non-blank `Descriptio` count = **0**. No title source and nothing to classify or whitelist — every record would render as a bare permit number with `use_type: unclassified`. Failed the gate independently of the 403.

**Counties investigated this batch with firm verdicts (9):**
- **Dallas TX** — `gis.dallascityhall.com` + `egis.dallascityhall.com` live (v10.91/10.61). All public folders evaluated: `Pbw_public/ROWMSPermits` is right-of-way work by its own service description ("construction in public right-of-way, including the street, median and parkway") — street cuts, not building development; `sdc_public` carries CityProperty/Zoning/PD_SUP_Search (zoning polygons, no permit ledger); `Crm_public` is geocoders only. **No building-permit layer exposed.**
- **Dallas County TX** — `gis.dallascounty.org` fails TLS ("SSL peer certificate or SSH remote key was not OK").
- **Worcester MA**, **Allegheny PA**, **Orange CA** (`gis.ocgov.com`) — DNS failure on the `gis.` host; `gis.santa-ana.org` 404.
- **Oklahoma City OK** — Incapsula WAF shell.
- **Sedgwick KS (Wichita)** — HTML app shell, no REST root.
- **El Paso TX**, **Fairfax VA** — as above.

**Deferred, not counted as evaluated (2):** Suffolk County NY (`gis.suffolkcountyny.gov` returned 403 "Suffolk County Server Maintenance" — retry later), Westchester NY (GeoHub v2 live; the DCAT feed probe returned no response).

**Leads discovered but not evaluated (next batch):** Fairfax `LDS/PLUSApprovedSiteRecords`, Fairfax `DevelopmentTracker` layer 0 "Data Center Development" (polygon; directly relevant to the data-center tier), layers 3-5 (Recent Building Permits / Certificate of Occupancy).

**Standing answer added: a source that passes every schema gate can still fail on EGRESS.** pg_net reachability does NOT prove edge-runtime reachability — the two use different IP ranges and municipal WAFs block them differently. The recon path (pg_net) and the production path (edge function) must both be proven before a source counts as wireable. El Paso and Tampa are the two known instances.

## 2026-07-25 — BATCH 5 (final corrected-URL batch; campaign concluded)

Scope was restricted to leads already discovered in Batch 4 — no broad discovery of new counties.

**WIRED — `fairfax-recent-building-permits`** (VA / Fairfax). `LDS/DevelopmentTracker/FeatureServer/4` ("Recent Building Permits - Centroid Point", 11,325 rows, point geometry). Same host already proven edge-runtime-reachable by `fairfax-active-site-construction`, so the egress gate that killed El Paso is satisfied. Freshness: `last_edited_date` 2026-07-25 (same day). `LINK_URL IS NULL` = 0 → record-precision Accela **Building** deep links. 7-value `RECORD_STATUS` and 4-value `APPTYPEALIAS` mapped verbatim; `recency_days` 365 (3,964 of 11,325 — unlike layer 1 this IS an issuance ledger reaching back to 2021). Title leads with `APPTYPEALIAS` because `PROJECT_NAME` is blank on 1,921 rows (17%). **Yield note: Fairfax was already 46/47 pages populated by layer 1, so this is a records/completeness gain (P3), not newly populated pages (P1).**

**REJECTED — every remaining Fairfax layer, all POLYGON.** The arcgis connector flattens POINT geometry only (`f.geometry.x/y`), so a polygon layer produces no coordinates, no markers, and degrades every record to area scope: layer 0 `Data Center Development`, layer 2 `Active Site Construction - Parcels` (duplicate of the wired layer 1 in parcel form), layer 5 `Recent Building Permits - Parcels` (duplicate of the wired layer 4), layer 6 `Certificate of Occupancy`, and `LDS/PLUSApprovedSiteRecords`. Layer index 3 does not exist. **Standing answer: a "- Parcels" twin of a "- Centroid Point" layer is the same records in polygon form — never wire both, and never wire the polygon one.**

**REJECTED — Westchester County NY (75 dev-empty ZIPs).** Corrected-URL retry DID find the real server — `giswww.westchestergov.com/arcgis/rest/services` (ArcGIS Server 11.5), after `data.westchestergov.com` and `gis.westchestergov.com` both failed DNS and the Hub DCAT 404'd ("A domain record with hostname = gis-westchestercountygis.opendata.arcgis.com does not exist"). But **both permit-bearing folders are access-restricted**: `Municity5` (the county's Municity permitting system) and `DOH_Permit` each return `{"error":{"code":499,"message":"Token Required"}}`. The public folders carry no permits — `LocalMunicipality` is MS4 viewers / imagery / conservation-area reference maps, `Hosted` is a single Priority Waterbody List. Buffalo precedent (restricted views). → nightly reprobe list.

**REJECTED — Suffolk County NY (107 dev-empty ZIPs).** `gis.suffolkcountyny.gov` still returns HTTP 403 behind a "Suffolk County Server Maintenance" page (unchanged from Batch 4); `gis2.` and `maps.suffolkcountyny.gov` both fail DNS; the ArcGIS Online group search surfaces only unrelated items (a Peconic Estuary education group). → nightly reprobe list.

**CAMPAIGN CONCLUDED.** Batch 5 produced ~0 newly populated ZIP pages against a 20/day and 40/batch threshold; Batch 4 was below the discovery-efficiency threshold. Two consecutive batches below threshold → the corrected-URL ArcGIS campaign is closed. The known-lead pipeline is empty: both deferred counties are firmly rejected and every Fairfax layer is evaluated.

---

## 2026-07-27 — TEXAS DEV-COVERAGE PASS (Collin / Denton / Montgomery / Fort Bend / El Paso)

Scope: the five Texas counties carrying the most facilities-only ZIP pages (El Paso 145,
Denton 32, Collin 28, Montgomery 22, Fort Bend 21). Recon by `pg_net` (the sandbox has no
egress). One source wired; the rest rejected with receipts below.

### WIRED — `frisco-active-building-permits` (Collin + Denton)

City of Frisco's own ArcGIS Server, layer 1 of `Public/External_Planning_and_Zoning`.
**READY — config only, no code change.** Full evidence lives in the entry's `_receipts` in
`jurisdiction-registry.json`; the load-bearing facts:

| Gate | Evidence |
|---|---|
| First-party | `maps.friscotexas.gov` — the city's own server |
| Geometry | `esriGeometryPoint`, returned in wkid 4326 |
| Freshness | newest `Issued_Date` **2026-07-24** (3 days before wiring), oldest 2022-05-04, **86 issued in the trailing 30 days**; layer is the city's **active** working set, 753 rows |
| Status vocabulary | live groupBy → `ISSUED = 753` of 753 (single verbatim value) |
| Type vocabulary | live groupBy → Single Family Residential 503, Commercial 226, Multi-Family Residential 22, School 2 — all four kept, **0 unclassified**, no trade noise to drop |
| `record_url` | per-record eTRAKiT deep link in `Hyperlink` → **record precision** |
| ZIP scoping | `Address` is street-only, no ZIP in the schema → `spatial_zip_radius_mi: 3` (Denver/Minneapolis/Chicago pattern) |

**Two traps avoided, both on existing standing answers.** (1) `Issued_Date` is
`esriFieldTypeString` in `M/D/YYYY`, so `recency_days` is **deliberately absent** — it emits a
`>= DATE 'yyyy-mm-dd'` literal against a string column (the Anaheim standing answer), and
`M/D/YYYY` does not string-compare chronologically either. `isoDay()` already parses `M/D/YYYY`
(`arcgis.ts:541`), so `file_date` normalizes with no code change.

**Measure freshness on the PARSED date, never on a server-side sort of a string date column.**
`orderByFields=Issued_Date DESC` on this layer returns `12/31/2025` — a *lexical* max, since
`"12/…"` sorts above `"7/…"`. The true chronological max is **2026-07-24**, read from the parsed
`file_date` in the live cache. An earlier draft of this receipt quoted the lexical value and
understated the source's freshness by seven months. (2) The AGO search hit pointed
at `mapcache.friscotexas.gov`, which **does not resolve** — the live host was found by walking
the city's own app item → web map → `operationalLayers`, not by guessing a URL.

**New standing answer: a dead host in an AGO search result is not a dead source.** AGO item
`url` fields go stale when a city migrates servers. Walk the owning app/web map to its
`operationalLayers` before rejecting — that is how Frisco was recovered after its search-result
host failed DNS.

**Measured ZIP lift** — all 753 points fetched and run through the connector's own
`envelopeFor(lat, lng, 3)` against `zip_centroids`. 8 pages, every one currently at
`dev_markers = 0`:

| ZIP | Page | County | Permits in envelope |
|---|---|---|---|
| 75035 | Frisco (75035) | Collin | 278 |
| 75034 | Frisco (75034) | Collin | 221 |
| 75036 | Frisco (75036) | Denton | 221 |
| 75078 | Prosper (75078) | Collin | 147 |
| 75056 | The Colony (75056) | Denton | 67 |
| 75024 | Plano (75024) | Collin | 43 |
| 75033 | Frisco (75033) | Denton | 21 |
| 75025 | Plano (75025) | Collin | 13 |

Coverage declares **both** Collin and Denton because the City of Frisco straddles the county
line — confirmed against our own rows (75034/75035 are Collin pages, 75033/75036 are Denton).

### REJECTED — Denton County `gis.dentoncounty.gov` `DEV_Permits` (STALLED)

The county's own server is live (ArcGIS 11.5) and the layer is well-shaped — point geometry,
56,500 rows, `PermitType`/`DateReceiv`/`PermitStat`. It is **frozen**: `max(DateReceiv) =
1686286800000` = **2023-06-09**, on both the MapServer and FeatureServer copies, matching the
layer's own title `Development Permits (1/05-7/23)`. Worcester/KCMO precedent. → nightly reprobe
list. Sibling services (`CityETJPermits_GC`, `ZoningPermits_GC`, `OSSFPermits_GC` septic,
`Floodplain_PermitApp`, `UTILITY_Permits`) are utility/septic/floodplain paperwork, not
development records.

### DECISION NEEDED — McKinney `EnergovRecords` (Collin)

`maps.mckinneytexas.org/mckinney/rest/services/MapServices/EnergovRecords` is live, first-party
Tyler EnerGov (the Ann Arbor precedent), both layers point geometry. Neither layer is wireable
as-is:
- **Layer 0 `Energov Records`** — 328,727 rows and **no date column at all** (`MODULE`,
  `ENT_NUMBER`, `ENT_WORK_CLASS`, `ENT_DESCRIPTION`, `ENT_STATUS`, `ENT_PARCEL`, `ENT_MA1/2`).
  Undated records cannot be honestly dated or aged out. Baltimore-city precedent — a founder
  call, not a config gap.
- **Layer 1 `Active Construction`** — clean vocabulary (`permit_number`, `permit_status`,
  `permit_type`, `description`, `project`, `main_address`) but its only date is
  `last_inspection_date`, which is **not** a filing or issuance date. Presenting it as
  `file_date` would mislabel the record.

Logged, non-blocking. Also carries engineer name/email/phone columns — project them out with
`out_fields` if it is ever wired.

### REJECTED — Fort Bend County (access-restricted)

Org is real (`fbcgis` / `HfQs2ClqmipKpmFK`, "Fort Bend County GIS"). Its **"Fort Bend County
Permitting"** app's web map (`310f18d4ac5246199976396c933a977f`) returns
`{"error":{"code":403,"messageCode":"GWM_0003","message":"You do not have permissions to access
this resource"}}` — Westchester/Buffalo restricted-item precedent. The org's public services
carry no permit records: `Subdivisions`, `All_Subdivisions`, `Subdivision_Alias`,
`Development_Agreement` are boundary/reference layers. The county's own
`arcgisweb.fortbendcountytx.gov` answers `{"status":"error","messages":["Could not access any
server machines"]}`. Sugar Land (`gis.sugarlandtx.gov`) fails DNS. → nightly reprobe list.

### REJECTED — Montgomery County (no first-party source found)

No first-party per-record permit source. `gis.cityofconroe.org` → 404;
`gis-cityofconroe.opendata.arcgis.com` → Hub domain does not exist. The AGO searches surfaced
only third-party lookalikes — a Lee & Associates broker layer ("New Houston Developments") and,
for the generic permit query, `comadmin_comgis` "Permits", which is **Midland, Texas**
(`allowedRedirectUris: https://maps.midlandtexas.gov/portal/`), not Montgomery. Cross-city
lookalike class — the same trap as the Calgary/WA and Kent DE/RI hits.

### STILL BLOCKED — El Paso (unchanged, re-probed)

`gis.elpasotexas.gov/.../Planning/NewResidential/FeatureServer/1` re-probed 2026-07-27: **200
from pg_net** (`currentVersion 11.3`), confirming the source is alive and well-shaped. The
blocker is unchanged and is not ours to fix from config — the WAF 403s the Supabase
edge-runtime IP range. Stays on the nightly reprobe list; still the single largest TX prize at
**145 pages**.

### Also rejected on egress/DNS (URL-guess round, no leads lost)

`gis.plano.gov` DNS · `maps.cityofallen.org` TLS handshake timeout · `data.plano.gov` DNS.
Plano's 43+13 pages are already served by the Frisco entry's envelope.

---

## 2026-07-27 — UTAH / ARIZONA MAPS COVERAGE PASS (5 sources wired)

Scope: complete UT/AZ Maps Page source coverage per the `0032Maps.IngestFeedInventory.xlsx`
research brief. Recon and every receipt below via `pg_net` (the sandbox has no egress — a
`curl` to `arcgis.com` and to `data.mesaaz.gov` both return `000`). Five sources wired, all
first-party, **config only — no connector, engine or schema change.**

### FINDING FIRST — the workbook's "Live" is coverage-gate based, not record based

The brief opens with Utah 65/310 and Arizona 136/364. Those are **county-coverage** counts:
`slc-planning-petitions` declares `{AZ→no, UT/Salt Lake}` so all 36 Salt Lake ZIP pages counted
as Live, and the three Maricopa sources made all 136 Maricopa ZIP pages count. The task defines
Live as *"the Maps Page has actual source data populating the satellite, street, and focus
maps."* Measured that way against `development_reports` (all 674 UT/AZ rows refreshed
2026-07-27, so this is fresh truth, not stale cache):

| | Workbook "Live" | **Actual ZIPs with registry records** |
|---|---|---|
| Utah | 65 / 310 | **16 / 310** (slc 12, provo 4) |
| Arizona | 136 / 364 | **38 / 364** (mesa 25, scottsdale 13, tempe 5; distinct after overlap) |

Query of record: `communities` (level='zip') joined to `development_reports`, counting sites
whose `source_registry_id`/`source_id` is non-null. EPA-FRS facilities are excluded from that
count, per the brief's instruction not to let the facilities floor mark a state complete.

### Existing 5 UT/AZ entries — verified present, endpoints live

No duplicates created; all five were already in `jurisdiction-registry.json` and all five
answer `returnCountOnly` / `$select=count(1)` with HTTP 200:

| registry_id | live record count |
|---|---|
| `mesa-building-permits` (socrata) | 155,543 |
| `scottsdale-building-permits` | 288,061 |
| `tempe-building-permits` | 19,938 |
| `slc-planning-petitions` | 3,113 |
| `provo-planning-applications` | 196 |

### WIRED — the five new sources

Full evidence lives in each entry's `_receipts` in `jurisdiction-registry.json`. Load-bearing facts:

| registry_id | Coverage | Records | ZIP scoping | record_url | Freshness |
|---|---|---|---|---|---|
| `tucson-commercial-building-permits` | AZ/Pima | 4,805 | native `POSTALCODE` (29 ZIPs) | **record** (Tyler EnerGov `CSS_URL`) | ISSUEDATE 2026-07-24 |
| `tucson-residential-building-permits` | AZ/Pima | 19,388 | spatial 3 mi (no ZIP column on this layer) | **record** (`CSS_URL`) | ISSUEDATE 2026-07-24 |
| `gilbert-energov-permits` | AZ/Maricopa | 214,662 | native `AddressZip` | dataset | 362 issued 07-01..07-27 |
| `casa-grande-active-development-sites` | AZ/Pinal | 86 | spatial 3 mi | dataset | Submit_Date 2025-12-12 (see note) |
| `udot-active-projects` | UT statewide | 2,145 (358 active) | spatial 3 mi | dataset | dataLastEditDate 2026-07-27 |

All status and type vocabularies were read from **live groupBy** and copied verbatim; unlisted
values fail closed. Kept-vs-dropped rationale, per-value counts, and the enumeration method are
in each `_receipts`.

**Smoke refresh through the live deployed engine** (8 ZIPs, pg_net → `get-address-report`,
all HTTP 200). Every new source emitted records, and the anti-fabrication + map-render
invariants held across all 2,070 emitted records:

| Source | records | missing `record_url` | missing coords |
|---|---|---|---|
| `tucson-residential-building-permits` | 1,377 | 0 | 0 |
| `tucson-commercial-building-permits` | 423 | 0 | 0 |
| `gilbert-energov-permits` | 204 | 0 | 0 |
| `casa-grande-active-development-sites` | 54 | 0 | 0 |
| `udot-active-projects` | 12 | 0 | 0 |

`development` counts on those ZIPs: 85719 → 1,097 · 85705 → 741 · 85295 → 204 · 85122 → 54 ·
84302 → 34 · 84414 → 18. (84341 Logan and 84770 St. George returned 0 — no UDOT project within
3 mi; honest empties, not failures.) **0 records lack coordinates, which is what makes them
renderable on the satellite, street and focus map views** — all three read the same
`MAP_SITES` dataset, so a point that renders in one renders in all three.

Two evidence-driven corrections made during the pass:
* **UDOT `file_date` `start_dat` → `created_dt`.** `start_dat` is populated on only 43 of the
  358 active projects; the first smoke refresh emitted 11 of 12 records with no `file_date`.
  Live non-null counts over the active set: `created_dt` 358/358, `epm_plan_start_date` 65,
  `start_dat` 43, `advertise_date` 27, `est_compl_dat` 2. `column_map` arrays JOIN values
  rather than falling back (`readCol`, `sources/arcgis.ts`), so a multi-field date fallback is
  not available — one field must be chosen.
* **Tucson `file_date` = `APPLYDATE`, not `ISSUEDATE`.** APPLYDATE is populated pre-issuance,
  so in-review permits keep a date and stay visible; ISSUEDATE rides as `decision_date`.

**Casa Grande freshness, stated honestly:** this is a curated *active-projects roster*, not an
issuance ledger. `Submit_Date` is the application date and the newest is 2025-12-12. Multi-year
site projects legitimately carry older submit dates, so no recency window is applied and no
freshness claim beyond that date is made. It is wired because it is the only wireable
first-party per-record source found for Pinal County.

### Rejections / not wired (receipts)

* **ArcGIS Online `search` with a `bbox` does NOT geo-filter.** Scoped attempts for UT
  (`bbox=-114.1,36.9,-109.0,42.1`) and AZ (`bbox=-115.0,31.3,-109.0,37.0`) returned **identical**
  result sets containing Louisville KY, Charlottesville VA, Oakville Ontario, Kisumu Kenya and
  New Zealand fire permits. This confirms the existing standing answer (unscoped AGO search
  returns cross-org lookalikes) and extends it: **`bbox` is not a substitute for `orgid:` scoping.**
  Discovery was redone against per-portal DCAT catalogs instead.
* **Pima County `Development Permits` / `Development Plans`** (`gisdata.pima.gov/arcgis1/…/LandRecords/MapServer/7` and `/8`,
  1,373 and 5,603 rows, both modified 2026-07-27) — live and first-party, but **`esriGeometryPolygon`**.
  The arcgis connector flattens **point** geometry only (`f.geometry.x/y` → `__lat/__lng`,
  `sources/arcgis.ts`), so polygon rows would carry no coordinates and could not render as map
  markers. Not wired rather than add a `returnCentroid` connector branch; the City of Tucson
  point layers cover the county's population centre. Logged as the candidate if polygon support
  is ever added.
* **Pinal County `Accela` FeatureServer** (`gismaps.pinalcountyaz.gov/webapps/rest/services/Accela/FeatureServer`,
  the documented recon lead) — **DNS failure** from pg_net and from the sandbox. Casa Grande's own
  server was used for Pinal instead.
* **Salt Lake County open data** (`gisdata-slco.opendata.arcgis.com`) — DCAT live; the only
  development-adjacent dataset is "Salt Lake County Subdivisions", **modified 2019-11-21**, no
  permits. Rejected on staleness + wrong shape.
* **UGRC / Utah SGID statewide** (`opendata.gis.utah.gov`, 3.1 MB DCAT) — carries **no** local
  building-permit or planning-application dataset. Its "permit" datasets are environmental
  (DAQ air permits, groundwater, MS4 stormwater, uranium mines). Correctly rejected for this
  capability.
* **UPlan `Permits` service** (`…/Permits/FeatureServer/0`) — only **179** active records
  statewide, and a **data defect**: its `latitude` column repeats the LONGITUDE value
  (observed `latitude: -111.88967`, `longitude: -111.88967` on the same row). Not wired; the
  sibling `All_Projects` layer (2,145 rows, trustworthy point geometry) was wired instead.
* **Yavapai County** `gis.yavapaiaz.gov` — server live, but its only Development-Services
  service (`ServicesDeptDS/DS_OpenGov`) exposes parcels, flood zones, zoning, inspection areas
  and boundaries. **No permit layer.**
* **Chandler / Peoria / Glendale (AZ)** — DCAT catalogs live; the only development-adjacent
  items are boundary/zoning/general-plan polygons and Chandler's "Subdivisions" (2022-05-31).
  No per-record permit dataset. Gilbert was the one Maricopa portal that carried one.
* **Rejected on DNS / 404 (URL-guess round, no leads lost):** `gis.washco.utah.gov` DNS ·
  `gis.ogdencity.com` DNS · `maps.laytoncity.org` DNS · `gis.co.weber.ut.us` DNS ·
  `maps.daviscountyutah.gov` DNS · `gis.loganutah.org` timeout · `gis.yumaaz.gov` DNS ·
  `gis.mohave.gov` 403 · `maps.sgcity.org/arcgis/rest/services` 404 (host is an Experience
  Builder app, `SGCityMaps`, not a REST root) · `gis.flagstaffaz.gov/server/rest/services` 404 ·
  `map-flagstaff.opendata.arcgis.com` DCAT 500 "Item does not exist". **Lehi** (`maps.lehi-ut.gov`)
  resolves and is a real ArcGIS root, but its folders are AssetManagement / Hosted / Utilities /
  Water — no planning or permits. All added to the nightly reprobe list.

### Coverage still open after this pass

Utah remains the harder state: no first-party per-record **building-permit** source was found
for St. George/Washington, Ogden/Weber, Layton/Davis, Logan/Cache, Park City/Summit or Cedar
City/Iron. Those counties are served by `udot-active-projects` (transportation infrastructure)
plus the EPA facilities floor only. Arizona's remaining dark counties — Navajo, Coconino,
Mohave, Cochise, Yuma, Santa Cruz, Apache — likewise have no wireable first-party per-record
source found in this pass. No entry was created for any of them: **an unusable source is
documented, not wired.**

---

## POLYGON / POLYLINE GEOMETRY PASS (2026-07-27) — connector change + 5 sources wired

Scope: the nine polygon/polyline sources in the `0036` workbook, plus the ArcGIS connector
support they need. Before this pass the connector flattened **point geometry only**
(`f.geometry.x` / `f.geometry.y`), so a polygon or polyline layer produced records with no
coordinates — listed, but never pinned on the 2D / satellite / focus views.

### Connector change (`sources/arcgis.ts`) — purely additive

`featurePoint()` resolves a feature's pin from the feature's **own** geometry:

1. point `{x,y}` — the pre-existing path, unchanged (asserted byte-for-byte);
2. the server's polygon centroid, when `returnCentroid` was honored;
3. polygon `rings` → the area-weighted (shoelace) centroid, signed so holes subtract and
   multipart polygons combine;
4. polyline `paths` → the point at half the cumulative length of the longest path — a point
   that lies **on** the line.

No geometry still yields no coordinates: the record stays area-scoped rather than acquiring a
fabricated pin.

**The derived centroid is not an approximation of convenience.** On the two layers that
publish both, it reproduces ArcGIS's own `returnCentroid` to **2.6e-5°(~2.9 m)** and
**8.3e-6°(~0.9 m)** — the residual being planar-degree vs geodesic arithmetic. Receipts:
`clark-county-active-projects` server `{x:-115.15351077017141, y:36.1032081087714}`;
`douglas-county-major-projects` server `{x:-119.82057133657315, y:39.049196864125506}`.

**Standing answer — `returnCentroid` is OPT-IN per entry (`return_centroid`), never derived
from "geometryType is not point".** Live probes found three distinct behaviors:

| behavior | layers (live) | receipt |
|---|---|---|
| **hard 400** | `txdot-projects-info-all` (polyline) | HTTP 200 body `{"error":{"code":400,…"Return geometry centroid is only supported on layer with polygon geometry type."}}` |
| **silently ignored** | Houston PlatTracker 0+1, Harris Plats, Fort Worth zoning, NRH zoning, Washoe Accela | rings returned, **no** `centroid` key |
| **honored** | Clark County Active Projects, Douglas County Major Projects (hosted AGO FeatureServers) | `centroid:{x,y}` alongside the rings |

So the literal rule "if geometryType is not `esriGeometryPoint`, add `returnCentroid=true`"
would have **broken the statewide TxDOT source outright**, and would have pinned only 2 of the
9 sources even where it succeeded. The ring/path derivation is what actually carries them.

Regression: `test/arcgis-geometry.test.mjs` drives the **shipped** connector (imported, not
re-implemented) over `fixtures/arcgis/polygon-centroid-sample.json` — a real captured feature
with its server centroid — plus hole / multipart / winding / degenerate / polyline cases. It
needs Node's type stripping, so `unit-tests` CI moved 20 → 22.

### Wired (5)

| registry_id | layer | geom | rows | status vocab | freshness |
|---|---|---|---|---|---|
| `txdot-projects-info-all` | TxDOT_Projects_Info_All/0 | polyline | 85,422 | 16 `PROJ_STG` verbatim | `LAST_PROJ_UPDATE_DT` 100%, max 2026-07-25 |
| `houston-plat-applications` | PT365_PLAT_MAPPING/1 "Plat Applications by Type" | polygon | 36,774 | 6 `AppStatus` (sums exactly) | `AppSubmitDate` 100%, max 2026-07-27 |
| `harris-county-plats` | Plats_NonHouston_SV/0 | polygon | 573 | 6 `PlatStatus` (padded → trimmed) | 135 received since 2025-01-01 |
| `fort-worth-zoning-cases` | Zoning_case_service/12 | polygon | 96 | `ACTION_` Approved 4 / Denied 1 | max `ZC_DATE` 2026-08-12 (future hearing) |
| `clark-county-active-projects` | Active_Projects/0 | polygon | 236 | 5 `PROSTATUS` (sums exactly) | `EditDate` 2026-07-27 |

All five: no ZIP column → `spatial_zip_radius_mi: 3`; no per-record URL column →
`record_url_precision: "dataset"` on the verified machine endpoint (Boulder/Philadelphia
precedent) rather than a templated guess. `clark-county-active-projects` is the only entry
carrying `return_centroid: true`. Full per-entry evidence lives in each entry's `_receipts`.

**`txdot-projects-info-all` known display characteristic** (documented, not a defect): the
spatial envelope selects any project whose line *intersects* the ZIP, so a long corridor
project can pin at its own midpoint several miles from the ZIP page it appears on. The pin is
a real point on the real published geometry and the record genuinely crosses the ZIP.
`verify-geocodes` does not fence it — source-supplied geometry carries no `match_type`
(`scripts/verify-geocodes.mjs:208`).

### NOT wired — 4 rejections with receipts

- **`HOU-DP` — PT365_PLAT_MAPPING layer 0 "Final Plats" (25,777): a proven SUBSET of layer 1.**
  Wiring both would have emitted ~25,777 Houston plats **twice** on every Houston page — the
  exact duplicate class engine v22 was built to remove, and one its exact-identity dedup would
  **not** catch, because the two entries carry different `source_registry_id`/`source_id`.
  Proof: layer 0's five newest AppIds (93355, 93350, 93342, 93340, 93339) all return from layer 1
  with identical AppNos; both share min AppId 40410; in the window AppId 93000–93500 layer 0 has
  172 rows to layer 1's 361; and layer 1 equals-or-exceeds layer 0 on every shared AppCode
  (C2R 10,880 vs 10,826 · C3F 8,369 vs 8,360 · C2 5,782 vs 5,755 · SP 778 vs 775 · C1 51 vs 46 ·
  VF 15 vs 15) while adding five codes layer 0 lacks.
- **`WSH-BP` — Washoe County `Accela/AccelaWashoe/23`: STALLED at 2016-10-27.** `DATE_` is the
  layer's only date field, populated 265,039/265,039, and its live max is **2016-10-27** — nearly
  ten years stale. Schema was otherwise excellent (51 verbatim `STATUS` values, 139 `TYPE` values,
  a clean 28-value building/land-use whitelist live-verified at 77,662 rows). Rejected on freshness
  alone → nightly reprobe list. *(Fort Lauderdale / Worcester / St. Paul precedent.)*
- **`NRH-PC-001` — North Richland Hills `Zoning/MapServer/0`, live name "Special Use Permit"
  (196): no status column and no date column.** Fields are `CODE, DL, ORD, NAME, NAME2, ANNO,
  CASENUM` only (194/196 carry `ORD` + `CASENUM`). The records are *adopted zoning overlays* from
  the 1990s (live sample: ORD 2244–2621, CASENUM `PZ 97-41` … `PZ 98-30`), not active development
  filings. There is nothing to map to a bucket, and `status_const` would be inventing a status
  string the source never publishes.
- **`DGL-DP` — Douglas County NV Major Projects (39): free-text prose in `Status`, and content
  frozen ~2020.** `Status` is not a vocabulary — live values include *"Tentative Approval for
  Phases 3 and 4 granted by Board of Commissioners- May 5, 2016 \r\n30 lots recorded July 2017
  (Ph 3)"* — ~18 distinct sentences across 33 non-null rows, 6 null. `Type` is null on 20 of 39,
  `YearApproved` is a STRING whose max is the literal `"Multiple"`, and a column named
  `LotsBuiltOutThru062020` dates the content. No verbatim status→bucket mapping is possible
  (San Jose `"30"` precedent). Rejected despite being one of only two layers that honor
  `returnCentroid`.

### `SA-PC` — out of scope by instruction
Not probed and not wired: it is an ArcGIS **Table** (no geometry), so it is not part of this
polygon/polyline pass.

### Live go-live smoke (deployed engine, 2026-07-27)

Deployed via `deploy-edge-functions.yml` (run 30312463714, green), then six cached ZIPs were
re-run through the live function with `net.http_post` — all **HTTP 200** — and persisted with
`dev_refresh_collect()`.

| ZIP | county | sourced records | from the new sources | registry_ids present |
|---|---|---|---|---|
| 76104 | Tarrant | 528 | 41 | `fort-worth-development-permits`, **`fort-worth-zoning-cases`**, **`txdot-projects-info-all`** |
| 76110 | Tarrant | 503 | 38 | `fort-worth-development-permits`, **`txdot-projects-info-all`** |
| 78617 | Travis | 443 | 20 | `austin-site-plan-cases`, `austin-subdivision-cases`, **`txdot-projects-info-all`** |
| 89101 | Clark NV | 369 | 26 | **`clark-county-active-projects`**, `clv-planning-cases`, `las-vegas-building-permits` |
| 89106 | Clark NV | 330 | 15 | **`clark-county-active-projects`**, `clv-planning-cases`, `las-vegas-building-permits` |
| 77393 | Harris | 35 | 35 | **`txdot-projects-info-all`** — page lifted off the facilities floor for the first time |

**The invariant that proves this build did its job: across every record emitted by the three
new sources — 132 TxDOT (polyline), 41 Clark (polygon), 2 Fort Worth (polygon) — there were
0 missing `record_url` and 0 missing coordinates, all `scope: "point"`.** Before this change a
polygon or polyline layer could only ever produce coordinate-less records. Coordinate spreads
are geographically correct (TxDOT lat 30.128–32.792 spanning Austin→Fort Worth; Clark
36.072–36.210 over Las Vegas; Fort Worth 32.714–32.765). Cache-wide for the six ZIPs:
**0 sourced sites missing coords, 0 missing URL.**

`fort-worth-zoning-cases` appears on 76104 and not 76110, as expected — only 5 of its 96 rows
carry a decided `ACTION_`, the rest fail closed.

### ⚠️ Open follow-up — Harris County has ONE modeled ZIP page, so the two Harris sources have no surface

`houston-plat-applications` and `harris-county-plats` are correctly wired but emitted **0**
records in the smoke, and the reason is a **communities-model gap, not a wiring bug** (it is
explicitly *not* the Arlington/`harris-county-permits` missing-ZIP-scoping class, which
quarantined at 0 everywhere):

- Harris County has exactly **1** `level=zip` community with a cached report — **77393** — whose
  pinned centroid is **30.329, −95.4635**: Conroe, roughly 50 miles north of Houston and outside
  Harris County altogether (it is a P.O.-type ZIP). A 3-mile envelope there legitimately contains
  no Houston plats. For comparison Tarrant has 99, Travis 86, Clark 76.
- Both entries return real data over real Houston/Harris geography. Live envelope probes:
  **5,542** plat applications within ±3 mi of downtown Houston (29.7604, −95.3698), and **61**
  Harris plats in the wider county box — both `esriGeometryPolygon` with rings, and with statuses
  from the mapped vocabulary (`Action Form Completed`, `Historical Plat`, `Pre-Recordation Plat`).

The unlock is a **Harris County ZIP expansion** — the same structural fix already applied for the
NYC boroughs, Boston/Suffolk and Philadelphia County. Until then both entries sit dormant and
cost nothing (the coverage gate keeps them off every non-Harris page). Logged, not blocking.

---

## POLYGON WIRE PASS #2 (2026-07-27) — NDOT · Dallas SUPs · Henderson ×2 (registry 81 → 85)

Config only. All four are polygon layers riding the `featurePoint()` centroid path shipped in
the previous pass — no connector, engine or schema change.

| registry_id | coverage | rows | status vocab | type vocab |
|---|---|---|---|---|
| `nvdot-project-boundaries` | statewide NV | 563 | `status_const` (Record_Type is a data-format descriptor) | 26 `Project_Type` → Utility |
| `dallas-specific-use-permits` | TX/Dallas | 1,338 | 3 verbatim `STATUS` (2 real + case variant) | **525** `SPECIFICUSE` |
| `henderson-residential-permits` | NV/Clark | 28,391 | 9 verbatim `STATUS` (+null fails closed) | 2 `CASETYPE` → Residential |
| `henderson-commercial-permits` | NV/Clark | 8,490 | 9 verbatim `STATUS` (+null fails closed) | 14 `CASETYPE` |

Every vocabulary was enumerated live and **each set sums exactly to its layer count**.

### Four corrections to the wiring brief, all live-verified

- **NDOT's "`where=1=1` returns HTTP 500" quirk did NOT reproduce.** `where=1%3D1` returned
  **200 / count=563**, and so did the *exact* query shape this connector emits (envelope +
  `outFields=*` + `returnGeometry=true` + `outSR=4326` + `resultOffset`/`resultRecordCount`):
  **200 with 52 features**. **Standing answer:** `extra_where` could not have worked around such
  a failure anyway — `buildWhere()` always prefixes the spatial zipClause `1=1` and ANDs
  `extra_where` after it, so the connector sends `1=1 AND (OBJECTID>0)` either way. The
  `OBJECTID>0` guard is kept (live-verified identical result) in case the 500 is intermittent.
- **Henderson `groupBy` works and returns real counts** (the brief expected 0), which surfaced
  values the brief missed: layer 1 STATUS has **10** values incl. `Awaiting Final Review` (3)
  and CASETYPE has **2**, not 1 (`BLDG - Multi-Fam Residential`, 157); layer 2 STATUS has **10**
  incl. `Awaiting Application` (4) and CASETYPE has **14**, adding `BLDG - Retail Sales` (46) and
  `BLDG - Medical/24HR Care` (14). Layer 2's live name is **"Other Permits"**, not "Commercial".
- **Dallas STATUS** — the 3 rows the brief calls `"None"` are JSON `null`. Explicit mapping was
  used rather than `status_const`: STATUS is a real status column (CLAUDE.md forbids overriding
  one) and explicit mapping correctly fails the 4 null/whitespace rows closed.
- **Dallas `type_map` deliberately deviates from the brief's keyword list.** Those rules would
  have defaulted ~100 values to `Commercial` that plainly are not — `Electrical Substation`,
  `Power Plant`, `Sewage Treatment Plant`, `Quarry`, `Mining Operation`, `Meat Packing`,
  `Salvage Yard`, `Multifamily`, `Retirement housing`, `College`, `Kindergarten`, `Convent`,
  `Government Installation`, `Airport`, `Zoo`, `YMCA`, `Nursing Home`. **`use_type` drives the pin
  SHAPE**, so shipping that would have been a visible misclassification. The added keywords are
  listed verbatim in the entry's `_receipts`. A small tail of one-off free-text values still
  lands in the documented `Commercial` default — keyword classification over uncontrolled free
  text has a tail, and the tail is the default rather than a guess.

Henderson is wired **`https://`** (the workbook says `http://`) — the repo's own
`test/official-links.test.mjs` guard caught it, and https was live-verified to return the
identical count from the identical path (28,391 / 8,490). A scheme upgrade, not a new source.

### Live go-live smoke (deployed run 30314664115, green)

Seven ZIPs re-run through the live engine — **all HTTP 200** — then persisted with
`dev_refresh_collect()`.

| ZIP | sourced (was → now) | new sources present |
|---|---|---|
| 75201 Dallas | 0 → 397 | `dallas-specific-use-permits`, `txdot-projects-info-all` |
| 75202 Dallas | 0 → 419 | `dallas-specific-use-permits`, `txdot-projects-info-all` |
| 89002 Henderson | 1 → 4,400 | `henderson-residential`, `henderson-commercial`, `nvdot` |
| 89011 Henderson | 0 → 3,933 | both Henderson, `nvdot`, `clark-county-active-projects` |
| 89012 Henderson | 0 → 4,888 | both Henderson, `nvdot` |
| 89101 Las Vegas | 369 → 420 | `nvdot` (+ existing Clark sources) |
| 89501 Reno | 65 → 137 | `nvdot`, `reno-ldc-projects` |

**Across all 14,028 records emitted by the four new sources: 0 missing `record_url`, 0 missing
coordinates, 100 % `scope:"point"`.** Unclassified: 0 for Dallas (all 525 values mapped) and 0
for both Henderson layers; **2** for NDOT — exactly the two rows whose `Project_Type` is null,
which `type_map` cannot key and which are logged rather than guessed. Coordinate spreads are
geographically correct: Henderson 35.965–36.130, Dallas 32.734–32.846, NDOT 35.827–39.600 (Las
Vegas → Reno, i.e. genuinely statewide). Cache-wide on the seven ZIPs: 0 sourced sites missing
coords, 0 missing URL.

**Bidirectional coverage-gate proof** (cache-wide, live): `dallas-specific-use-permits` rides
**only** TX/Dallas pages; `henderson-residential-permits` and `henderson-commercial-permits`
**only** NV/Clark; `nvdot-project-boundaries` **only** NV pages (Clark 4 + Washoe 1) — statewide
as declared, and never outside NV.

### ✅ RESOLVED — Henderson row size, fixed with `recency_days: 1095` (2026-07-27)

The three Henderson pages had been the largest rows in the cache — **89012 = 4.68 MB / 4,910
sites**, 89002 = 4.18 MB / 4,408, 89011 = 3.72 MB / 3,937 — because both layers carried the full
permit history back to **2002** with no recency window.

**Fix: `recency_days: 1095` (3 years) on both entries.** Nothing else changed —
`spatial_zip_radius_mi` stays 3, `type_map` and `status_to_bucket` untouched (proven by diffing
the parsed registry against HEAD: exactly two entries differ, only in `recency_days` +
`_receipts`; the socrata/ckan/csv/carto lists are byte-identical).

Verified live BEFORE applying, so the value was chosen from data rather than assumed:

| check | residential | commercial |
|---|---|---|
| `APPLICATIONDATE` type | `esriFieldTypeDate` | `esriFieldTypeDate` |
| populated | 28,391 / 28,391 (100 %) | 8,490 / 8,490 (100 %) |
| `ISSUEDATE` populated (rejected) | 27,280 / 28,391 | 8,490 |
| data span | 2002-01-04 → 2026-07-24 | 2002-02-07 → 2026-07-26 |
| `APPLICATIONDATE >= DATE '2023-07-28'` | 9,098 (32 % kept) | 2,033 (24 % kept) |

Because `APPLICATIONDATE` is a true `esriFieldTypeDate`, the connector's `DATE '<cutoff>'`
literal applies directly — no string-compare workaround (the Anaheim case). `APPLICATIONDATE`
was chosen over `ISSUEDATE` deliberately: it is when the permit process **started**, which is
what "what's happening near me" means, it is 100 % populated where ISSUEDATE is not, and it is
already the column mapped to `file_date`, so `buildWhere()` picks it up with no other change.

**Result after deploy + live re-run + `dev_refresh_collect()`:**

| ZIP | before | after | sites |
|---|---|---|---|
| 89002 | 4.18 MB | **1.30 MB** | 4,408 → 1,410 |
| 89011 | 3.72 MB | **1.54 MB** | 3,937 → 1,677 |
| 89012 | 4.68 MB | **1.00 MB** | 4,910 → 1,093 |

All three now sit far below the 3.5 MB mark. The window is exact: the oldest Henderson
`file_date` on the refreshed pages is **2023-07-28** (89002, 89012) and 2023-07-31 (89011) —
precisely the 1,095-day cutoff — while the newest is 2026-07-23…25, so the pages stay current.
**0 missing coordinates, 0 missing `record_url`** on every refreshed page. Control ZIPs confirm
no collateral effect: 75201 Dallas 397 sourced / 0.38 MB and 89101 Las Vegas 420 sourced /
0.38 MB, both byte-for-byte the same counts as before the change.

### ⚠️ New open follow-up — CLEVELAND is the real row-size ceiling, not Minneapolis

Removing Henderson from the top of the cache surfaced that the **3.5 MB / 3,160-site Minneapolis
55407 high-water mark quoted throughout these docs was already stale**. The largest rows cache-wide
are Cleveland: **44127 = 5.98 MB / 5,511 sites**, 44104 5.90 MB, 44115 5.70 MB, 44102 5.61 MB,
44103 5.09 MB, 44113 5.06 MB.

Recency is **not** the lever there — `cleveland-issued-building-permits` is already windowed to
365 days (44127's records span 2025-07-27 → 2026-07-25, and it supplies 5,471 of that page's
5,511 sites on its own). The size is raw permit density inside a 3-mile circle over Cleveland's
core. The available levers would be a smaller `spatial_zip_radius_mi` or an `out_fields`
projection (the Miami/Columbus CPU-hazard pattern). **Not touched here** — this pass was scoped to
the Henderson entries, and changing Cleveland's radius changes what residents see. Logged with
numbers so the ceiling claim in these docs is no longer wrong.

---

## AUSTIN ZONING CASES (2026-07-28) — `austin-zoning-cases` wired (registry 85 → 86)

Socrata, City of Austin's own portal, dataset `edir-dcnf` "Zoning Cases" (category *Building and
Development*). 6,919 rows, fresh — `data_portal_update` on the sampled row 2026-07-27. Config
only; no connector change.

### Standing answer — a Socrata spatial entry MUST carry `spatial_point_col`

The wiring brief specified `spatial_zip_radius_mi: 3` with no point column, because the dataset
has no ZIP field. **That combination emits ZERO records.** The socrata connector quarantines it:

```ts
if (spatial && (!deps.zipCentroid || !entry.spatial_point_col)) {
  report.quarantined.push({ reason: "spatial_zip_radius_mi set but no zipCentroid/spatial_point_col — skipped" })
```

This is the same failure class as the Arlington / `harris-county-permits` missing-ZIP-scoping bug
— config that looks complete, passes every unit test, and silently produces nothing.

Live probing found the dataset **does** publish a Socrata Point column named **`location`**,
alongside the flat `latitude`/`longitude` strings that the brief mapped. The exact SoQL the
connector emits was verified *before* wiring: `within_circle(location, 30.2672, -97.7431, 4828)`
→ **2,201 rows** around downtown Austin, returning real per-record coordinates and links. Same
option pair as `chicago-building-permits`, `mesa-building-permits`, `new-orleans-permits`.

### Vocabularies — both complete, both summing to exactly 6,919

**22 `detailed_status` values** (`$group`, complete — the response carried all 22). Every one is
mapped and none appears twice:

| bucket | rows | values |
|---|---|---|
| operating | 5,386 | Closed |
| exclude | 902 | Withdrawn 448 · Expired 267 · Denied 166 · Aborted 8 · VOID 7 · Cancelled 6 |
| approved | 337 | Approved 275 · Recommended for Approval 50 · Reading Approved 5 · Approved and Released 5 · Partial Approval 2 |
| proposed | 294 | Scheduled for Hearing 75 · In Review 74 · Pending 69 · Scheduled for Council Hearing 39 · Notice Sent 17 · Case Assigned 9 · Awaiting Update 4 · Postponed 4 · Notice/Hearing Determination 2 · Notice Requested 1 |
| **total** | **6,919** | ✅ |

**12 `sub_type` values**, also complete and summing to 6,919 → **0 unclassified**:
Zoning/Rezoning 5,029 · Amended Neighborhood Plan 559 · Historical 505 · Capital View Corridor
Height 281 · PUD 230 · Restrictive Covenant Amendment 106 · Restricted Covenant Termination 77 ·
PDA 64 · MUD 55 · New Neighborhood Plan 7 · Ordinance Zoning Text Amendment 3 · TND 3.

### Field population (live)

| field | populated | use |
|---|---|---|
| `link` | 6,919 / 6,919 (100 %) | `record_url_precision: "record"` — a real per-case `abc.austintexas.gov` detail URL, never a template |
| `site_address` | 6,919 | `address` (embeds a ZIP, but there is no ZIP *column* — hence spatial, not `zip_where_template`) |
| `application_start_date` | 6,914 (99.9 %) | `file_date` |
| `case_name` | 6,917 | `title` |
| `approval_date` | 1,538 (22 %) | `decision_date`, absent on the rest — absent stays absent |
| `latitude`/`longitude` | 5,900 (85 %) | per-record point |

**Correction to the brief's expectation about the 1,019 coordinate-less rows.** The brief
anticipated they would "list but not pin." Under spatial scoping they do neither — a row with no
`location` can never satisfy `within_circle`, so it is excluded at source. That is why the live
result below shows **100 % of emitted records pinned** rather than an 85/15 split. Nothing is
fabricated either way; the difference is only *where* those rows drop out.

### Live go-live smoke (deployed run 30316761128, green)

Three Austin ZIPs re-run through the live engine, all HTTP 200, persisted via
`dev_refresh_collect()`.

| ZIP | sourced (was → now) | `austin-zoning-cases` | pinned | no `record_url` | unclassified | buckets |
|---|---|---|---|---|---|---|
| 78701 | 451 → 2,318 | 1,818 | **1,818 (100 %)** | 0 | 0 | 3 |
| 78702 | 682 → 2,489 | 1,753 | **1,753 (100 %)** | 0 | 0 | 3 |
| 78704 | 907 → 2,416 | 1,448 | **1,448 (100 %)** | 0 | 0 | 3 |

Cached rows land at 2.18 / 2.35 / 2.28 MB — under the 3.5 MB working ceiling (and far under the
Cleveland 5.98 MB outlier). **0 sourced sites missing coordinates and 0 missing `record_url`
across all three pages, counting every source on the page, not just this one.**

**Coverage-gate proof** (cache-wide, live): `austin-zoning-cases` appears on **TX / Travis pages
only** — 3 ZIPs, 5,019 records, nothing outside Travis County.

---

## PHOENIX BUILDING PERMITS (2026-07-28) — `phoenix-building-permits` wired (registry 86 → 87)

ArcGIS, the City of Phoenix Planning & Development Department's **own** MapServer:
`https://maps.phoenix.gov/pub/rest/services/Public/Planning_Permit/MapServer/1` (layer 1,
"Permits"). **70,791 rows** (live `returnCountOnly`), `esriGeometryPoint`, `maxRecordCount`
2000, `advancedQueryCapabilities.supportsPagination: true`. Config only — **no connector,
engine or schema change**. Live receipts throughout are recon-fetch runs `30317981665`
(round 1), `30318114268` (round 2), `30318327760` (round 3) and `30318842763` (round 4),
plus deploy runs `30318596568` / `30318695983`.

### ⚠️ Correction to the ARIZONA WIRE PASS

That pass recorded *"**Phoenix**: no first-party per-record permit dataset (the CKAN hit is a
1 KB HUD aggregate)"* — true of the **CKAN catalogue**, false of the city. Phoenix publishes
its permit ledger on its own ArcGIS Server at `maps.phoenix.gov`, which no catalogue lists.
**Standing answer: an empty open-data catalogue is not evidence that a city publishes
nothing — probe the city's own GIS host before recording a rejection.**

### Freshness + field receipts

| fact | value | how |
|---|---|---|
| rows | 70,791 | `where=1=1&returnCountOnly=true` |
| geometry | `esriGeometryPoint`, `spatialReference {wkid:4326}` on the query response | layer metadata + 3 sampled features |
| `PER_ENT_DATE` | **100 % populated** (70,791 / 70,791), max **2026-07-24** | `outStatistics` count + max |
| `PER_ISSUE_DATE` | 65,980 / 70,791 (4,811 null), max 2026-07-24 | same |
| `PER_NUM` | 70,791 / 70,791, **0 blank** | `PER_NUM IS NULL OR PER_NUM = ''` → `{"count":0}` |
| `PERMIT_NAME` | 2,650 null (3.7 %) | `PERMIT_NAME IS NULL` |
| date type | both `esriFieldTypeDate` → the connector's `DATE '<cutoff>'` literal is valid | field list; `PER_ISSUE_DATE >= DATE '2026-06-28'` → `{"count":996}` |
| `MOD_DESC` | a single value `"Building"` — **not** used as `type_source` | `returnDistinctValues` |

`file_date` is **`PER_ENT_DATE`** (when the permit process started) rather than the brief's
suggested `PER_ISSUE_DATE`, for two reasons: it is 100 % populated where the issue date is
93.2 %, and `buildWhere()` applies `recency_days` to `firstCol(column_map.file_date)` — so the
recency window and the displayed filing date are guaranteed to be the same column.

### Status vocabulary — 4 values, summing to EXACTLY 70,791

`DONE 42,488` + `OPEN 28,222` + `EXPR 64` + `VOID 17` = **70,791**. Bucketed as the brief
specifies: `OPEN → proposed`, `DONE → operating`, `EXPR`/`VOID` → excluded.

### Type vocabulary — 238 values (not "250+"), summing to EXACTLY 70,791

Enumerated **three independent ways that agree exactly**: `groupBy` ordered `n DESC`, `groupBy`
ordered `n ASC` (the Mesa/Gilbert `$limit`-truncation defence), and `returnDistinctValues` —
238 values each time, identical sets, no nulls, counts summing to 70,791. **0 unclassified.**

| use_type | values | rows |
|---|---|---|
| Civic/Public | 97 | 23,400 |
| Development | 46 | 18,949 |
| Utility | 23 | 10,548 |
| Commercial | 22 | 10,464 |
| Residential | 12 | 5,389 |
| Industrial | 38 | 2,041 |

**Standing answer — the brief's "Other" bucket is written as `Development`.** `use_type` is a
**closed six-value vocabulary** across all 87 registry entries (Industrial · Development ·
Residential · Utility · Commercial · Civic/Public), and `lib/map.js`'s `TYPE_EXACT` table is
likewise closed. An off-vocabulary `"Other"` would miss `TYPE_EXACT` entirely and fall through
to keyword guessing on the record's title. `'development'` is precisely the generic member —
`TYPE_EXACT['development'] = cat('other')` → the **"Other project"** circle — so writing
`Development` produces exactly the rendering the brief asked for, inside the existing
vocabulary. It also matches how every other entry maps demolition (Tucson, Gilbert, SLC).

**Two upstream string quirks are preserved VERBATIM** and pinned by a unit test, because
normalising either would silently unclassify thousands of rows: `'SIGN  PERMIT'` (double
space, 3,685 rows) and `'UTILITY TRENCHING CI VIL PERMIT'` (a mid-word space in "CIVIL",
622 rows).

### Self-describing values — the Dallas rule, applied with evidence

The brief's keyword rules leave ~60 values to a default. Per the POLYGON WIRE PASS #2 standing
answer (*never let a keyword default swallow a value that names what it is*), each was
resolved against **the layer's own `PER_TYPE` department code**, obtained from a live
`PER_TYPE × PER_TYPE_DESC × SCOPE_DESC` crosstab (242 pairs, summing to 70,791):

* **`F####` is the Fire Department code range.** 136 of the 238 values (25,723 rows) are
  purely `F####`, and **63 of them are not `FP `- or `FIRE`-prefixed** — e.g.
  `DEDICATED FUNCTION MONITORING` (F175, `SCOPE_DESC` "DEDICATED FUNCTION MONITORING"),
  `PRE-ACTION SYSTEM` (F107), `SMOKE CONTROL OR EXHAUST` (F116),
  `PRIVATE FIRE FLOW TEST` (F810, "PRIVATE FIRE HYDRANT FLOW TEST >3000 GPM"). The brief's
  `FP `-prefix rule would have dropped all of them into the generic bucket; they are
  `Civic/Public` **on the layer's own department code**, not on a guess.
* **Where the fire code permits an INDUSTRIAL subject, the subject wins** — `INDUSTRIAL OVEN`,
  `WRECKING YARDS, SALVAGE, AND JUNK YARDS`, `HIGH PILE(D) COMBUSTIBLE STORAGE`,
  `TIRE REBUILDING OPERATION`, `PLANT EXTRACTION SYSTEM`, `LUMBER & MULCH YARDS`,
  `SPRAYING DIPPING & POWDER COATING OPS`, `MOBILE FLEET FUELING SITE OPERATION`,
  `COMM LIQ CLASS IIIB BIOFUELS STORE/USE`, `WOOD PRODUCTS, PALLETS`,
  `COMBUST DUST OR FIBER PRODUCING INSTALL`/`OP`, `OUTSIDE COMBUSTIBLE MATS STORAGE & USE`,
  `FLAMM/COMBUST PIPELINE MODIFICATION`, `FIRE OUTDOOR COMBUSTIBLE STORAGE` → **Industrial**.
* **Solar is an energy install, not a fire inspection** — `SOLAR PHOTOVOLTAIC SYSTEM`,
  `… SYSTEM OTC`, `… /BATTERY SYSTEM`, `… /BATTERY SYSTEM OTC` (F193/F194/F209/F800, 5,558
  rows) → **Utility**, consistent with the brief's own `BATTERY → Utility` rule.
  `COMMERCIAL STREET LIGHT` (STL, `SCOPE_DESC` "STREET LIGHT INSTALLATION") → **Utility**.
* **`AVIATION FACILITY`** (F360) → **Civic/Public**, matching `dallas-specific-use-permits`,
  where `Airport → Civic/Public`. **`DEVELOPMENTALLY DISABLED GRP HOME INSP`** (F424,
  `SCOPE_DESC` "GROUP HOME FIRE INSP") → **Civic/Public**, matching
  `tucson-residential-building-permits`, where `Residential Care Facility → Civic/Public`.
* **`REPAIR GARAGE`** (F204) and **`SHELL - STRUC/ELEC/PLMB/MECH`** (BLDS, `SCOPE_DESC`
  "COMMERCIAL SHELL"/"COMMERCIAL NEW") → **Commercial**.
* **Trade combos with no `OTC` prefix** (`MECH/ELEC`, `PLMB/ELEC`, `PLMB/MECH`,
  `PLMB/MECH/ELEC`) → **Utility**, the same split the brief defines for their `OTC` twins.

One deliberate asymmetry, recorded rather than smoothed: `FP INDUSTRIAL OVENS` is
`Civic/Public` while `INDUSTRIAL OVEN` is `Industrial`. The brief lists the `FP ` rule ahead of
the hazmat rule, and that ordering is preserved.

### record_url — dataset precision, NOT "none"

The brief asked for `record_url_precision: "none"`. **That value does not exist**: the
connector's type is `"record" | "dataset"`, and the anti-fabrication gate requires every
emitted site to carry a `record_url` (`verify-development.mjs` fails CI otherwise). Both
candidate per-record URL patterns were probed live and **neither discriminates**:

* `apps-secure.phoenix.gov/pdd/search/permits/1500027` → HTTP 200 but the body is
  `<title>P&amp;D Online - Error</title>` — a real permit number renders the error page.
* `…/pdd/search/permits?permitNumber=1500027` → HTTP 200, 49,163 bytes — byte-for-byte the
  same search shell as the bare `…/pdd/search/permits` (48,822 bytes); the parameter is ignored.

Templating either would be guessing (the San Diego "the SPA shell alone did NOT discriminate"
rule). So `record_url_precision: "dataset"` with `dataset_url` = the city's own permit search
at `https://apps-secure.phoenix.gov/pdd/search/permits` — the Boston / Philadelphia precedent.

### ⚠️ recency_days is **365**, not the brief's 1095 — the 3.5 MB ceiling was measured

The brief set the ceiling ("if any Phoenix ZIP exceeds 3.5 MB, apply `recency_days: 1095`").
`1095` was deployed first and **measured live** via `pg_net` (deploy run `30318596568`), with
nothing persisted:

| ZIP | `recency_days: 1095` | `recency_days: 365` |
|---|---|---|
| 85003 | **7.16 MB** / 9,375 records | **2.84 MB** / 3,705 |
| 85008 | **4.74 MB** / 6,168 | **1.80 MB** / 2,333 |
| 85015 | **4.65 MB** / 6,095 | **1.79 MB** / 2,342 |
| 85032 | **3.62 MB** / 4,747 | **1.51 MB** / 1,974 |

Every probe ZIP was over the ceiling at 1095, so the brief's named contingency could not
satisfy the brief's own constraint; 365 was chosen as the smallest change to the same lever.
The window is exact — the oldest surviving `file_date` is **2025-07-28**, the 365-day
boundary, and the newest is 2026-07-24, the layer max.

**The choice is verified against every Maricopa ZIP, not a sample.** Round 4 ran the exact
connector query shape (3-mile envelope, `PER_ENT_DATE >= DATE '2025-07-28'`,
`PERMIT_STAT IN ('OPEN','DONE')`) for **all 136 modelled Maricopa ZIP pages**: the maximum is
**85006 at 3,954 records**, and its live cached row measures **3.21 MB**. `0 of 136` rows
exceed 3.5 MB.

Two levers were considered and rejected: `out_fields` does not help (it trims the *fetch*, not
the emitted record count that drives row size — it is set anyway, as the Miami/Columbus CPU
guard), and reducing `spatial_zip_radius_mi` was rejected because radius changes what residents
actually see.

### Go-live results (DB-verified)

Re-cached all 136 modelled Maricopa ZIPs through the live engine (`pg_net` → `dev_refresh_collect`;
4 transient 503 cold-starts retried, the documented pattern):

* **Maricopa ZIP pages carrying real source records: 40 → 96** (+56 lifted off the EPA
  facilities floor). **77 pages carry Phoenix records**, totalling **95,585** — the 59 that do
  not are Mesa / Chandler / Gilbert / Scottsdale-east / far-west-valley ZIPs outside Phoenix
  city limits, which correctly return 0 from a Phoenix-only layer.
* **Anti-fabrication + map-render invariants across all 95,585 Phoenix records: 0 missing
  `record_url`, 0 missing coordinates, 0 `unclassified`, 0 non-`point` scope.** Coordinates are
  what make a record renderable, and all three map views read the same `MAP_SITES` dataset, so
  a pinned record renders in 2D, satellite and focus alike.
* Rows with no geometry never reach the page: spatial ZIP scoping filters on the geometry
  itself, so a geometry-less row cannot satisfy the envelope (the San Diego
  garbage-coordinate precedent). Hence 100 % pinned rather than a listed/pinned split.
* **Heaviest row 85006 at 3.21 MB; 0 rows over 3.5 MB.**

**Known characteristic, recorded not hidden:** `title` is `PERMIT_NAME` exactly as the brief
specifies, and that column is null on 3.7 % of the layer — **4,063 of the 96,352 cached records
(4.2 %) carry a blank `title`**. None of them is label-less: `0 of 96,352` have a blank `label`,
because the connector falls back to the permit number (`label = title || case_number ||
"Development record"`). So those pins read as their real permit number rather than a
description — an honest fallback, not a gap.

**Bidirectional coverage-gate proof, live:** `85701` (Tucson, AZ/Pima) and `85122`
(Casa Grande, AZ/Pinal) both returned **0 Phoenix records** through the deployed engine, and
`test/phoenix-connector.test.mjs` asserts the stronger unit-level fact — an out-of-coverage ZIP
**never fetches** the Phoenix layer at all.

### CI verifier status — read this before re-investigating

**`verify-development` (run 30319267075, 3 h 32 m) FAILED — no Phoenix page is in the failure
list.** 390 failure lines over 165 distinct ZIPs, of which the only Arizona-range entries are
**85724 and 85745, both `Tucson (…)` / Pima County** (DB-confirmed; served by
`tucson-*`, untouched here). **0 of the 136 Maricopa ZIPs failed**, including all 78 carrying
Phoenix records. This is pre-existing: the previous run (30305825744, *before* this change) had
**8 failing 85xxx ZIPs — 85641, 85704, 85735, 85742, 85746, 85748, 85749, 85750, every one
Tucson/Pima** — so Arizona failures went **8 → 2**. The 97 → 390 growth is entirely `75xxx`
(Dallas, 72 ZIPs), `89xxx` (NV, 44) and `92xxx` (San Diego, 18) — the PR #413/#414/#415 sources.
385 of the 390 lines are the `counts.* !== rendered <band> rail` class already red on `main`
(last three completed runs: failure at 2:54:54, 3:27:04, 3:12:42); the other 5 are substance-gate
`robots="index, follow"` lines on AL/OK/ID ZIPs. Neither class is a function of adding a registry
source, and `claude/verify-development-fa…` is already open against it.

**`verify-geocodes` (run 30319270760) was CANCELLED at 6:00:18 — GitHub's hard 6-hour job cap**,
not a failure and not a verdict (the workflow declares no concurrency group, so nothing cancelled
it externally). **It would have had nothing to check here anyway: all 96,352 Phoenix records are
`geo_precision:"point"` with `geocode_source` null on every one — 0 geocoded.** The geofence
applies to GEOCODED points only; source-supplied geometry is never fenced.

The equivalent containment check was therefore run directly against the data. Emitted Phoenix
pins span **lat 33.2907–33.8892, lng −112.3078–−111.7597**, versus the publisher's own declared
layer extent (metadata `extent`, EPSG:3857 → WGS84) of **lat 33.2905–33.8929, lng −112.3044–−111.7589**
— i.e. inside on three sides, with **exactly 2 records of 96,352** sitting ~315 m west of the
declared western edge. Both were inspected and are **real, not bad coordinates**: case 26007590
"BLDG D - TCO" and 26007591 "BLDG E - TCO", `11580 W INDIAN SCHOOL RD`, ZIP 85392, filed
2026-05-21. Longitude −112.3078 is ≈115th Ave (Phoenix's origin is Central Ave at −112.074;
115 blocks ÷ 8 per mile ≈ 14.4 mi ≈ 0.24°), which matches that address. **Standing answer: an
ArcGIS layer's declared `extent` is cached/rounded metadata, not a containment guarantee — do not
treat a small overshoot as a geocoding defect.**

### Regression cover

`test/phoenix-connector.test.mjs` (new, offline) drives the **shipped** connector over a real
captured query response committed at `fixtures/phoenix/planning-permit-layer1-sample.json`.
It pins the vocabulary completeness, the closed use_type set, the two verbatim string quirks,
the spatial-envelope query shape, the absence of `returnCentroid` on a point layer, and the
coverage gate in both directions. Full suite: **58 unit test files green.**

---

## PHASE 1 STANDARD ARCGIS WIRE PASS (2026-07-28) — 26 of 27 endpoints wired (registry 86 → 112, arcgis 62 → 88)

Source brief: `docs/implementation-packets/claude_code_phase1_prompt.md` +
`claude_code_implementation.json` → `phase1_standard_arcgis` (27 endpoints, 570 ZIPs).
**Config only — no connector, engine or schema change.** Branch
`claude/phase1-standard-arcgis-gos1pi`.

Every `type_map` and `status_to_bucket` value below is **VERBATIM live groupBy output**, never
guessed. Seven `recon-fetch` rounds (the sandbox has no egress; the runner is the probe channel):
**30369196972 / 30369206672 / 30369213992** (r1 type/status/sample), **30369593803** (r2 enlarged
samples + timeout retries + description fields), **30370026584** (r3 better fields, coded-value
domains, New Hanover narrowed scan), **30370252139** (r4), **30370572544** (r5 ZIP-predicate
proof), **30370755906** (r6 Spokane + volume sizing), **30370939582** (r7 date-literal proof).
Target lists are committed under `scripts/recon/p1-*.json`.

### Standing answer — map keys must be the TRIMMED value

`sources/arcgis.ts` trims **both** sides before lookup: the type value at l.268
(`String(readCol(...)).trim()`) and the status value at l.232, and `buildBucketLookup` trims each
configured status at l.595. Several of these layers ship padded or trailing-space values
(`'D-NEW '`, `'LEGACY '`, `'COO   '`, `'BSD-Building (Residential New) '`). **A map key written with
the untrimmed string silently never matches** — it is not a parse error, the value just falls
through to `unclassified` / unmapped-status. Every key in this pass is stored trimmed, and a
validator asserted all 26 entries' keys against the live vocabularies (0 mismatches, 0 status value
in two buckets).

### Two packet errors corrected on evidence

1. **Adams CO `date_field` does not exist.** The packet gives `ApplicationDate`; the live layer
   answers `{"error":{"code":400,...["'Invalid field: ApplicationDate' parameter is invalid"]}}`
   (run 30370939582). The real column is **`CaseOpened`**. Left uncorrected this would have been
   written into `incremental_field` → `orderByFields=ApplicationDate DESC` → **every query for that
   entry fails** and the entry quarantines. Both `file_date` and `incremental_field` use
   `CaseOpened`.
2. **Lancaster NE `Issued` is a STRING date.** `Issued >= DATE '2024-07-28'` returns HTTP 400
   "Unable to complete operation" (run 30370939582), matching the packet's own note that it is
   `MM/DD/YYYY` text. **`recency_days` is deliberately not set there** — the option emits a
   `>= DATE '...'` literal (the Anaheim string-date standing answer).

### Verified rather than assumed

- **The exact ZIP predicate the connector emits** — `{zipCol}='{zip}'`, l.534 — was run against all
  7 native-ZIP endpoints (run 30370572544): `Zip='23451'` 15,981 · `ZIPCODE='28401'` 51,232 ·
  `ZIPCODE='40202'` 231 · `ZipCode='65201'` 14,806 · `ZIP='68502'` 10 · `PropertyZip='72201'` 6,100 ·
  `Site_Zip='99201'` **0**.
- **The Spokane 0 is real coverage, not a broken mapping.** `Site_Zip` is `esriFieldTypeString` and a
  groupBy over it (run 30370755906) shows the layer holds **no 99201/99202/99203/99204/99207 rows at
  all** — those are City of Spokane ZIPs and this is the **County** ledger. 28 of the packet's 46
  Spokane ZIPs do appear (99208 751 · 99223 619 · 99218 569 · 99224 544 · 99005 431 …); the rest will
  honestly render 0 county permits.
- **Every date column used for `recency_days` provably accepts a `DATE` literal** (run 30370939582) —
  which is exactly how the two failures above surfaced.

### Field deviations from the packet, each on evidence

The packet names a `type_field`/`status_field` per endpoint. Seven were overridden because the named
column is opaque codes, free text, or a near-constant — the same layer publishes a readable twin:

| Endpoint | Packet field | Used instead | Why |
|---|---|---|---|
| Brunswick NC | `PermitType` / `PermitStatus` | `ProjectType` / `PemitProjectStatus` | `PermitType` is a 224-value inspection/fee ledger; `PermitStatus` is 96 percent the single value `Active` (267,495 / 276,775) |
| DeKalb GA | `workType` | `WorkTypeDescription` | 59 opaque codes (`W-COMB`, `D-ALT`, `M-R+`) vs readable twin |
| Saint Paul MN | `FOLDER_TYPE` | `SUB_TYPE` | `FOLDER_TYPE` is a TRADE split; `SUB_TYPE` is the building-use classifier |
| Lincoln NE | `ClassCode` | `UseType` | `ClassCode` is bare digits `101/102/103/104` (needs an external codebook); `PermType` probed and rejected — single value `New` |
| Little Rock AR | `PermitType` | `BldUseDesc` | `PermitType` is 3-letter TRADE codes (ELE/PLU/MEC/BLD) |
| Topeka KS | `case_type` | `case_type_desc` | `BLDR-` codes vs readable twin |
| Kent DE | `PermitStatus` | `StatusDesc` | 2-letter codes (`AP`/`CL`/`CO`) vs readable twin |

**Kent's TYPE stayed on the coded `StructureType`**: `StructureDesc` was probed as the obvious
candidate and **rejected — it is free-text project narrative** ("12x16 deck", "10x12 screened
porch"), 334+ values almost all count=1. The layer publishes no coded-value domain, so only
unambiguous codes are mapped and the rest (RAPD 13,115 · ACCE 6,412 · PWP 5,737 · RARM 4,773 …)
**fail closed to `unclassified` rather than be invented**.

### Wired (26)

| registry_id | Coverage | type values | use-types | status values | ZIP scoping | recency_days |
|---|---|---|---|---|---|---|
| `kent-county-de-building-permits` | DE/Kent | 29 | 5 | 10 | spatial 5 mi | 730 |
| `virginia-beach-building-permits` | VA/Virginia Beach | 4 | 3 | 10 | native `Zip` | 365 |
| `durham-building-permits` | NC/Durham | 4 | 2 | 9 | spatial 5 mi | 730 |
| `cabarrus-county-plan-reviews` | NC/Cabarrus | 2 | 1 | 34 | spatial 5 mi | 730 |
| `new-hanover-county-building-permits` | NC/New Hanover | 56 | 5 | 18 | native `ZIPCODE` | 730 |
| `brunswick-county-permits` | NC/Brunswick | 4 | 3 | 7 | spatial 5 mi | 730 |
| `dekalb-county-building-permits` | GA/DeKalb | 34 | 5 | 5 | spatial 5 mi | 730 |
| `forsyth-county-ga-building-permits` | GA/Forsyth | 3 | 3 | 19 | spatial 5 mi | 730 |
| `savannah-commercial-building-permits` | GA/Chatham | 1 | 1 | 3 | spatial 5 mi | — |
| `louisville-active-construction-permits` | KY/Jefferson | 23 | 4 | 1 | native `ZIPCODE` | — |
| `kenton-county-devtracking-permits` | KY/Kenton | 9 | 4 | 2 | spatial 5 mi | — |
| ~~`saint-paul-approved-building-permits`~~ **RETIRED 2026-07-28** | MN/Ramsey | 21 | 6 | 6 | spatial 5 mi | 730 |
| `sioux-falls-building-permits` | SD/Minnehaha | 2 | 2 | 11 | spatial 5 mi | 730 |
| `bozeman-building-permits` | MT/Gallatin | 19 | 5 | 4 | spatial 5 mi | — |
| `missoula-addresses-with-permits` | MT/Missoula | 10 | 4 | 18 | spatial 5 mi | 730 |
| `columbia-mo-permits` | MO/Boone | 20 | 4 | 22 | native `ZipCode` | 730 |
| `overland-park-building-permits` | KS/Johnson | 2 | 2 | 3 | spatial 5 mi | — |
| `topeka-building-permits` | KS/Shawnee | 12 | 2 | 10 | spatial 5 mi | — |
| `lincoln-residential-new-construction-permits` | NE/Lancaster | 10 | 5 | 2 | native `ZIP` | — |
| `little-rock-permits` | AR/Pulaski | 6 | 2 | 5 | native `PropertyZip` | — |
| `bentonville-catalyst-permits` | AR/Benton | 35 | 4 | 17 | spatial 5 mi | 730 |
| `adams-county-building-permits` | CO/Adams | 6 | 3 | 18 | spatial 5 mi | — |
| `canyon-county-building-permits` | ID/Canyon | 13 | 3 | 5 | spatial 5 mi | — |
| `san-jose-permits` | CA/Santa Clara | 39 | 6 | 42 | spatial 5 mi | — |
| `salem-structure-permits` | OR/Marion | 13 | 4 | 1 | spatial 5 mi | — |
| `spokane-county-building-planning-permits` | WA/Spokane | 47 | 4 | 10 | native `Site_Zip` | — |
### NOT wired — 1 rejection with receipts

**`DE/Sussex` — `map.sussexcountyde.gov/.../Permit_Points/MapServer/0` (826,857 rows, 22 ZIPs).**
Its `pt_a_type_desc` column is a perfectly good readable type source, but the **status vocabulary is
undecodable**: `a_status` holds padded 4-char codes — `'C   '` 721,538 · `'O   '` 98,000 · `'CO  '`
3,898 · `'NO  '` 1,680 · `'E   '` 1,339 · `'OO  '` 287 · `'HIST'` 94 · `'BEAC'` 26 · `'PERM'` 20 ·
`'FLR '` 15 — and three independent attempts to find an authoritative decode all came back empty:
the layer metadata publishes **no coded-value domain** (`fields[].domain` is null), there is **no
paired description column** in the schema, and the MapServer **legend has a single unlabeled symbol**
(run 30370252139). A cross-tab of `a_status` x `a_project_shdesc` confirms the codes are orthogonal
to project type (`BEAC`, `CO`, `NO` all appear under `ACC. STRUC`), so context does not decode them
either. **`'C'` alone is 87 percent of the layer** — guessing it wrong (Closed vs Cancelled vs
Current) would mis-bucket the entire dataset. Skipped per the packet's own "if any endpoint fails,
document and skip" rule. Wiring it needs a codebook from Sussex County, not more probing.

### Honest shape limits (not defects)

The packet asks for "at least 3 use-types" and "at least 2 buckets" per entry. Several entries cannot
reach that **because the source vocabulary genuinely does not contain it**, and inventing categories
to hit a target is exactly what the anti-fabrication rule forbids:

- **1 use-type:** `cabarrus-county-plan-reviews` (`Building`/`Site`/`NA` only),
  `savannah-commercial-building-permits` (layer 0 is commercial-only; the residential companion is
  layer `/1` and is not in the packet).
- **2 use-types:** `durham-building-permits`, `sioux-falls-building-permits`,
  `overland-park-building-permits`, `topeka-building-permits` (every value is residential),
  `little-rock-permits`.
- **1 bucket:** `louisville-active-construction-permits` (status is `Issued` on all 23,297 rows) and
  `salem-structure-permits` (`Issued` on all 832) — the Frisco single-`ISSUED` precedent.
- **`kenton-county-devtracking-permits` publishes only ~59 of 1,622 rows**: `PROJECT_ST` is blank on
  1,563 (96 percent), and the connector drops a blank status (`blank_status`, l.233). Fail-closed by
  design, recorded rather than papered over.

### Two previously-rejected jurisdictions REOPENED

- **Saint Paul MN** — the MINNESOTA WIRE PASS recorded "St. Paul's org is live but its permits layer
  STALLED at 2025-06-30". This is a **different service** (org `9meaaHE3uiba0zr8`,
  `Approved_Building_Permits`) and it is current: 29,703 rows carry `ISSUEDATE >= 2024-07-28`.
- **San Jose CA** — the CALIFORNIA WIRE PASS rejected `planningpermits30` because every row carried
  the opaque status code `30`. This is a **different service** (`PLN_PermitsAndComplaints` layer 8)
  with a real 45-value vocabulary and the richest `type_map` in this pass (all six use-types).

### New Hanover — recovered, not skipped

Every full-table groupBy against `gis.nhcgov.com/.../BuildingPermits/FeatureServer/0` **aborted at
the 30 s probe timeout across two rounds** (482,334 rows). It is not an unusable source: narrowing
the scan to `ISSUE_DATE > 2025-01-01` returned both vocabularies cleanly (74 types, 18 statuses), and
the **runtime query is ZIP-scoped so it never runs a full-table scan** either. Caveat recorded: the
vocabularies were captured from that narrowed window, so a value occurring only in the
2024-07 → 2025-01 slice of the `recency_days: 730` window would log as unmapped rather than
mis-bucket.

### `recency_days` — added beyond the packet, with measured justification

The packet does not mention `recency_days`. It is set on 13 entries where a ZIP/envelope pull would
otherwise approach or exceed `max_rows` (20,000) — `ZIPCODE='28401'` alone returns **51,232** rows.
`max_rows` truncation is newest-first, so it is a safe backstop, but the cached-row size is the real
constraint (the CLEVELAND 5.98 MB ceiling). Measured trailing-2-year counts drove each choice, e.g.
New Hanover 51,232 → 5,328 · Boone 14,806 → 3,189 · Brunswick 276,775 → 91,704.
**Virginia Beach gets the tightest window (365 days)** because it is the one geometry-less endpoint:
every row it returns must be geocoded, and 23451 alone holds 15,981 rows all-time vs 2,646 in the
trailing year.

### Virginia Beach — the one geometry-less endpoint

`has_geometry: false` in the packet, confirmed live: the layer serves attributes only, with no
`esriGeometryPoint` and no lat/lng columns. So the packet's blanket "use `spatial_point_col`
= `geometry`" does not apply — records place through the engine's **geocode path** (Anaheim/Boulder
precedent) with `geocode_assemble: true`, since `StreetAddress` is street-only. ZIP scoping is native
(`Zip`), so no `spatial_zip_radius_mi`.

### Not yet live — deploy is the remaining step

`jurisdiction-registry.json` is a static import bundled into the edge function
(`index.ts:69`, `import jurisdictionRegistry from "./jurisdiction-registry.json"`). These 26 entries
therefore do **nothing** until `deploy-edge-functions.yml` runs for `get-address-report`, and the
affected ZIP pages carry no records until the cache refreshes (`dev_refresh_fire`, daily 09:00 UTC).
All **558** ZIP pages in the 26 covered counties were measured at **0 development-backed sites** —
every one is on the bare EPA facilities floor today.

---

## PHASE 2 ARCGIS NO-STATUS WIRE PASS (2026-07-28) — all 12 endpoints wired (arcgis 88 → 100, registry 112 → 124)

Source brief: `docs/implementation-packets/claude_code_phase2_prompt.md` +
`claude_code_implementation.json` → `phase2_arcgis_no_status` (12 endpoints, 247 ZIPs).
**Config only — no connector, engine or schema change.** Branch `claude/phase2-arcgis-no-status`.
Vocabularies are VERBATIM live groupBy output; four `recon-fetch` rounds — **30380143920**,
**30380342906**, **30380564556**, **30380718707** (targets under `scripts/recon/p2-*.json`).

### STANDING ANSWER — `status_const` does NOT bypass `status_to_bucket`

The Phase 2 brief says to set `status_const: "operating"` and *"set `status_to_bucket` to null or
omit"*, "to bypass status_to_bucket entirely". **That is wrong and would have emitted ZERO records
from all 12 endpoints.** The connector applies the constant as the row's `status_raw`
(`arcgis.ts:232`) and then buckets it through the same lookup as a live value (`l.218`); its own
docstring says so — *"Applied verbatim as each row's status_raw and bucketed through
status_to_bucket like any live value"* (`l.79`). With the map omitted the lookup is empty, every row
counts as an unmapped status, and `continue` drops it. `status_to_bucket` is also a **required**
field on the interface (`l.51`), so omitting it would make `buildBucketLookup` throw.

Every Phase 2 entry therefore pairs `status_const: "operating"` with
`"operating": ["operating"]` — the shape `nvdot-project-boundaries` already uses.

⚠️ **Pre-existing defect noticed while confirming this** (NOT touched by this PR, flagged for the
owner): **`san-antonio-prelim-plan-review`** sets `status_const: "proposed"` but has **all four
buckets empty**, so by the same mechanism it emits **zero records**. It needs
`"proposed": ["proposed"]`.

### Two packet data errors corrected on evidence

1. **Aurora's `date_field` is a corrupted literal** — the packet gives `"(2021-07-26"`. The real
   column is **`IssueDate`** (verified: 41,327 rows `>= 2024-07-28` of 164,091).
2. **Loudoun's ZIP column is NUMERIC.** The connector's default predicate `ZI_ZIP='20147'` returns
   HTTP 400 *"Unable to complete operation"*; unquoted `ZI_ZIP = 20147` returns **7,915**. Wired via
   `zip_where_template`, the documented escape hatch — `column_map.zip` would have silently failed.

### Charleston — scope corrected by measurement, then wired

`energov_history` is not a building-permit layer; it is **every** Energov case. A live `MODULENAME`
groupBy: **InspectionManagement 229,975** · PermitManagement 111,000 · PlanManagement 33,533 ·
CodeManagement 3,784 · ProjectManagement 3,139 · RequestManagement 2,315 · BusinessLicenseEntity 128
· IndividualLicense 40 · ApplicationManagement 13 = 383,927. **60% of the layer is inspections** —
which is also why the packet's `WORKCLASS` is blank on 239,354 rows (62%): an inspection has no work
class. `extra_where: "MODULENAME = 'PermitManagement'"` drops inspections, licences and code cases
**at source** (the Seattle/Chicago precedent), leaving real permits.

### Field deviations from the packet, each on evidence

| Endpoint | Packet field | Used instead | Why |
|---|---|---|---|
| Huntsville AL | `TypeOfWork` | `OccupancyType` | `TypeOfWork` is a work class (New Construction / Alteration / Addition) |
| Knoxville TN | `PERMITTYPE` | `LANDUSE` | opaque abbreviations with no domain — `CO` could be Commercial or Certificate of Occupancy |
| Aurora CO | `FolderDesc` | `SubDesc` | `FolderDesc` is permit-PROCESS categories (Counter Permit 71,480) — how it was filed, not what was built |
| Albuquerque NM | `TypeofWork` | `TypeofStructure` | work class vs building use |
| Thurston WA | `BPTYPE` | `BPTYPE_Desc` | `SF`/`MH`/`DEMOB` codes vs readable twin |

### Sheridan WY — wired, with a recorded limitation

`Type_of_Bu` is **free text**, not a controlled vocabulary: hundreds of values, **285 of the 363
parsed occur exactly once**, inconsistent casing and leading spaces (`" single family dwelling"`,
`" garage"`, `"Change of Use - Oil field service business"`), and the response was still truncated.
A *complete* type_map is impossible. Only unambiguous high-frequency values are mapped (keys stored
**trimmed**, which merges the leading-space variants); the long tail fails closed to `unclassified`
rather than be invented. Records still emit with their own coordinates and `record_url`.

### Thurston WA — the coordinate trap

`X`/`Y` look like coordinate columns but are **state-plane** (wkid 102749). `column_map` reads the
flattened geometry (`__lat`/`__lng`), which the connector reprojects to 4326 — mapping `X`/`Y` would
have placed every marker in the wrong hemisphere.

### Wired (12)

| registry_id | Coverage | type values | use-types | ZIP scoping | recency_days |
|---|---|---|---|---|---|
| `new-castle-county-permits` | DE/New Castle | 3 | 2 | spatial 5 mi | 730 |
| `loudoun-county-residential-permits` | VA/Loudoun | 6 | 1 | `zip_where_template` | — |
| `charleston-county-permits` | SC/Charleston | 41 | 4 | spatial 5 mi | 730 |
| `huntsville-building-permits` | AL/Madison | 6 | 2 | spatial 5 mi | — |
| `chattanooga-permits-archive` | TN/Hamilton | 2 | 2 | spatial 5 mi | 730 |
| `knoxville-building-permits` | TN/Knox | 19 | 6 | spatial 5 mi | 730 |
| `desoto-county-permits` | MS/DeSoto | 4 | 2 | spatial 5 mi | — |
| `flathead-county-building-permits` | MT/Flathead | 6 | 3 | spatial 5 mi | — |
| `aurora-building-permits` | CO/Adams + CO/Arapahoe | 44 | 6 | spatial 5 mi | 730 |
| `sheridan-county-building-permits` | WY/Sheridan | 16 | 2 | spatial 5 mi | — |
| `albuquerque-building-permits` | NM/Bernalillo | 26 | 4 | spatial 5 mi | 730 |
| `thurston-county-residential-permits` | WA/Thurston | 5 | 2 | native `ZIP5` | 730 |
### Honest shape limits and scope notes

- **`loudoun-county-residential-permits` has ONE use-type** — it is a residential-only layer
  (`UNIT_TYPE` is entirely single-family/multi-family/group-quarters).
- **`chattanooga-permits-archive` is a FROZEN ARCHIVE** — the layer is literally named
  `Chatt_permits_to_12_31_2025` and spans 2006-01-01 → 2025-12-31; it will not gain new permits.
- **`flathead-county-building-permits` is layer `/1`, "Current Year Permits" — 243 rows.** Layer
  `/0` holds prior years and is not in the packet, so it is not wired.
- **`aurora-building-permits` declares BOTH Adams and Arapahoe** — Aurora straddles the line,
  confirmed against our own rows (80010/80011/80019 Adams; 80012–80016 Arapahoe).
- Two hosts were flaky during recon and needed retries: Charleston (`fetch failed` ×2) and Knox
  (HTTP 503 ×2). Both succeeded on retry; neither is an unusable source.

### Not yet live — deploy is the remaining step

Same as Phase 1: `jurisdiction-registry.json` is a static import bundled into the edge function
(`index.ts:69`), so these 12 entries do nothing until `deploy-edge-functions.yml` runs for
`get-address-report` and the cache refreshes (`dev_refresh_fire`, daily 09:00 UTC).

---

## PHASE 4 SPECIAL-HANDLING WIRE PASS (2026-07-28) — 3 of 6 endpoints wired (registry 125 → 128), 3 rejected with receipts

Source brief: `docs/implementation-packets/claude_code_phase4_prompt.md` +
`claude_code_implementation.json` → `phase4_special_handling` (6 endpoints, 533 ZIPs).
**Config only — no connector, engine or schema change.** Branch `claude/phase4-special-handling`.
Every vocabulary below is VERBATIM live output; four `recon-fetch` rounds — **30384902474**,
**30385163406**, **30385461375**, **30385625756** (targets under `scripts/recon/p4-*.json`).

### STANDING ANSWER — on **socrata**, `status_const` DOES bypass `status_to_bucket` (the opposite of arcgis)

The Phase 2 standing answer above ("`status_const` does NOT bypass `status_to_bucket`") is an
**arcgis** fact and does not carry to the socrata connector. `sources/socrata.ts` assigns the
constant to *both* sides directly — `statusRaw = entry.status_const; bucket = entry.status_const;`
(l.283-285) — and never consults the lookup, so a socrata `status_const` entry keeps all four
buckets **empty** (the `east-baton-rouge-building-permits` / `marin-county-building-permits`
shape), while an arcgis one must echo the constant into its bucket. Wiring either connector with
the other's shape emits zero records. Both new socrata entries here use the empty-bucket form; the
one new arcgis entry has a real status column and no constant at all.

### Wired (3)

| registry_id | platform | jurisdiction | special handling | live receipt |
|---|---|---|---|---|
| `buffalo-building-permits` | socrata | City of Buffalo (NY/Erie) | no status column → `status_const` | 14214 → **67** rows, 14216 → **92** on the exact query the connector builds |
| `prince-georges-county-permits` | socrata | Prince George's County (MD) | no geometry → `geocode_assemble`; **numeric ZIP** | 20772 → **33**, 20740 → **13**, 20785 → **7** |
| `butler-county-ks-permits` | arcgis | Butler County (KS) | no jobsite ZIP → `spatial_zip_radius_mi` | envelope smoke returns real Butler points, lat 37.67–37.76 |

### Coverage strings verified against the live `communities` table

The coverage gate matches `communities.state`/`county` verbatim (trim + lowercase), so a wrong
county string is a silent no-op — the `harris-county-permits` failure class. Queried live:
**NY/`Erie` → 72 ZIP pages**, **MD/`Prince George's` → 36**, **KS/`Butler` → 19** — each exactly the
ZIP count the packet lists for that endpoint, so all three entries have a real surface the moment
the function is deployed. (The rejected three would have had one too: NJ's ten counties hold 359 ZIP
pages, VA/Arlington 11, WI/Milwaukee 36 — their blockers are the datasets, not our coverage.)

Every vocabulary is complete — each set sums **exactly** to its row count: Buffalo 27 `aptype`
values = 275,572; Prince George's 3 `permit_category` = 461,508 (and 115 `permit_type` = 461,508);
Butler 9 `open_closed` + 1 null = 911.

### Prince George's — `zip_code` is a NUMBER (the connector's default predicate 400s)

The socrata connector's default ZIP clause is `upper(zip_code)='20772'`, which the portal rejects:
`HTTP 400 query.soql.type-mismatch — "Type mismatch for upper, is number"` (verified live, run
30385461375). `zip_numeric: true` switches it to `zip_code=20772`, which returns rows. This is the
`east-baton-rouge-building-permits` option and the second time it has been needed; **check the ZIP
column's TYPE before wiring any socrata entry** — the failure is a hard 400, not an empty result,
so it would have surfaced only after deploy.

### Butler KS — the packet's boolean type flags are "No" on 100% of rows

The brief specifies a custom `type_map` over `buildingpermit` / `solarpermit` /
`buildingsiteonlypermit` ("all Yes/No strings", *"If `buildingpermit = "Yes"` → Residential or
Commercial … If `solarpermit = "Yes"` → Utility"*). **A groupBy over all three fields returns
exactly ONE combination:** `{buildingpermit:"No", buildingsiteonlypermit:"No", solarpermit:"No"}`,
`n=911` — there is no `Yes` anywhere in the layer. Their field *aliases* explain why: "Building
Permit **Complete**", "Solar Permit **Complete**", "Building Site Only Permit **Complete**" — they
are workflow-completion checkboxes (`defaultValue: "No"`), not permit-type flags. A `type_map` over
them would classify every record identically and carry zero information.

The only other candidate, `zoning` (16 verbatim values summing to 911 — RURAL RESIDENTIAL DISTRICT
363, AGRICULTURAL DISTRICT 40 192, AGRICULTURAL DISTRICT 80 133, URBAN JURISDICTION 126, …), is the
**parcel's** zoning district, not the permit's use; mapping it would invent a classification the
source never states. The entry therefore ships with **no `type_map`** and every record is
`use_type:"unclassified"` (logged) — the fail-closed outcome the registry rules prescribe, not a
guess. **Standing answer: a boolean-flag "type" field must be proven to vary before a `type_map` is
built on it — a single groupBy combination means the field is a workflow checkbox, not a classifier.**

Butler's other trap: the layer's only ZIP field is `cama_zip`, the CAMA landowner's **mailing** ZIP
(ZIP+4, frequently out of state — 01801 MA, 15317 PA, 30068 GA observed), **not** the jobsite. It is
not mapped; scoping is `spatial_zip_radius_mi: 5` on the layer's own point geometry.

### NOT wired — 3 rejections with receipts

1. **NJ statewide (`data.nj.gov` `w9se-dmra`) — unscopable and unplaceable.** ⬆️ **SUPERSEDED 2026-12-10 (see "NEW JERSEY block/lot pass" at the end of this file): block + lot + municipality code DOES place a permit, through the state's own parcel layer. The reasoning below is the dated record; it never tested that join.** The dataset has **no
   ZIP column, no street-address column and no geometry**: the 36 columns are comu/treasurycode/
   muniname/munitype/county/recordid/**block**/**lot**/permitno/status/permitstatusdesc/permitdate/
   certdate/permittype/permittypedesc/certtype/certtypedesc/certcount/…fees…/usegroup/usegroupdesc/
   censusnumber/censusdesc/public/source/sourcedesc/version/processdate/pk. The socrata connector
   needs either a ZIP column or `spatial_point_col` + radius; it has neither, so the entry would be
   quarantined ("no zip column mapped — statewide dataset skipped") and emit nothing. There is also
   nothing to geocode — block/lot is not an address, and the packet's fallback ("municipality
   centroid lookup") would place every permit in a town at one fabricated point, which the
   anti-fabrication directive forbids. Other findings while confirming: the row count is
   **2,755,796**, not the packet's 99,808; `permitstatusdesc` has only 2 values (Permit 1,418,735 /
   Certificate 1,337,061); and `permitdate` ranges **1113-11-11 → 2925-08-15** (unusable dates).
2. **Arlington VA (`datahub-v2.arlingtonva.us/api/RealEstate/Permit`) — no connector, and no
   scopable field.** `platform: "json_api"` does not exist: `sources/` holds arcgis, socrata, ckan,
   csv, carto (+ tceq-cr, tdlr-tabs) only, and `index.ts` calls exactly those. Even with a
   connector, the response has **no ZIP, no address and no geometry** (permitKey, provalLrsnId,
   realEstatePropertyCode, permitNbr, permitActivationDate, permitCode, permitCostEstimateAmt,
   permitCompletedDate, permitCompletedPct, permitNoteText) — records join to parcels by
   `realEstatePropertyCode`, and no parcel endpoint is in scope for this packet. The packet's own
   date field, **`permitActivationDate`, is an empty string on every sampled record**.
3. **Milwaukee WI (`data.milwaukee.gov` CKAN `828e9630-…`) — no ZIP column.** The resource's 10
   fields are `_id`, Date Opened, **Address**, Record ID, Permit Type, Status, Date Issued,
   Construction Total Cost, Use of Building, Dwelling units impact (16,685 rows). `sources/ckan.ts`
   requires a mapped ZIP column and quarantines the resource otherwise ("no zip column mapped —
   resource skipped for ZIP report"); the CKAN connector has no spatial-radius option and no
   `geocode_assemble`, and the Address values are street-only ("2033 S 24TH ST"), the same
   ungeolocatable shape that rejected Somerville MA and Orlando FL.

All three are documented, not wired — an unusable source is documented, never wired.

### ⚠️ Pre-existing defect noticed while confirming this (NOT touched by this PR)

**`cincinnati-building-permits` (socrata) carries `include_types: ["Building","Wrecking"]`, which
the socrata connector never reads.** `include_types` is a **csv-only** option (`sources/csv.ts:61`,
applied at `l.316`); `grep -rn include_types sources/ index.ts` matches csv.ts and nothing else. The
entry's intended noise filter is therefore inert — every Cincinnati permit type is ingested. The fix
is to move the filter into `extra_where` (the socrata equivalent), but that changes what a live
state renders, so it is flagged for the owner rather than changed here.

### Not yet live — deploy is the remaining step

Same as Phases 1–3: `jurisdiction-registry.json` is a static import bundled into the edge function
(`index.ts:69`), so these 3 entries do nothing until `deploy-edge-functions.yml` runs for
`get-address-report` and the cache refreshes (`dev_refresh_fire`, daily 09:00 UTC).

---

## SUSSEX COUNTY DE — RE-EXAMINED AND STILL NOT WIREABLE (2026-07-28)

`map.sussexcountyde.gov/trdserver/rest/services/Permit_Points/MapServer/0` — the one endpoint
skipped in the Phase 1 ArcGIS pass. Re-opened on instruction to hunt for a status codebook.
Branch `claude/skipped-endpoints-geocode`; three `recon-fetch` rounds — **30389940983**,
**30390093619**, **30390265675** (targets under `scripts/recon/sussex-round*.json`).
**Outcome: no registry entry. The blocker is unchanged and is now proven from five independent
angles instead of three.**

Everything else about this layer is good: `esriGeometryPoint` in WGS84, 827,020 rows, a readable
`a_use_desc` type source, and per-row parcel ids. The single blocker is that its lifecycle status
cannot be decoded, and the dominant code covers **87%** of the layer.

### No public codebook exists — five independent probes

1. **Field domains are null.** `a_status` carries `"domain": null` on **both** the MapServer and
   the FeatureServer view of the same layer (`.../FeatureServer/0?f=json`).
2. **`queryDomains` returns nothing.** The service advertises `"supportsQueryDomains": true`, and
   `.../MapServer/queryDomains?layers=[0]&f=json` answers **`{"domains":[]}`**.
3. **No lookup table.** The service root reports exactly one layer and **`"tables":[]`**.
4. **The publisher attached no documentation.** The service's own portal item
   (`serviceItemId 75d84889df3c45c98365e3b5b9619c6c`) carries `"description": null`,
   `"documentation": null`, `"snippet": "."`, `"tags": ["."]`, `scoreCompleteness 35`.
5. **The folders that would hold a companion permits service are not public.** Both
   `/trdserver/rest/services/Community_Development?f=json` and `/Munis?f=json` return
   **`{"error":{"code":499,"message":"Token Required"}}`**. (`Planning_And_Zoning` IS public and
   holds only wetlands + a transportation-improvement-district layer.)

Plus the Phase 1 findings that still hold: the MapServer legend renders a single unlabeled symbol,
and `a_status` × `a_project_shdesc` is orthogonal (`BEAC`, `CO`, `NO` all appear under `ACC. STRUC`).

### The obvious guess is affirmatively WRONG, not merely unproven

The tempting read is "`C` = closed/completed, `O` = open." Live evidence refutes it as a safe
default. `a_status` × count/min/max `pt_p_issue_date`, all 12 values (a groupBy over `1=1`, so the
set is complete by construction and sums to the layer):

| a_status | n | min issue date | max issue date |
|---|---|---|---|
| `C   ` | 721,713 | 1982-06-01 | **2032-02-15** |
| `O   ` | 97,926 | 2004-10-29 | 2026-07-23 |
| `CO  ` | 3,896 | 2012-10-03 | 2026-07-22 |
| `NO  ` | 1,686 | 2020-07-14 | 2026-07-23 |
| `E   ` | 1,339 | 2007-05-16 | 2025-04-29 |
| `HIST` | 94 | 1982-12-10 | 2016-12-09 |
| `FLR ` | 30 | *(null)* | *(null)* |
| `BEAC` | 26 | 2019-11-12 | 2025-04-04 |
| `PERM` | 111 | *(null)* | *(null)* |
| `OO  ` | 170 | *(null)* | *(null)* |
| `PNZ ` | 20 | *(null)* | *(null)* |
| `'    '` | 9 | 2016-10-14 | 2021-07-14 |

**`C` is not an archival marker: 35,515 `C` rows carry an issue date after 2025-01-01, versus
18,271 `O` rows** (`returnCountOnly` on each) — and `C`'s max issue date is **forward-dated to
2032**. So `C` is the normal code for brand-new permits too, and bucketing it as `operating`
("built") would stamp 721,713 records — including 35,515 issued in the last 18 months — with a
lifecycle the source never states. That is the exact failure the registry's "NEVER GUESS THE
BUCKET" rule exists to prevent, at the largest scale it could occur.

**A second undecoded status dimension cross-cuts the first.** `h_mun_stat` (1 char, 8 values)
splits every `a_status`: `C` alone is 691,646 under `h_mun_stat=C`, 17,134 under `W`, 11,702 under
`A`, 925 under `X`, 225 under `D`, 77 under `E`, 4 under `H`. So even a correct decode of
`a_status` would not settle the lifecycle on its own.

Four of the twelve codes (`FLR` 30, `OO` 170, `PERM` 111, `PNZ` 20 — 331 rows) carry **no issue
date at all**, so they would be excluded regardless.

**Standing answer: "map it to the best of your ability" is not available for a status vocabulary.**
`status_to_bucket` is an exact verbatim lookup and an unmapped value fails closed; a partial map
built only from codes we can *guess* would publish a few hundred rows while excluding 826,000+, and
a wrong `C` would mis-bucket the whole layer. Wiring this needs a codebook from Sussex County —
a records request or a published data dictionary — not more probing.

### Bonus finding for whoever wires it later — the layer duplicates each permit per fee module

`pt_a_permit_no` is **not** unique and is **recycled across years**. Permit `158677` returns three
rows: OBJECTID 1 (`pt_f_pifm_key` `FSF`, issued 2021-06-07), OBJECTID 2 (`POT`, same date, all
other mapped fields identical) and OBJECTID 353543 (`HIST`, issued **1996-08-05**). Mapping
`case_number: "pt_a_permit_no"` is therefore the correct choice: `source_id` becomes
`arcgis:<entry>:158677` for the FSF/POT pair, so engine v22's exact-identity dedup collapses them,
while the 1996 row survives as a distinct record because `file_date` is part of the dedup key.
Left unmapped (e.g. falling back to OBJECTID), the same permit would be emitted 2-3× per ZIP page.

Other shape notes for a future wire: no ZIP column and no address column anywhere in the 27 fields,
so ZIP scoping must be `spatial_zip_radius_mi` on the layer's own points; `a_use_desc`
("RESIDENTIAL SINGLE FAMILY", …) is the readable type source; `h_description1`/`h_description2` are
right-padded 60-char fragments of one description.
---

## SAINT PAUL RETIRED FROM THE REGISTRY (2026-07-28) — arcgis 129 → 128

`saint-paul-approved-building-permits` (MN/Ramsey), wired in the Phase 1 ArcGIS pass, is
**removed**. Founder call, on these live receipts from the post-deploy probe of the deployed
function (`get-address-report` v105):

- **It never served a page.** ZIPs 55101 and 55102 each timed out the WHOLE report —
  `Timeout of 90000 ms reached`, and again `Timeout of 150000 ms reached` — so those pages
  returned nothing at all, not even the EPA facilities floor.
- **The layer is stalled.** `max(ISSUEDATE) = 2025-06-30 21:57:20 UTC` (live `outStatistics`),
  so every record it could cache is ≥13 months old.
- **No config combination could rescue it.** `ISSUEDATE > DATE '2025-07-28'` returns **0 rows**
  at both 5 mi and 3 mi, so a 365-day window would have silently zeroed the entry; and at
  730 days the volume is 27,639 rows at 5 mi / 14,898 at 3 mi, which at the measured engine
  ratio (~1,013 bytes of output per record) implies a ~14–19 MB cached row against a ~3.5 MB
  working ceiling. PR #426 landed the `out_fields` + `page_size` projection that fixes the
  fetch time; it could not fix the payload, because the payload is the problem.
- This is the same stall the **MINNESOTA WIRE PASS** recorded before Phase 1 wired it —
  *"St. Paul's org is live but its permits layer STALLED at 2025-06-30"*.

**Ramsey County's 17 ZIP pages fall back to the EPA facilities floor**, which is what they
already display (their cached rows carry 0 sourced sites). No page loses content.

**The layer stays on the nightly reprobe list** — `scripts/source-monitor-targets.json` tracks
it as `stpaul-approved-building-permits`, untouched by this PR, so the monitor will flag it if
Saint Paul resumes publishing. Re-wiring then is one appended registry entry.

**Standing answer: freshness is a wiring gate, not a post-wire discovery.** Check
`max(<date column>)` BEFORE adding an entry — a stalled layer that fits the schema perfectly
still cannot serve a "what's being built near you" page, and a recency window applied to it
produces a silent zero rather than a visible failure.

---

## SUSSEX COUNTY DE — WIRED via CONDITIONAL USE (2026-07-31) — `sussex-county-de-conditional-use` (arcgis 101 → 102)

### First: this does NOT overturn "SUSSEX COUNTY DE — RE-EXAMINED AND STILL NOT WIREABLE (2026-07-28)"

Both records stand. They are **different endpoints on different hosts**, and reading them as
contradictory is the mistake this section exists to prevent:

| | 2026-07-28 — rejected, still rejected | 2026-07-31 — wired |
|---|---|---|
| host | `map.sussexcountyde.gov/**trdserver**/` | `maps.sussexcountyde.gov/**server**/` |
| layer | `Permit_Points/MapServer/0` | `Hosted/Conditional_Use_View/FeatureServer/0` |
| content | building permit POINTS | conditional-use APPLICATIONS |
| rows | 827,020 | 2,566 |
| blocker | `a_status` undecodable — no domain, no `queryDomains`, no lookup table, no publisher docs; `C` is 87% of the layer and forward-dated to 2032, so bucketing it would mis-stamp 721,713 records | none — vocabulary enumerates completely |

The Permit_Points blocker is **unchanged**: it still needs a codebook from the county, not more
probing. Do not wire it. The earlier pass simply never reached this second server — it was hunting
a codebook for the layer it already had.

### Why this county mattered enough to look twice

Sussex is the **only dark Delaware county**: 22 of DE's 68 ZIP pages, with Kent (17/17) and New
Castle (29/29) already carrying their own county source. DE is one county away from the 90% bar.

### Liveness — three-part test, all three pass

Clean NAME (`Conditional_Use_View`, no `test`/`archive`/`NOT IN USE`) · correct ENTITY (Sussex
County DE Planning & Zoning, on the county's own enterprise server) · recent DATES — newest
`application_rcvd_date` **2026-07-27**, three days before wiring. 2,566 rows, POLYGON geometry
riding the shipped `featurePoint()` centroid path.

### Status vocabulary — VERBATIM and COMPLETE

Live groupBy on `cc_decision`, `exceededTransferLimit: false`, **16 values summing to EXACTLY
2,566** — the positive control that makes the enumeration trustworthy:

`Approved` 1864 · `Denied` 238 · `Withdrawn` 187 · *(null)* 172 · `WITHDRAWN` 53 · `APPROVED` 33 ·
`Approval` 7 · `Approved ` 3 · `DENIED` 2 · `Deferred` 1 · `Defered` 1 · `Approved with Conditions` 1 ·
`Approved with revised conditiona` 1 · `WITHDRAWN BY APPLICANT` 1 · `WITHDRAWN BY COUNTY` 1 ·
`8/19/2025` 1

Mapped verbatim; the connector trims both sides, so `Approved ` folds onto `Approved`.
**173 rows stay deliberately UNMAPPED and fail closed:** the 172 nulls (filed, no Council decision
yet) and the single `8/19/2025` — a date typed into a decision field, a publisher data-entry error
with no bucketable meaning. Dropped, never guessed.

### The type field needed a connector change — and the obvious shortcut was WRONG

`proposed_use` is the semantically correct column and is **free prose**: 400+ distinct values over
2,566 rows, overwhelmingly n=1, with typos (`electrial subsation`, `mantenance dispatch office`)
and whole sentences (`operate a food truck for a period exceeding three days`). **Rule 5 terminal**
— no `type_map` can exist.

`current_zoning` **is** a closed vocabulary — 38 values summing to exactly 2,566 — and was
**REJECTED as the type source anyway**, which is the finding worth carrying:

> **A conditional use is BY DEFINITION something the existing zoning does not allow.** Zoning
> describes the PARCEL; `use_type` must describe the PROPOSAL. Mapping `AR-1 → Residential` would
> have labelled an electrical-substation application "Residential" — on 1,987 of 2,566 rows. A
> closed, tidy, live vocabulary can still be the wrong column, and it is more dangerous than a
> missing one because it looks complete.

So `use_type_const` now exists in `sources/arcgis.ts`, mirroring `status_const`, set to
**`Development`** — the generic member of the closed `TYPE_EXACT` vocabulary, rendering the "Other
project" pin and asserting nothing about the use (Phoenix residual-bucket precedent).

### It closed a latent FALSE-LIVE trap

The Live scoreboard's `entryCompleteness()` **already accepted `use_type_const`** as satisfying the
pin-icon requirement — while **no connector implemented it and no registry entry used it**. The
first entry to set it would have been counted toward its state's Live percentage while the
connector emitted `use_type: "unclassified"` and the pages rendered unclassified pins, with nothing
failing anywhere. Setting both a constant and a `type_map` is now a **quarantined config error**
rather than a silent precedence decision.

### Coverage receipts — records land county-wide, not in one cluster

Live envelope probes at the connector's own `spatial_zip_radius_mi: 5` (Rule 13 — same scope the
connector asks), around real ZIP centroids spanning the county:
**19966 Millsboro 452 · 19930 Bethany Beach 284 · 19975 Selbyville 286 · 19973 Seaford 236.**

`record_url_precision: "dataset"` — the layer carries no per-case URL column and Sussex's case
search is not addressable per `application_number`, so templating one would be guessing.


## COVERAGE-EXTENSION PASS (2026-08-01) — 108 dark pages lifted, ~39,000 records, **config only**

No connector, engine or schema change in the entire pass. Every entry below is one or two added
`coverage` elements on an **existing** registry entry, except `coconino-county-permits` and
`bend-or-permit-applications`, which are new entries.

### The method — a straddling-city ranking, computed locally, then probed live

The seam: a city's permit layer does not stop at the county line, but its registry entry usually
declares one county. For every entry carrying `spatial_zip_radius_mi`, compute which **dark** ZIP
pages in **undeclared** counties fall within range of that source's own **lit** ZIP centroids. That
ranking is a *lead list*; every candidate was then probed live against the layer before wiring.

**Probe with the connector's own envelope math, never an equivalent-looking one.** `envelopeFor()` is
`dLat = mi/69`, `dLng = mi/(69·cos(lat))`. A hand-rolled ±0.0724° box (right for latitude, wrong for
longitude at 34.8°N) returned **0** for 35613; the connector's formula returns **133**. The hand-rolled
probe would have dropped a real page and filed it as an honest empty.

### Wired (13 extensions + 2 new sources)

| entry | coverage added | pages | records |
|---|---|---|---|
| `kcmo-building-permits` | MO Clay, MO Platte | 17 | 1,414 |
| `dekalb-county-building-permits` | GA Fulton, GA Gwinnett | 16 | 16,105 |
| `coconino-county-permits` *(new)* | AZ Coconino | 15 | 1,873 |
| `fairfax-recent-building-permits` | VA Arlington | 11 | 1,365 |
| `overland-park-building-permits` | KS Wyandotte | 8 | 1,932 |
| `kenton-county-devtracking-permits` | KY Campbell | 7 | 84 |
| `huntsville-building-permits` | AL Limestone | 5 | 2,754 |
| `new-orleans-permits` | LA Jefferson | 5 | 701 |
| `bend-or-permit-applications` *(new)* | OR Deschutes | 4 | 7,864 |
| `new-castle-county-permits` | PA Delaware, PA Chester | 5 | 41 |
| `durham-building-permits` | NC Orange | 3 | 3,049 |
| `minneapolis-ccs-permits` | MN Ramsey | 3 | 1,156 |
| `albuquerque-building-permits` | NM Sandoval | 2 | 191 |
| `denver-residential-construction-permits` | CO Jefferson | 5 | 216 |
| `aurora-building-permits` | CO Douglas | 1 | 342 |
| `chicago-building-permits` | IN Lake | 1 | 1 |

Every one carries a **positive control** measured before wiring and a **bidirectional gate proof**
after (records appear on the declared counties and nowhere else), with `0 missing record_url,
0 missing coordinates, 0 unclassified` across each affected source.

Two are cross-**state** extensions, which the `{state, county}` coverage shape permits and the radius
semantics justify: `new-castle-county-permits` (a Delaware county layer reaching PA ZIPs along the
line) and `chicago-building-permits` → IN Lake.

### Reverted

- **`salem-or-structure-permits` — a DUPLICATE, removed.** `salem-structure-permits` was already wired
  on the **identical `service_url`**. The two entries had different `registry_id`s, so exact-identity
  dedup could not collapse them and every Salem permit cached twice (97310 783 + 404, 97302 692 + 431,
  97301 678 + 406, …). Purged; 0 records remain.
  > **Standing answer — before wiring ANY source, grep the registry for every state in the candidate's
  > coverage AND for the `service_url` host.** The URL match is the decisive check.
- **`adams-county-building-permits` → CO Jefferson — reverted on SIZE.** It produced **80001 at 20,041
  records / 19.65 MB**, the largest page in the cache, and 80002 at 16.26 MB. `denver-residential` kept
  5 of the 6 pages at 0.15/0.10 MB; only 80005 was lost.

### Rejections with receipts — do not re-probe

| candidate | receipt |
|---|---|
| Cass County MO (KCMO) | 0 rows for all 14 Cass ZIPs, with 64155 **4,969** / 64154 **4,106** as controls **in the same query** |
| DeKalb → GA Cobb | all 10 probed ZIPs 0, against DeKalb's 50,170 control |
| `butler-county-ks` → KS Sedgwick | control ZIP 66840 returned **1** record — the layer is empty there |
| `pierce-county-pals` → WA King | control 98303 **6,830** (healthy), but only 1 of 6 King ZIPs non-zero |
| `clark-county-active-dev-permits` → OR Multnomah | all 8 probed ZIPs 0 |
| `fairfax-active-site-construction` → VA Prince William | non-zero ZIPs at 24 / 11 / 8 in-envelope — below the noise floor |
| Birmingham AL (Jefferson, 60 dark) | CKAN portal live, permits **stalled at 2017** (`modified` 2017-06-29) |
| Alameda CA (51 dark) | Berkeley + Oakland Socrata catalogs complete; **neither publishes a permit ledger**. ⚠️ 2026-11-12: that is the CATALOG only. Oakland runs a public Accela planning/permit portal (anonymous search verified, not integrated) — `data/official-record-portals.json` |
| St. Louis County MO (63 dark) | host 404s; AGO title search returns St. Louis County **MINNESOTA** |
| Oakland County MI (78) · Oklahoma County OK (52) · Sedgwick KS (50) | hub 404 / 403 WAF / SPA shell, no JSON catalog |
| Lancaster County PA (56) | the layer is a **28-row annual aggregate** (`Year`, `Project_type`, `Units_permitted_by_type`) |
| Snohomish County WA (33) | well-shaped, but **stalled** — 0 rows dated 2026 vs 863 in 2025 |
| Anne Arundel MD (37) | REST live **with an `InspectionsPermits` folder** — `{"code":499,"message":"Token Required"}` |
| Howard County MD (21) | combined permits table → **403 "no row or column access to non-tabular tables"** |
| Westchester NY (75) | REST live; `Municity5` + `DOH_Permit` folders both **Token Required** |
| San Mateo CA (31) | permit datasets are **aggregates** ("PercentOfBuildingPermitsCreatedOnline") |
| San Luis Obispo CA (29) | **water-well** permits + building *footprints* only |
| Contra Costa (43) · Ventura (34) | REST roots live, **no permits folder** |
| Orange County CA (85) | OCGIS live; only county CIP — `Construction_Management_CIP_Projects` **51 rows**, `Future_Construction_Projects` **19** |

### `anaheim` Accela_Building_Permits — a good source, deliberately NOT wired

`services3.arcgis.com/hPs600I3X0RTaaaq/…/Accela_Building_Permits/FeatureServer/0` is **distinct from
the wired `anaheim-land-use-cases`** (`Open_Data_Land_Use_Permits`). Fresh (`modified` 2026-08-01),
**191,375 rows**, property addresses with the ZIP inline, real geometry, and complete vocabularies —
**17 `casestatus`**, **57 `typeofwork`**.

**It lifts zero dark pages.** `address LIKE '%{zip}%'` scoping reaches only Anaheim's own ZIPs, and all
seven are already lit (92805 187 · 92804 142 · 92806 135 · 92801 123 · 92802 113 · 92807 60 ·
92808 24). None of the 85 dark Orange ZIPs is an Anaheim ZIP. The mapping cost is real: `typeofwork`
contains a literal `"NULL"` string (5,111 rows), an empty string (649), and typo variants
(`Phototvoltaic with Micro-Inverters` 1,720 beside `Photovoltaic with Micro-Inverters` 508; six
spellings of tenant improvement) — each unmapped value drops records silently.

> **Standing answer — measure the LIFT before paying the mapping cost.** A source can be fresh,
> first-party, well-formed and complete and still be worth nothing, because every ZIP it reaches is
> already lit.

### ⚠️ Two defects found in EXISTING entries (not introduced by this pass)

- **`las-vegas-building-permits` is scoped and labelled by the OWNER'S MAILING ADDRESS.** `ZIP`, `CITY`,
  `STATE`, `ADDR1` are the `LEGALOWNER`'s address — e.g. `ZIP 92660 / NEWPORT BEACH / CA` on a permit
  whose property is `8526 DEL WEBB BLVD, Sun City Summerlin`. The entry selects on that ZIP and renders
  it as the record address; the true property address sits unused in `STNO`/`PREDIR`/`STNAME`/`SUFFIX`.
  Live: **3,099 records / 51 pages / 1,457 distinct addresses**, with `5795 BADURA AVE STE 180` carrying
  **174 records on one page** and the top 8 (all suite numbers) carrying 30 %. **The selection cannot be
  fixed in config — the layer exposes no property ZIP.** Founder call: retire, accept, or build a
  property-address path.
  - ✅ **RETIRED 2026-08-02, and the deciding measurement is that it costs ZERO pages.** Of the 51 Clark
    County pages carrying its records, **51 keep content from other sources and 0 go dark** — the ZIPs
    are already lit by `clark-county-active-projects`, `clv-planning-cases`,
    `henderson-residential-permits` and `henderson-commercial-permits`. So the choice was never
    "coverage vs correctness": keeping the entry bought no LIVE page and cost 3,121 records asserting a
    locality the source does not support. A resident of 89118 was shown 174 `ProdHome`/`Model` permits
    stacked on one builder's office suite while the homes actually being built appear on no page at all.
  - **Why the third option was closed, with a field inventory rather than an opinion.** Live layer
    metadata (pg_net, 2026-08-02, 436,181 rows): the fields are `APNO, APBLDGKEY, APTYPE, WORKTYPE,
    APPLICANT, APL_ADDRESS, BLDGAPPLSTATUS, ISSDTTM, DECLVLTN, CALCVLTN, STNO, PREDIR, STNAME, SUFFIX,
    POSTDIR, STSUB, SUBDIVCODEADR, PRCLID, SUBDIV, PRCLTYPE, SUBDIVCODEPRCL, BLOCK, LOT, LEGALOWNER,
    NAME, ADDR1, CITY, STATE, ZIP, CONTACTINFO, GALLONS, PUBLICDROPLIST, COMM, RES, MISC_FEES,
    CODE_ANALYSIS, NSCB, ObjectId` — **one ZIP field, the owner's, and no geometry.** Pointing
    `column_map.address` at `STNO/PREDIR/STNAME/SUFFIX` fixes the DISPLAY and leaves the SELECTION
    wrong, i.e. the right address on the wrong page — strictly worse than today. A property-address
    path would need the whole 436k-row layer bulk-geocoded off `PRCLID`/street fields into a ZIP before
    selection: a separate ingest job, not a connector option.
  - **How it comes back.** A City of Las Vegas dataset that exposes a property ZIP or per-record
    geometry, or the bulk pre-geocode pipeline above. The retired entry's full `_receipts` (freshness,
    the 9 verbatim `BLDGAPPLSTATUS` values, the rejected sibling services) are preserved in git history
    at the retiring commit, so re-wiring does not start from zero.
- **Audited whether that defect is systemic — it is NOT.** Records-per-distinct-point *within a single
  page* (the cross-page-duplication-free metric) separates cleanly: `las-vegas-building-permits` 41.2,
  `clv-planning-cases` 32.1, then `brunswick` 6.3 and 100+ others at **≤2.9**. `clv-planning-cases` was
  checked and is **benign** — one project files several distinct application types at one parcel
  (VUE PHASE III → SDR1 · ZON1 · GPA1 · MOD1). No change warranted.

### ⚠️ Correction — the "~3.5 MB working ceiling" quoted throughout this document is STALE

Measured cache-wide 2026-08-01, the real high-water mark is **19.61 MB (80022, 20,067 records)**, with
ten pages ≥18.6 MB. Earlier corrections in this file (3.5 MB → "Cleveland 44127 at 5.98 MB") are also
superseded. **Measure with `length(sites::text)`, not `pg_column_size(sites)`** — the latter reports
1.93 MB for those same rows because of TOAST compression, and the ceiling is a *transfer* figure.

## COVERAGE-EXTENSION PASS #2 (2026-08-02)

A second iteration of the straddling-city ranking, run because **the first pass changed its own
input**: 108 newly-lit pages create centroids that were not in the `lit` set when the ranking was
first computed, so seams open that did not exist before. Config only — `jurisdiction-registry.json`,
7 lines' worth of `coverage` objects, no connector or engine change.

**Method fix worth keeping: the `cov` table is now GENERATED FROM the registry, not hand-typed.**
The first pass used a literal `VALUES` list, which is a snapshot that silently goes stale the moment
an extension merges. Generating it from `jurisdiction-registry.json` means the ranking always reflects
what is actually deployed — and it is what surfaced the ~12 pairs below, none of which the first pass
had probed.

### Wired — 7 extensions, 22 pages, 4,224 records (measured after the refresh, not predicted)

| entry | coverage added | pages | records | in-envelope | control |
|---|---|---|---|---|---|
| `charleston-county-permits` | SC Berkeley | 4 | 2,007 | 2,046 | 2,296 |
| `johns-creek-building-permits` | GA Gwinnett | 2 | 964 | 1,224 | 3,158 |
| `canyon-county-building-permits` | ID Ada | 4 | 717 | 789 | 942 |
| `dekalb-county-building-permits` | GA Henry | 2 | 221 | 249 | 14,409 |
| `fairfax-recent-building-permits` | VA Prince William | 6 | 126 | 129 | 79 |
| `kent-county-de-building-permits` | MD Queen Anne's | 2 | 104 | 104 | 251 |
| `boone-county-ky-planning-board-actions` | OH Hamilton | 2 | 85 | 94 | 759 |

Largest resulting page **1.18 MB** (29486) — nowhere near any ceiling.

**Invariants across all 170,539 records these seven sources place cache-wide:
0 missing `record_url`, 0 point-scope records without coordinates, 0 unclassified.**

**Bidirectional gate proof, live receipts.** Each source appears in its declared counties and
nowhere else — e.g. `charleston-county-permits` → Charleston 25 pages / 19,577 + Berkeley 4 / 2,007
and no third county; `boone-county-ky-planning-board-actions` → Boone KY 8 / 1,438 + Hamilton OH
2 / 85; `fairfax-recent-building-permits` → Fairfax 47 / 17,641 + Arlington 11 / 1,365 +
Prince William 6 / 126.

### Rejections with receipts — do not re-probe

Every control below returned non-zero **in the same batch as the zeros**, so no zero here is a
broken query shape.

| candidate | receipt |
|---|---|
| `minneapolis-ccs-permits` → MN Dakota | 1 of 8 ZIPs non-zero (55120 = 125), control 55407 = **8,213** |
| `kenton-county-devtracking-permits` → OH Hamilton | 1 of 8 (45051 = 231), control 41011 = **923** |
| `pierce-county-pals-permits` → WA Thurston | 1 of 6 (98348 = **2,181**), control 98444 = **82,773** |
| `weld-county-site-plan-review` → CO Larimer | 1 of 3 (80534 = 11), control 80631 = **127** |
| `stamford-major-developments` → NY Westchester | 0 of 2, control 06901 = **44** |
| `cleveland-issued-building-permits` → OH Summit | 0 of 3, control 44127 = **4,518** |
| `denver-residential-construction-permits` → CO Douglas | 0 of 3, control 80211 = **1,014** |

⚠️ **Pierce → Thurston is the rejection to understand rather than revisit.** 98348 alone returns
**2,181** in-envelope records — by volume it is the second-biggest opportunity in this batch. It is
rejected because 1-of-6 is the same shape as the already-rejected `pierce → King`, and applying the
rule only when the volume is small would make the rule meaningless. If the bar is ever changed, change
it deliberately and re-probe both together.

### Two things this pass confirms about method

1. **An envelope count sizes a candidate set; the stored result is a different number.** Predicted
   4,635 across the seven, stored **4,224** — an 9% overshoot, with the gap concentrated where status
   or type mapping drops rows (29492: envelope 10 → stored 5). Close enough to trust the ranking,
   never close enough to report without measuring.
2. **Check for an existing entry on the target county BEFORE editing** (the Salem-duplicate rule,
   extended from "same URL host" to "same county"). Two of these seven targets were already covered —
   GA Gwinnett by `dekalb-county-building-permits`, OH Hamilton by `cincinnati-building-permits` — and
   both were fine, because the incumbent leaves the probed ZIPs dark and the new source is a different
   jurisdiction's records. Fine is the conclusion of the check, not a reason to skip it.

### ⚠️ A coverage extension's yield is NOT measurable at merge time — pass #1 was understated by 10 pages / 9,668 records

Found while sweeping the counties pass #2 had just touched: three Gwinnett pages lit up carrying
`dekalb-county-building-permits` records — an extension wired in **pass #1**, not pass #2. Those pages
had simply never been re-cached after that pass's deploy, so its report was written against a cache
that predated its own change.

Measured properly: **96 dark ZIPs across pass #1's target counties were last refreshed BEFORE that
pass's deploy** (`refreshed_at < 2026-08-01 18:18`, the `deploy-edge-functions` run) and had therefore
never been evaluated against the coverage it added. Re-firing all 96 lit **10 more pages carrying
9,668 records**:

| county | extension | pages gained | records |
|---|---|---|---|
| GA Fulton | `dekalb-county-building-permits` | 5 (30354, 30342, 30334, 30363, 30332) | 5,458 |
| CO Douglas | `aurora-building-permits` | 1 (80138) | 2,307 |
| GA Gwinnett | `dekalb-county-building-permits` | 3 (30071, 30093, 30078) | 1,884 |
| IN Lake | `chicago-building-permits` | 1 (46394) | 19 |

**Two of pass #1's entries change character entirely.** They were recorded as the two most marginal
wirings in the batch:

| entry | pass #1 recorded | actually |
|---|---|---|
| `chicago-building-permits` → IN Lake | 1 page, **1 record** | 2 pages, **20 records** |
| `aurora-building-permits` → CO Douglas | 1 page, **342 records** | 2 pages, **2,649 records** |
| `dekalb-county-building-permits` → GA Fulton + Gwinnett | 16 pages, 16,105 | **25 pages, 23,490** |
| `new-castle-county-permits` → PA Delaware + Chester | 5 pages, 41 | **15 pages, 174** |
| `minneapolis-ccs-permits` → MN Ramsey | 3 pages, 1,156 | **6 pages, 1,951** |
| `new-orleans-permits` → LA Jefferson | 5 pages, 701 | **6 pages, 912** |
| `overland-park-building-permits` → KS Wyandotte | 8 pages, 1,932 | 8 pages, **1,981** |

The rest (KCMO, Durham, Huntsville, Kenton, Fairfax→Arlington, Albuquerque, Denver→Jefferson) were
already fully measured and are unchanged.

**The standing answer:** after wiring a coverage extension, deploying is not the last step and
re-caching the *probed* ZIPs is not either. **Re-cache every still-dark ZIP in the target county whose
`refreshed_at` predates the deploy, then measure.** Otherwise the pass reports whatever fraction the
cron happened to have refreshed since — which is why the two extensions that looked least worth having
were the two most understated. Note this cuts one way only: it understates yield, and it never affects
a *rejection*, because rejections are probed live against the endpoint rather than read from cache.

**Consolidated invariants after both passes** — across all 817,346 records that the 21 sources touched
by pass #1 and pass #2 place over 675 pages: **0 missing `record_url`, 0 point-scope records without
coordinates, 0 unclassified.** Largest newly-lit page 2.06 MB (80138).

**Pass #2 final, fully measured** (was 22 pages / 4,224 before its own county sweep): **25 pages,
4,296 records** — `charleston → SC Berkeley` 5/2,033 · `johns-creek → GA Gwinnett` 2/964 ·
`canyon → ID Ada` 4/717 · `dekalb → GA Henry` 2/221 · `boone → OH Hamilton` 4/131 ·
`fairfax-recent → VA Prince William` 6/126 · `kent-de → MD Queen Anne's` 2/104.

#### The re-cache obligation attaches to a COVERAGE CHANGE, not to cache age — measured

The finding above could have been read as "the cache is generally under-lit and every stale dark page
is hiding records." It is not, and the difference matters because the wide reading implies a
1,762-page sweep that nobody needs to run.

Tested it as a stated hypothesis. **Sample: 200 dark pages in counties NEITHER pass touched**, all
with `refreshed_at` older than the pass-#1 deploy — i.e. stale in exactly the same way, but with
coverage that never changed. Re-fired all 200 through the live engine.

**Result: 193 of 200 were rewritten, and 0 lit up.**

Against the same method on counties whose coverage *did* change: **10 of 96** (pass #1) and **6 of 97**
(pass #2). Same query, same fire path, same collect — so the method demonstrably detects a newly-lit
page, and its silence here is a real negative rather than an instrument that did not run.

**Conclusion: general cache staleness hides nothing.** A dark page stays dark until the *config* that
governs it changes. So the standing answer is narrower and cheaper than it first appeared — re-cache
the target county after a coverage change, and leave the rest of the cache to the cron.

⚠️ **One process note from this measurement, because it nearly became a false clean.** The first
attempt filtered on `refreshed_at > '2026-08-02 01:50'` when the clock read **01:44** — a threshold in
the future. It returned `0 lit_up`, which is exactly the answer the hypothesis predicted, and it was an
artifact of a wrong filter rather than a result. It was caught only by pairing the zero with a control
(`max(refreshed_at)` and a row count in the same window) before believing it. **A zero that agrees with
your hypothesis is the most dangerous zero there is.**

(7 of the 200 were not rewritten — their responses did not land in the collect window. Not the transient
guard, which cannot apply to a page whose cached development count is 0. Reported as 193 measured
rather than 200, so the denominator is the one actually observed.)

## NATIVE-ZIP PASS (2026-08-02) — asking each layer which ZIPs it holds

A third seam, and a different method from the two envelope passes. Those only reach entries with
`spatial_zip_radius_mi`; **57 registry entries scope by native ZIP instead**, and for those the layer
itself can name the ZIPs it holds — no proximity heuristic. Queried `returnDistinctValues` on all 31
ArcGIS native-ZIP entries, mapped the returned ZIPs to modelled pages, kept those whose county the
entry does not declare, then measured each candidate.

### Wired — 6 pairs across 4 entries, **11 pages / 1,503 records** (measured after deploy + re-cache)

| entry | coverage added | pages | records |
|---|---|---|---|
| `columbus-building-permits` | OH Delaware | 4 | 1,095 |
| `nashville-building-permits-issued` | TN Williamson | 3 | 157 |
| `spokane-county-building-planning-permits` | WA Stevens | 1 | 141 |
| `nashville-building-permits-issued` | TN Wilson | 1 | 54 |
| `coconino-county-permits` | AZ Yavapai | 1 | 44 |
| `nashville-building-permits-issued` | TN Rutherford | 1 | 12 |

Each is real geography: Columbus city limits genuinely extend into Delaware County (Polaris 43240 =
491 records, Powell 43065, Lewis Center 43035); Brentwood 37027 and Nolensville 37135 straddle
Davidson/Williamson; 99026 is unincorporated Spokane County land lying in Stevens; Sedona 86336
straddles Coconino/Yavapai. Invariants across all 59,761 records these four entries place over 130
pages: **0 missing `record_url`, 0 point-scope without coordinates, 0 unclassified.**

### ⚠️ A distinct ZIP value is a LEAD, not coverage — the mailing-address class

The decisive rejections, and the reason this method needs a second gate:

| candidate | records in scope |
|---|---|
| `tempe-building-permits` → CA Contra Costa 94804 | **1** |
| `coconino-county-permits` → AZ Yuma 85364 | **1** |
| `coconino-county-permits` → AZ Mohave 86409 | **1** |
| `detroit-building-permits` → MI Oakland 48220 | **3** |
| `louisville-active-construction-permits` → KY Oldham (3 ZIPs) | **8** |
| `tacoma-accela-permits` → WA King 98034 | **9** |

An Arizona city's permit layer carrying a **California** ZIP is an owner mailing address or a typo,
not a building. Wiring these would place records on pages where nothing is being built — the
`las-vegas-building-permits` defect class. **The discriminator is record count in the connector's own
scope plus geographic plausibility, never the presence of the value.** A handful of rows in a distant
county is noise; hundreds in an adjacent one is a city that straddles a county line.

### ⚠️ THREE hypotheses, two falsified, and the answer was in this file the whole time

`coconino → AZ Yavapai` was predicted at **1,492 records over 2 pages** and delivered **44 over 1**.
Worth recording how that was chased, because two plausible explanations were wrong:

1. **"The page clips to `ZIP_RADIUS_MI` (3 mi)."** Falsified — 86336's stored records span up to
   **15.21 mi** from the ZIP centroid (mean 8.17). There is no radius clip on a native-ZIP entry.
2. **"My probe used `LIKE '86336%'`, the connector uses `=`."** Falsified — exact equality also
   returns **1,487**, and `86336` is the only variant of that value in the column.
3. **The actual cause: I probed OUTSIDE the connector's scope while claiming I was inside it.** The
   entry carries `recency_days: 365` **and** a substantial `extra_where` (department whitelist +
   PermitTypeCode exclusions). I noted "coconino: no recency in entry" — which was simply wrong — and
   omitted both. **In the entry's own scope 86336 holds 146 rows, not 1,487**, and 44 published after
   status bucketing.

**The 146 was already written in this entry's own `_receipts` field, by the previous pass, one day
earlier:** *"In the entry's OWN scope (department whitelist + recency_days 365) the ZIP histogram is
… 86336 146 …"*. It was re-derived wrongly instead of read. That is exactly the failure CLAUDE.md
describes — a receipt-carrying doc is *the first place to look and the last place to trust*, and
skipping the look is the same error as over-trusting it. **Read the entry's `_receipts` before
probing that entry.**

The wiring decision itself stands on the corrected number: 146 in-scope rows is real Coconino County
permit activity in a ZIP that genuinely straddles the county line, and the page went 0 → 44. Only the
predicted figure was wrong. 86337 was predicted as a second page and is correctly dark — it does not
appear in the in-scope histogram at all.

### Operational note — post-deploy cold starts

The first re-cache produced **6 × `503 BOOT_ERROR`** plus 1 timeout out of 72 fires, landing four
minutes after the `deploy-edge-functions` run. Those pages read as dark while being merely pending:
`last_refresh_attempt_at` had advanced but `refreshed_at` had not. Re-firing them recovered all four
(43035, 43065, 37064 lit; 86337 genuinely empty). **After a deploy, check the fire/collect result
counts before concluding a page is dark** — 65 of 72 succeeded, and the 7 failures were exactly the
pages that looked like misses.

### Native-ZIP pass, second half — the groupBy retry (3 more pairs, 5 pages / 1,796 records)

Ten ArcGIS native-ZIP entries could not answer `returnDistinctValues` — 8 rejected it outright, and 2
(**Bellevue**, **Baltimore County**) *ignored* it and returned a full page of raw rows, which is the
dangerous failure: it looks like an answer. Retried all ten with **groupBy statistics**, which both
works on those servers and returns counts directly. Eight answered; Bellevue ignored the aggregation
too and remains unresolved by this method.

| entry | coverage added | pages | records | max page |
|---|---|---|---|---|
| `little-rock-permits` | AR Saline | 2 | 1,782 | 0.78 MB |
| `baltimore-county-permits` | MD Harford | 1 | 8 | 0.01 MB |
| `baltimore-county-permits` | MD Howard | 2 | 6 | 0.01 MB |

All straddle the relevant county line (Alexander/Mabelvale across Pulaski/Saline; Whiteford,
Marriottsville and Woodstock bordering Baltimore County). 21043 Ellicott City had 16 in-window rows and
published none — its rows do not survive the entry's own type/status filters. Invariants across all
51,266 records these two entries place over 63 pages: **0 missing `record_url`, 0 point-scope without
coordinates, 0 unclassified.**

Rejected: `gilbert-energov-permits` → AZ Yavapai 85324, **2 rows**, ~80 miles from Gilbert — the
owner-mailing-address class.

#### ✅ A size oracle that works: calibrate against the source's OWN cached pages

`little-rock-permits` carries **no `recency_days`**, so 72002's 10,601 lifetime rows looked like the
~19 MB page that had to be reverted in pass #1. Rather than guess or wire-and-hope, the ratio was
measured on pages that source already serves: **72223 stores 6,033 of 45,585 in-window rows and weighs
5.13 MB** — 13% survive, 0.87 KB each, because `status_to_bucket` publishes only 2 of its statuses and
fail-closes the rest. That predicted **~1,730 records / ~1.1 MB**; the actual is **1,782 / 0.78 MB**.

**A raw row count is a terrible size oracle; an existing page of the same source is a good one.** Use
it before wiring any entry whose row counts look alarming — it costs one query and it is the
difference between shipping and reverting.

#### ⚠️ A wrong extraction manufactured a cross-country coverage claim

The first parse of these groupBy results reported **`little-rock-permits` → NY Westchester**. It was an
artifact, twice over: Baltimore County aliases the count column **`N`** and Little Rock **`n`**, so a
case-sensitive `key='n'` lookup found nothing; and the fallback — "take the first attribute that looks
like a 5-digit ZIP" — read Little Rock's **count of 10601** as a ZIP, which matched a real modelled
Westchester page.

Nothing in the output looked malformed. It was caught only because *Little Rock permits in Westchester,
New York* is absurd on its face. **Key the extraction on the groupBy column name, case-insensitively —
never on value shape.** A count and a ZIP are both five digits.

### Native-ZIP pass, Socrata half — 1 wire, and a modelling defect worth fixing separately

Ran the same "ask the layer which ZIPs it holds" method against the 15 Socrata native-ZIP entries
(SoQL `$group` on the ZIP column, each entry's own recency window). 14 answered.
`nyc-dob-permit-issuance` returned 0 groups against a **guessed** date column (`issuance_date`) — that
is an unverified probe, not a finding, and the entry stays unprobed rather than being recorded as empty.

**Wired: `nyc-dobnow-approved-permits` → NY Nassau — 2 pages, 130 in-scope records**
(11001 Floral Park = 93, 11040 New Hyde Park = 37, measured with the entry's own
`work_type` whitelist and 365-day window). Both ZIPs straddle the Queens/Nassau line, so these are NYC
properties inside a ZIP that contains NYC blocks — the same legitimacy as Columbus → Delaware and
Sedona → Yavapai.

#### ⚠️ DECLINED: `nyc-dobnow` → NY Westchester — because ZIP 10470 is modelled in the wrong county

10470 (Woodlawn) carries **79 in-scope NYC DOB permits** and is a **Bronx** ZIP. This repo already
knows that: the NYC borough expansion deliberately excluded it — *"10470 excluded — already live under
Westchester via the Census crosswalk"* — so its page is parented to **Westchester**.

The coverage gate is **county-granular**, so there is no way to license those 79 real Bronx records
onto 10470 without simultaneously licensing NYC DOB onto every Westchester page — including **10803
Pelham Manor (8 records)**, where NYC DOB has no jurisdiction at all and the rows are data-entry
artifacts. That would put records on a page where nothing is being built, which is the exact defect
class this pass has been rejecting.

**The right fix is to re-parent 10470 from Westchester to Bronx**, after which the existing borough
coverage lights it with no registry change at all. That is a `communities` change and it alters what
residents see, so it is **gated — recommended, not done.** Recorded here so the next session finds the
diagnosis rather than re-deriving it, and so nobody "fixes" it by widening the coverage gate.

#### Declined: `marin-county-building-permits` → CA Sonoma

94952 (Petaluma) returns **8** records in the entry's own scope, against a control of 19 on 94901, a
real Marin ZIP. Petaluma is Sonoma's, Marin County has no permit jurisdiction there, and 8 rows is the
mailing-address noise class.

## 🔴 DEFECT: `nyc-dob-permit-issuance` HAS NEVER PLACED A RECORD — its recency clause cannot match

Found while probing the Socrata native-ZIP entries. **This entry is wired across all five NYC boroughs,
is documented as a live New York source, and places 0 records cache-wide.**

The cause is a type mismatch that fails silently. `sources/socrata.ts::buildWhere` emits
`${dateCol} > '${cutoff}T00:00:00'` from `recency_days`, but this dataset's `issuance_date` is **text in
MM/DD/YYYY**, so the comparison is lexicographic and every value begins with `0` or `1` — always less
than `'2025-…'`. Nothing can ever match. Live proof, three counts on ZIP 11214:

| query | rows |
|---|---|
| `upper(zip_code)='11214'` (control) | **23,761** |
| `… AND issuance_date > '2025-08-02T00:00:00'` (the connector's exact clause) | **0** |
| `… AND issuance_date > '08/02/2025'` (string compare in the column's own format) | 9,893 |

and the cache agrees: `nyc-dobnow-approved-permits` holds 62,388 records over 213 pages while
`nyc-dob-permit-issuance` holds **none**.

**Consequence for a recorded coverage claim.** The NEW YORK WIRE PASS credits both entries with
"210 of 764 ZIPs dev-backed (27%), 66,006 dev records", and describes this dataset as *"still updates
daily for pre-DOB-NOW jobs"*. In fact **every one of those records comes from DOB NOW**, and the entire
BIS-legacy corpus — the pre-2021 jobs DOB NOW does not carry — has never reached a page.

**Audited for blast radius: it is ONE entry, not a class.** All 19 Socrata entries carrying
`recency_days` were sampled for their `file_date` value format. 18 return ISO
(`2025-01-30T00:00:00.000`); only `nyc-dob-permit-issuance` returns `06/17/2020`. Three first-row nulls
(`nyc-dobnow`, both Seattle entries) were **re-probed with `IS NOT NULL` rather than assumed**, and all
three place records in production (62,388 / 5,843 / 331), so their columns work.

**FIXED 2026-08-02 (founder-authorised).** Each candidate repair was measured, not assumed:

| option | verdict |
|---|---|
| (a) use a genuine timestamp column — `dobrundate` is the dataset's only `calendar_date` | **REJECTED.** It is a DOB re-export stamp, not a permit date: **23,212 of 23,761** rows for ZIP 11214 pass `dobrundate > cutoff`. It does not discriminate by permit age at all. |
| (b) freeze the window into `extra_where` as a literal | **REJECTED.** SoQL `substring` + `||` do work (proven below), but an `extra_where` literal is fixed at author time and **silently ages** — a one-year window becomes a six-year window with nothing failing. That is the same class of defect as the one being repaired. |
| (c) drop `recency_days` | **REJECTED.** 11214 alone holds 23,761 lifetime rows. |
| **(d) `recency_expr` — a verbatim predicate whose cutoff is substituted at REQUEST time** | **ADOPTED.** |

The fix is one additive optional field on the socrata connector, `recency_expr`, plus one line in the
registry entry. Entries that do not set it are byte-identical to before. The entry now carries:

```
(substring(issuance_date,7,4)||substring(issuance_date,1,2)||substring(issuance_date,4,2)) >= '{cutoff_compact}'
```

`{cutoff_compact}` is computed from `recency_days` on every request, so **the window keeps rolling** —
that is the whole reason it lives here and not in `extra_where`. Live receipts for ZIP 11214: the
expression returns **391** rows at `>= '20250802'` (vs 437 for the coarser year-only form, correctly
fewer), and **113** in the entry's full scope with its `permit_type` whitelist. Citywide in full scope:
**17,977** records across ~213 pages ≈ 85/page — for comparison `nyc-dobnow` carries 293/page, so this
is well inside the size envelope.

Pinned by `test/socrata-text-date-recency.test.ts`, which **demonstrates the defect first** (the default
path still emits the unmatchable ISO literal) and then proves the fix, that the broken comparison is
gone rather than merely accompanied, that non-opted-in entries are unchanged, and that a blank
`recency_expr` falls back to the default clause rather than silently dropping the window.

### Wired: `philadelphia-li-permits` → PA Montgomery + PA Delaware

The Philadelphia twin of the 10470 problem — and unlike 10470, this one is **safe to wire**, which is
why the two are recorded together. ZIPs **19118** (Chestnut Hill), **19128** (Roxborough) and **19153**
(Eastwick) are physically Philadelphia but modelled under Montgomery/Delaware by the Census crosswalk;
this repo already records that (*"19118/19128 stay Montgomery, 19153 Delaware — Census crosswalk,
most-specific wins"*).

The difference from the NYC case is measured, not assumed: **of every ZIP in Montgomery, Delaware, Bucks
and Chester counties, exactly three appear in Philadelphia's L&I dataset — and all three are those
Philadelphia neighbourhoods.** There is no Pelham-Manor-equivalent, so licensing those two counties
licenses the three real ZIPs and nothing else.

In the entry's own scope (`permittype`/`typeofwork` whitelists + 365 days): **19128 = 198, 19118 = 120,
19153 = 79**, with already-lit Philadelphia ZIPs as magnitude controls in the same query (19119 = 204,
19116 = 100, 19154 = 82).

### Unresolved by this method

- **`bellevue-permits`** — its server ignores `returnDistinctValues` *and* `groupByFieldsForStatistics`
  (returns a full 2,000-row page in both cases, HTTP 200). No aggregation path; the ZIP inventory cannot
  be obtained this way. Low risk regardless — a single city inside its declared county.
- **Boston / Pittsburgh (CKAN) and Shelby (ODS)** answered, and produced **no** out-of-county ZIP on a
  modelled dark page.

---

## ⚠️ A TABLE'S MEANING DRIFTED WHEN A SECOND WRITER STARTED USING IT — 5,734 PAGES OVERSTATED (2026-08-02)

**The most valuable finding of the 2026-08-02 session, and it was on no list.** It was found by chasing
the last failing assertion in `verify-coverage-state` rather than by looking for it.

### What broke

`app_coverage_states` classifies every ZIP page's coverage. Its `populated` branch reads
`dev_markers > 0 OR app_changes > 0`, and at the Phase-2 rollout that definition was verified **byte-for-byte
identical** to the legacy gate `app_community_meta.data_quality` — `legacy1 = legacy2 = 0` over the full
population (`docs/coverage-state-model.sql`).

It could be identical because `app_changes` then held **only civic rows**: `'Government & civic'` and
`'Planning & zoning'` — exactly the set `app_refresh_zip` counts into `_nc` when it stamps `data_quality`.

Then **Local News began materializing into the same table** — 79,424 rows across 9,796 ZIPs. The view
counted that table with **no category filter**. Nothing was edited; nothing failed; the *meaning of the
table changed underneath a reader that was never told.*

### Measured cost (full population, 12,722)

| class | ZIPs | reported | actual |
|---|---|---|---|
| EPA facility floor + news, no development, no civic notices | **5,072** | `populated` | `facilities_only` |
| news and nothing else — zero markers of any kind | **662** | `populated` | `honestly_empty` |

**5,734 pages carried an overstated coverage state.** The resident-visible half is the worse half:
`facilities_only` is the state that renders *"Local government meeting and permit feeds for this area are
still being wired — the EPA-registered facility records below are live public data."* **5,072 residents
were denied that banner** — the one piece of copy that tells them their page is the national EPA floor
rather than real local coverage. The 662 are the ones that made CI red daily, which is the only reason
any of it was found.

**The materializer never drifted.** It counts `_nc` *before* the Local News insert, so `data_quality` has
always been civic-only **by construction**. That asymmetry is why exactly one assertion failed — and why
the instinct to "fix the failing assertion" would have been exactly backwards.

### The fix

`changes` counts civic rows only; `news_items` is reported **additively**, so the news is visible in the
instrument rather than hidden behind the narrower count. Migration
`app_coverage_state_view_civic_changes`. Verified live: all eight invariants 0, including
`legacy1 = legacy2 = 0`. Distribution `populated 5,020 · facilities_only 6,769 · honestly_empty 924`
(was `10,754 / 1,697 / 262`). Pinned by `test/coverage-state-news-not-coverage.test.mjs` — 14 assertions
including a self-test that feeds the classifier the pre-fix unfiltered count and requires the **wrong**
verdict, so a green run proves the narrowing does something.

### 🔴 THE GENERAL RULE — A SHARED TABLE IS AN INTERFACE, AND A NEW WRITER CHANGES IT

> **When a second writer starts putting a new kind of row into an existing table, every reader of that
> table has silently had its question changed. Find them and update them in the same change.**

This class is dangerous precisely because **nothing breaks**: no error, no failed migration, no red
build. Both writers are correct in isolation, and the reader's code is unchanged and still runs. What
changed is what the rows *mean*. The defect surfaces only as numbers that are quietly wrong, and it can
survive indefinitely because a wrong-but-plausible count reads exactly like a right one.

**Operationally, before adding a new row-kind to a shared table:**
1. **Enumerate the readers** — `grep` the table name across views, RPCs, materializers, verifiers and
   front-end queries. A view that aggregates it with no category filter is the signature.
2. **Ask each one whether its question still means the same thing.** "Does this reader want the new rows
   counted?" — a reader that wants them is fine; a reader that is merely *silent* about them is the bug.
3. **Prefer a narrowing filter over a widening one**, and report the excluded set additively (here,
   `news_items`) so the new rows stay visible rather than disappearing behind the fix.
4. **Re-run the equivalence that was true at rollout.** Every cross-definition invariant that once
   measured 0 — here `legacy1`/`legacy2` — is a tripwire for exactly this class. If a doc records "these
   two definitions were verified identical", that is a check to re-run, not a fact to trust.

*Two writers, one table, one reader nobody updated — and 5,072 residents told they had coverage they did
not have.*

---

## ⛔ VENDOR-PATTERN PROBING IS A CLOSED QUESTION — DO NOT RE-RUN IT (2026-08-02)

**Result: 56 Pattern-A roots probed, 4 resolved (7.1 %), 0 wireable (0 %). Zero pages gained.**
Run against the four biggest dark counties — NY Suffolk (all ten Long Island towns), CA Orange,
IL Cook, PA Allegheny. Recorded here so no future session pays for it again.

**The patterns, from all 12 working permit entries:** 7 are jurisdiction-hosted ArcGIS on the
jurisdiction's own domain (`{maps|mapdata|gis}.<domain>/{arcgis|gis|server|pub}/rest/services`) — the
only probe-able shape; 4 are ArcGIS Online orgs behind a **22-char opaque orgId**; 1 is an EnerGov
proxy behind a **32-hex id**. The last two cannot be derived from a jurisdiction name, so they are
reachable only by discovery.

⚠️ **"Accela" and "EnerGov" are NOT URL patterns, and there is no per-vendor hit rate.** They are the
upstream permitting SYSTEMS. What this registry reads is each jurisdiction's own ArcGIS
**republication** of them, and those service names share nothing: `accela_permit_data`,
`Building_Permits`, `PermitsCode`, `Growth_Development_Tables_1`, `External_Planning_and_Zoning`,
`Planning_Permit`, `ConstructionActivity_Public`, `OpenData_Tabular`, `ActiveDevelopment`.

### 🔴 THE FINDING THAT MATTERS: publishes-NOTHING and publishes-PRIVATELY are different frontiers

**Do not read "the pattern failed" as "the data is not there."** Two of the four live roots had the
data sitting exactly where the pattern predicted, and would not serve it:

| root | what the pattern found | verdict |
|---|---|---|
| `gis.cityoffullerton.com` (CA Orange) | an **`EnerGov` folder** | **access-denied** — HTTP 499 `Token Required` |
| `gis.schaumburg.com` (IL Cook) | a **`CommunityDevelopment` folder** (22 folders listed publicly) | **access-denied** — 499 |
| `gis.huntingtonbeachca.gov` (CA Orange) | `Planning` + `Property` enumerated completely | **enumerated** — no permit layer exists |
| `gis.ehamptonny.gov` (NY Suffolk) | `Hosted` holds one service, `BasicTownPolygon` | **enumerated** — nothing public |

Suffolk County's own `Applications` folder fails the same way (499). **Pattern probing cannot reach
the access-denied class at all** — the URL is right, the folder is right, and the server simply
refuses anonymously. A future session that sees this 0 % and concludes "these cities publish nothing"
would be drawing the wrong lesson from the right number. The unlock for that class is a credential or
an open-data request, not a better URL.

### ⚠️ EVERY REJECTION MUST STATE ITS BASIS — enumeration, access-denied, or unreachable

Three distinct verdicts, and only the first two are conclusive:

- **enumerated** — the folder/dataset list was READ and the layer is absent. Conclusive.
- **access-denied** — it exists and is token-gated (HTTP 499 / 403). Conclusive *for anonymous
  access*, and a live lead for any other route.
- **unreachable** — DNS failure, timeout, or a guessed hostname 404. **Provisional, not a verdict.**

"Not found" without one of those three is **not a rejection; it is an un-run probe.** This rule has
now caught **three** false rejections in two sessions:
1. **Suffolk County NY** — filed "no portals found"; its server is live at ArcGIS 11.4 and simply
   carries no permit layer (now *enumerated*).
2. **OCPW / CA Orange** — filed as a timeout; it returns **933 datasets** when probed at 25 s.
3. **Frisco TX** — the "dead host" was a search-result host failing DNS while the real server was
   reachable through the city's own web map.
…and the author of the rule broke it **one message after writing it**, guessing three dataset ids on
the first reprobe pass instead of reading them out of this document. Read the recorded identifier.

> **Standing answer: pg_net's 5 s default timeout is short enough to make a live host look dead.**
> Hub/DCAT feeds are large documents — probe them at **≥20 s** before recording any verdict. Note the
> corollary: an ArcGIS hub **404 `Domain record(s) not found`** is NOT a timeout and a longer timeout
> cannot change it — that hostname is genuinely unregistered, so the retry belongs against the
> jurisdiction's real GIS host, not the same guessed hub subdomain.

---

## 🔑 DEPTH IS NOT COVERAGE — how to value a reprobe hit before you spend on one

**The single most useful thing learned in the 2026-08-02/03 pass, and it changes how the whole reprobe
seam should be valued.**

> **A revival DEEPENS pages that a statewide source has already lit. It only LIFTS pages that nothing
> reaches. Those are different outcomes and they must be estimated separately.**

**The case.** `worcester-building-permits` came back from the reprobe list and was wired — a real hit,
7,191 records across 9 city ZIPs, all invariants clean. **It lifted zero pages.** All 99 Worcester
County pages were **already** dev-backed before the wire, every one carrying 270–404 records from
`massdot-highway-projects`, the STATEWIDE MassDOT layer. What changed is *what those pages show*:
01604 went from 375 highway-project records to 1,936, of which 1,561 are actual city building permits.
A resident of 01604 previously saw state road works and now sees construction on their street. That is
a large quality gain and a **zero** coverage-percentage gain.

**Why this is easy to get wrong.** The recon note said *"Lift: 15 modeled Worcester ZIPs if usable"*,
which reads as a page lift. It was written before a statewide source existed for MA. Only the
**pre-mutation baseline** exposed it — measuring after the re-cache would have shown 9 newly-rich pages
and invited the claim that 9 pages were lifted.

**The valuation rule, for estimating any future reprobe or wire:**

1. **First ask whether a STATEWIDE source already covers the target.** MA has MassDOT; UT has UDOT; TX
   has TxDOT; NV has NDOT. If one does, the candidate buys **depth only** — count it as quality, not
   coverage, and do not put it in a page-lift forecast.
2. **A page-lift forecast is only valid where the target pages are genuinely dark** — i.e. `0` rows in
   `app_projects` with a `source_ref`, not merely "no city source wired".
3. **Both are worth doing.** Depth is not a lesser outcome — highway projects are not what a resident
   asking "what is being built near me" wants. But it must be *named* correctly, or the seam's value
   gets measured against the wrong denominator.

**Applied to the seam itself:** the reprobe list was **1 hit in 3** on its first run (Worcester
revived; St. Paul still stalled at 2025-06-30, Syracuse at 2025-08-16, KCMO at `applieddate`
2025-05-09). That one hit bought **quality on 9 pages and coverage on 0**. Any estimate of what the
remaining reprobe candidates are worth should carry that caveat attached — the seam is cheap and it
works, but on current evidence it mostly deepens rather than lifts.

---

## ✅ DELAWARE COUNTY PA — GO-LIVE MEASURED: 29 dark pages → 0. A real page lift, not depth (2026-08-03)

The first candidate valued under the DEPTH-IS-NOT-COVERAGE rule above, and the first to pass it: PA has
**no statewide DOT-style source** in the registry, so the baseline was taken BEFORE the re-cache and the
29 dark pages were confirmed genuinely dark (`0` rows in `app_projects` carrying any `source_ref`).

**Baseline → after** (`app_projects`, materialized, keyed on the exact `source_ref`
`https://www.delcopa.gov/planning/` — never a name or domain pattern):

| | before | after |
|---|---|---|
| Delaware County PA ZIP pages | 40 | 40 |
| dev-backed | **11** | **40** |
| dark | **29** | **0** |
| pages carrying the county source | 0 | **40** |
| rows from the county source | 0 | **5,180** (39–197 per page) |

**Anti-fabrication + map-render invariants across all its cached records: 0 missing `record_url`,
0 missing coordinates, 0 non-`point` scope, 0 without a `use_type`.** The polygon `featurePoint()`
shoelace-centroid path carried it — `column_map.lat/lng → __lat/__lng` is what makes that true, and its
absence is the `sussex-county-de-conditional-use` defect (records silently land on the ZIP centroid at
scope `area`). **Bidirectional gate proof:** the entry rides **1 county, 0 pages outside PA/Delaware.**

### Two corrections found while measuring, both worth keeping

1. **THE ENTRY EMITTED ZERO ON ITS FIRST WIRE, AND THE SOURCE WAS NEVER THE PROBLEM.** `status_const` in
   `sources/arcgis.ts` is the **RAW** status value, resolved through `status_to_bucket`
   (`arcgis.ts:300-304`); in `sources/socrata.ts` it **IS** the bucket. The socrata idiom (an all-empty
   map) applied to an arcgis entry leaves the constant unmapped, so every row is excluded — silently.
   Full record under the status_const guard; pinned by `test/status-const-must-be-mapped.test.mjs`.

2. **A RETRY SELECTOR MUST ASK "WHAT DID NOT REFRESH", NOT "WHAT IS STILL DARK".** 3 of 40 fires
   returned 503 (normal cold-start). The retry selected pages with **no sourced sites** — which silently
   skipped **19015**, because border-spill rows from `new-castle-county-permits` made it look non-dark
   while its `refreshed_at` was still four hours stale. A page can be non-dark *and* unrefreshed; those
   are different questions and only `refreshed_at` answers the second. Re-fired on `refreshed_at`,
   19015 returned **186** county records — so the apparent "one page the source genuinely doesn't
   reach" was an artifact of my own selector, and the final state is **40 of 40 pages covered**. The
   wrong selector produced a plausible, almost-right number; only checking `refreshed_at` exposed it.

### `new-castle-county-permits` on PA pages is DECLARED, not a gate leak — do not "fix" it

Its coverage is `[{DE,New Castle},{PA,Delaware},{PA,Chester}]` with `spatial_zip_radius_mi: 5`, so real
New Castle County DE permits within 5 miles of a border ZIP centroid legitimately appear on 10 PA
Delaware and 5 PA Chester pages. **The consequence for planning: Chester County's 5 "dev-backed" pages
are EXACTLY those 5 border-spill ZIPs**, so its other 34 pages have nothing of their own — Chester is a
34-page lift candidate, not a 34-page one with partial cover.

---

## 🎯 CHESTER COUNTY PA — SOURCE FOUND AND ENUMERATED, NOT YET WIRED (2026-08-03)

**34 dark pages of 39** (the other 5 are New Castle border spill, above). Same shape as Delaware — the
county's Act 247 plan-review docket — and found the same way: **the recorded "six county-hub URL guesses
404'd" was an UNREACHABLE-BY-GUESS non-verdict, not an enumerated rejection.** Nine further hostname
guesses (`gis.chesco.org`, `arcgis.chesco.org`, `maps.chesco.org`, `gis.co.lancaster.pa.us`,
`gis.lancastercountypa.gov`, `maps.lancastercountypa.gov`, `gis.centrecountypa.gov` ×2,
`maps.centrecountypa.gov`) **all failed DNS — recorded as guesses, and NOT as rejections.** The real host
came from the county's own published GIS hub instead.

**Host:** `gisprodops.chesco.org` (ArcGIS 11.3) · **service:**
`/server/rest/services/Planning_Services/Plan_Act247_AGOL_D/MapServer` · copyright
`Chester County Planning Commission`.

**⚠️ THE MERGED-LAYER TRAP, CLOSED BY ARITHMETIC — WIRE LAYER 5 ONLY.** The service exposes the parts and
their union, and wiring both would double-emit (the `houston-plat-applications` class, uncatchable by
exact-identity dedup across two `source_registry_id`s):

| layer | name | count |
|---|---|---|
| 2 | `PROPOSED_LAND_DEVELOPMENTS` | 1,563 |
| 3 | `PROPOSED_SUBDIVISIONS` | 2,105 |
| 4 | `PROPOSED_CONDITIONAL_USE` | 58 |
| **5** | **`PROPOSED_PLANS_MERGED`** | **3,726** |
| 10 | `Act247_1999_2009` (archive) | 5,471 |

**1,563 + 2,105 + 58 = 3,726 exactly** — layer 5 *is* the union, and the three parts are disjoint and
exhaust it. Positive control closed.

**Liveness, all three parts:** name clean; **entity correct** (the Planning Commission's own Act 247
docket, on the county's own server); **dates fresh** — newest `SUBMIT_DATE` **2026-07-30**
(then 07-28, 07-23).

**Field choices from live non-null counts, not from the schema** (a merged layer populates fields per
subset — the UDOT lesson): `SUBMIT_DATE` **3,726/3,726 (100%)** · `PLAN_TITLE` 3,725 · `PRIMARY_USE`
3,722 · `REVIEW_DATE` 3,708 · `PROJECT_NAME` 3,701. **`SUBMIT_DATE` is a real `esriFieldTypeDate`**, so
unlike Delaware's integer `Year` this carries day precision and `recency_days` applies directly.
Window sizing, measured: **627 rows in 3y · 1,095 in 5y · 2,253 in 10y** of 3,726.

**`PRIMARY_USE` is a closed vocabulary** summing exactly to the layer count: Residential 1,888 ·
Commercial 864 · Institutional 470 · Industrial 280 · Agricultural 220 · null 4 = **3,726**.
Mapping into the CLOSED `use_type` set (`lib/map.js::TYPE_EXACT`): Residential→Residential ·
Commercial→Commercial · Institutional→`Civic/Public` · Industrial→Industrial · **Agricultural→
`Development`** (there is no agricultural member; `Development` is the generic that renders the "Other
project" circle — the Phoenix precedent — rather than forcing it into Industrial) · the 4 nulls carry
**no type at all**, never a guessed one.

**Still to settle before wiring:** no status column → `status_const` (and it MUST be a key in
`status_to_bucket` — see the Delaware defect); polygon geometry → `__lat/__lng`; no ZIP and no address
column → `spatial_zip_radius_mi`; `record_url_precision: "dataset"` — there is no per-plan lookup URL,
and the hub's catalogue separately lists only layer 2, so the honest link for a merged-layer record
needs deciding rather than templating.

**New standing answer: DCAT `modified` is metadata staleness, not data staleness.** Chester's catalogue
entry reads `modified: 2021-08-31` while the layer's newest record is **2026-07-30**. Rejecting on the
catalogue timestamp would have been a false negative on a live, fresh source.

---

## 🎯 YORK COUNTY PA — SOURCE FOUND, LIVE AND FRESH, NOT YET WIRED (2026-08-03)

**47 dark pages of 47** — the largest single-county lift available in PA after Delaware.

**The earlier "York is a real host that does not answer" was the WRONG HOST.** York County has two
GIS estates and only one of them serves planning: `yorkcountypa.gov` (the county portal, which is what
was probed) versus **`arcweb1.ycpc.org` — the York County *Planning Commission*.** The second answers
immediately at a 45 s timeout. Recording the distinction because "the county's host does not answer" is
not the same claim as "the county publishes nothing", and only the second is a rejection.

**Host:** `arcweb1.ycpc.org` (ArcGIS **11.5**) · **layer:**
`/server/rest/services/OPEN_DATA/PLANNING_Subdivisions/FeatureServer/0` ("Subdivisions") ·
**26,879 rows** · **`esriGeometryPoint`** — no centroid derivation needed, unlike Delaware and Chester.

**⚠️ The layer DESCRIPTION is misleading and would have justified a wrong rejection.** It opens *"The
Subdivision GIS Layer represents the geographic boundaries…"*, which reads as a static cadastral layer.
The FIELDS say otherwise — it is a plan-review docket: `DATE_RCVD` (`esriFieldTypeDate`), `PLAN_TITLE`,
plan-type flags `PT_PRELIM` / `PT_FINAL` / `PT_LAND_DEV` / `PT_SUBDIV` / `PT_BLDG_ADD`, use flags
`SF_USE` / `COM_USE` / `IND_USE` / `MF_USE` / `MHP_USE` / `SR_USE` / `AG_USE` / `OTHER_USE`, and
proposal magnitudes `PROP_LOTS` / `PROP_DU` / `PROP_NEW_BLDG_SQFT` / `TOTAL_ACRES`, plus `MCD`
(municipality), `ENGINEER`, `NOTES`, `CONSISTENT`. **Read the schema, not the blurb.**

**Liveness, all three parts:** newest `DATE_RCVD` **2026-07-27** (then 07-20); entity correct (the
Planning Commission's own docket); names are real and specific — *Walmart – Hanover*, *Fairview South
WWTP Expansion*, *Ballpark Commons*, *Glick & Esh*. Window sizing, measured: **727 rows in 3y,
1,267 in 5y** of 26,879 (the bulk is decades of history).

**The wire-design question to settle first — the type is a SET OF FLAGS, not a column.** Use is encoded
as eight independent `YES`/`NO` fields, so `type_map` (which maps one source value) does not apply as-is
and a precedence rule would have to be chosen — e.g. `IND_USE` → Industrial before `COM_USE` →
Commercial before `SF_USE`/`MF_USE` → Residential. That is a real decision with a resident-visible
consequence (`use_type` drives the pin SHAPE), so it is recorded here rather than guessed. Same for
status: there is no status column, so `status_const` applies — and per the Delaware defect it MUST be a
key in `status_to_bucket`. `PT_FINAL` YES/NO is the closest thing to a lifecycle signal and is worth
enumerating before choosing.

### PA county-by-county standing after Delaware (measured from `app_projects`, 2026-08-03)

| county | pages | dev-backed | dark | note |
|---|---|---|---|---|
| Delaware | 40 | **40** | **0** | wired this session |
| Philadelphia | 46 | 45 | 1 | Carto L&I |
| Allegheny | 119 | 27 | 92 | Pittsburgh CKAN; largest remaining |
| Montgomery | 64 | 2 | 62 | |
| Lancaster | 56 | 0 | 56 | host guesses failed DNS — NOT probed |
| Bucks | 50 | 0 | 50 | |
| **York** | **47** | **0** | **47** | **source found, above** |
| Centre | 35 | 0 | 35 | host guesses failed DNS — NOT probed |
| **Chester** | **39** | **5** | **34** | **source found; the 5 are border spill** |
| Dauphin | 30 | 0 | 30 | |
| Lehigh | 34 | 5 | 29 | |

**Lancaster and Centre remain UNPROBED, not rejected** — every hostname tried for them failed DNS, which
is a non-verdict. The Chester and York finds both came from the county's own published hub/planning
host, so that is the route for those two as well.

---

## ⚠️ `san-antonio-prelim-plan-review` — THE status_const FIX WAS REAL BUT IS NOT SUFFICIENT (2026-08-03)

**Do not record this entry as "fixed."** It had TWO independent reasons for emitting nothing, and only
the first is repaired. Correcting my own PR #571 note, which fixed the defect and implied that was all.

1. ✅ **FIXED — the silent-nothing `status_const` defect.** It set `status_const: "proposed"` with an
   all-empty `status_to_bucket` (the socrata idiom in an arcgis entry), so the constant was unmapped and
   every row was excluded. Now `"Scheduled for preliminary plan review"`, present in its own map.

2. 🔴 **STILL ZERO — the source has no rows in either modeled page, and that is an HONEST zero.**
   Re-cached through the deployed fix at **14:07:13Z**, both Bexar pages still return **0** from this
   entry while the same-service control `san-antonio-permits-issued` returns **167** on 78260 — so the
   deploy, the gate and the pages are all fine. The entry scopes on a native `Zip_Code` column, and the
   layer's own `returnDistinctValues` over all 50 rows holds **29 ZIPs: 78023, 78201, 78203, 78204,
   78207, 78209, 78212–78219, 78222, 78224, 78227–78229, 78237, 78242, 78248–78254, 78258, 78259.**
   **78260 and 78261 are not among them** — and those two are the ONLY Bexar ZIP pages we model.

**So this is the `houston-plat-applications` / `harris-county-plats` class: correctly wired, zero
surface.** The unlock is a **Bexar County ZIP expansion** (the NYC-borough / Boston-Suffolk /
Philadelphia-County precedent), not another registry edit. Both modeled Bexar pages sit in far-north
San Antonio while the layer's activity is inner-city and west-side.

**The lesson worth keeping: a fix that removes a KNOWN cause does not prove the symptom is gone.**
Re-measure after the deploy, against a control, before calling it fixed. Had the re-cache not been run,
"defect found and fixed" would have gone into the record while the entry still emitted nothing.

---

## PA REPROBE PASS 3, COMPLETED — Bucks / Lancaster / Centre resolved on ENUMERATION (2026-08-03)

The six PA counties recorded as "county-hub URL guesses 404'd" are now all resolved. **Nine more
hostname guesses failed DNS first** (`gis.chesco.org`, `arcgis.chesco.org`, `maps.chesco.org`,
`gis.co.lancaster.pa.us`, `gis.lancastercountypa.gov`, `maps.lancastercountypa.gov`,
`gis.centrecountypa.gov` ×2, `maps.centrecountypa.gov`) — **the pattern-guessing route is exhausted and
should not be retried.** Every real host below came from the county's own published hub, its planning
commission, or **PASDA** (`mapservices.pasda.psu.edu`, the state's open geospatial portal, which hosts a
per-county MapServer for most PA counties and is a standing route worth trying first).

| county | dark | real host | basis | verdict |
|---|---|---|---|---|
| Delaware | 29 | `gis.delcopa.gov` | enumerated | ✅ **WIRED + MEASURED → 0 dark** |
| **Centre** | 35 | `gissites4.centrecountypa.gov` | enumerated | ✅ **SOURCE FOUND, FRESH** |
| Chester | 34 | `gisprodops.chesco.org` | enumerated | ✅ source found, fully enumerated |
| York | 47 | `arcweb1.ycpc.org` | enumerated | ✅ source found, fresh |
| **Bucks** | 50 | PASDA `BucksCounty` | enumerated | ❌ **REJECTED — STALLED 2023-10-26** |
| **Lancaster** | 56 | `arcgis.lancastercountypa.gov` | enumerated | ❌ **REJECTED — no activity layer exists** |

### ✅ CENTRE COUNTY — `Building_Permits/MapServer/2`, 60,098 rows, FRESH

`https://gissites4.centrecountypa.gov/arcgis/rest/services/Building_Permits/MapServer/2` · polygon ·
**60,098 rows** · freshness by the Worcester string-date technique, with the layer total as a positive
control: **`Issue_Date LIKE '%/2026'` → 669 · `'%/2025'` → 1,745 · `'%/2024'` → 1,833 · `1=1` → 60,098.**

**⚠️ THE HUB DID NOT LIST IT.** Centre's ArcGIS hub (`gisdata-centrecountygov.opendata.arcgis.com`)
publishes **100 datasets and NONE of them is this layer** — its only keyword hit, "Planning & Economical
Development", is a **page** whose description is the unrendered template literal `{{description}}` and
which carries no service URL at all. The permit service appears only in the SERVER's own root listing
(85 services, incl. `Building_Permits` and `CloudPermit_pvcode`). **New standing answer: a hub catalogue
is a PUBLISHING CHOICE, not an inventory — enumerate `/arcgis/rest/services` itself before rejecting.**
Had this stopped at the hub, Centre would have been recorded as another firm rejection.

**Wire notes for whoever writes it:** rich schema (`Permit_Type`, `Type_Description`,
`Construction_Description`, `Estimated_Cost`, `Permit_Number`, `Home_Address`, `Property_Type_Group`,
`Open_Y_N`, `Percent_Complete`) on the assessor's CAMA-linked file (`TAXIDNUM`, `Net_Change_AV`,
`Appraiser_ID`) — still real permits. **EVERY date is an `esriFieldTypeString` in `M/D/YYYY`**, so
`recency_days` (which emits a `DATE` literal) CANNOT apply — this is the `frisco` / `worcester` class,
and `isoDay()` already parses `M/D/YYYY`. **`OBJECTID DESC` is NOT date order here** (sampled: 2022,
2020, 2007, 2013, 2024, 2002), so never read freshness from it on this layer. `Open_Y_N` and
`Permit_Type` both need enumerating before wiring; `FeatureServer` is not enabled (500 "Server object
extension 'featureserver' not found") — use the MapServer.

### ❌ BUCKS — the layer exists and is a real docket, but it STALLED at 2023-10-26

PASDA `pasda/BucksCounty/MapServer/6` "Bucks County - Proposed Developments 202312" — 1,343 polygons,
copyright "Bucks County, Pennsylvania", and genuinely the right shape: `BCPCNumber` (Bucks County
Planning Commission), `Proposal`, `MunicName`, `Applicant`, `ReviewLett`, `GeneralLU`, and a **real
`DateReceiv` `esriFieldTypeDate`**. **But the newest record is 2023-10-26 and only 46 rows fall in the
last three years** — the `202312` in the layer name is an accurate vintage, not a label. Same class as
Fort Lauderdale (2021-01-05) and Denton (2023-06-09). **Reject on staleness → nightly reprobe list.**
Note this was reached on a DIFFERENT SURFACE from the county's own still-unresponsive host, so "Bucks
does not answer" and "Bucks publishes nothing current" are now separately established.

### ❌ LANCASTER — enumerated across THREE surfaces, no development-activity layer exists

- PASDA `pasda/LancasterCounty/MapServer` — **22 layers, 0** (monuments, hydro, road centrelines).
- Its own server `arcgis.lancastercountypa.gov` (live, ArcGIS **11.5**) — **92 root + 37 `Hosted` = 129
  services, 0 activity layers.** The only near-matches are regulatory boundaries: `Zoning`, `PA_Zoning`,
  `Planning_Areas`, `Agricultural_Zoning`.
- Its hub `gis-lancastercountypa.hub.arcgis.com` — **4 datasets, all administrative**: "Paid Data",
  "Past GIS Presentations", "GIS Presentations", "Feedback".

My earlier guess `gis.lancastercountypa.gov` was simply the wrong NAME (the real one is `arcgis.`), which
is why the first pass returned a DNS non-verdict. **This is now a real rejection on enumeration** — and
note Lancaster sells premium layers ("Paid Data"), so this may be publishes-privately rather than
publishes-nothing, which is a different frontier and not reachable by probing.

---

## ✅ CHESTER COUNTY PA — GO-LIVE MEASURED: 34 dark pages → 0 (2026-08-03)

Second PA county wired the same day, and the second to pass the depth-is-not-coverage test (PA has no
statewide DOT-style source, so the dark pages were genuinely dark). Baseline captured BEFORE the
re-cache; measured from `app_projects` on the exact `source_ref`, never a name or domain pattern.

| | before | after |
|---|---|---|
| Chester ZIP pages | 39 | 39 |
| dev-backed | **5** | **39** |
| dark | **34** | **0** |
| pages carrying the county source | 0 | **39** |
| rows | 0 | **2,475** (3–130 per page) |

⚠️ **The "5 dev-backed before" were NOT partial coverage** — they are exactly the 5 ZIPs where
`new-castle-county-permits` spills across the DE border at its declared 5-mile radius. So the lift is
the full 34, and the county had nothing of its own on any page.

**Invariants across all 2,475 cached records: 0 missing `record_url`, 0 missing coordinates, 0
non-`point` scope, 0 without a `use_type`, and 0 without a `file_date`** — the last one is the
improvement over Delaware, whose year-only source deliberately carries none. `SUBMIT_DATE` being a real
`esriFieldTypeDate` is what buys day precision. **Bidirectional gate proof: 39 pages, 1 county touched,
0 records outside PA/Chester.**

Sample of what a resident sees on 19380 (West Chester), newest first — real, dated, specific:
`MP Renovations, LLC` 2026-06-04 Residential · `Fernhill Road ALG.` 2026-05-28 **Industrial** ·
`DePrisco 2-Lot Subdivision` 2026-05-27 · `TRBL Walnut, LLC` 2026-05-07. Note **TRBL Walnut appears
twice, as `SD-05-26-18910` and `LD-05-26-18908`** — a subdivision AND a land-development filing for one
project. Those are two real filings and are correctly kept as two records because `case_number` is part
of the dedup identity (the engine-v22 rule); collapsing them would lose a real filing.

**The retry selector was `refreshed_at`, not "still dark" — and it mattered here.** 2 of 39 fires
returned 503 (19301, 19457), and **19301 is one of the 5 border-spill pages**, so the "which pages are
still dark" selector that failed on Delaware's 19015 would have skipped it a second time. Completion was
verified as **39/39 refreshed, 0 stale** before materializing, rather than inferred from record counts.

### PA standing after both wires (measured from `app_projects`, 2026-08-03)

**PA total: 560 pages · 158 dev-backed · 402 dark.** Delaware and Chester are now the only two fully
covered counties besides Philadelphia (45/46).

| county | pages | dev-backed | dark | status |
|---|---|---|---|---|
| Delaware | 40 | 40 | **0** | ✅ wired today |
| Chester | 39 | 39 | **0** | ✅ wired today |
| Philadelphia | 46 | 45 | 1 | Carto L&I |
| Allegheny | 119 | 27 | 92 | Pittsburgh CKAN; largest remaining |
| Montgomery | 64 | 2 | 62 | no source found yet |
| Lancaster | 56 | 0 | 56 | ❌ enumerated: no activity layer exists |
| **York** | 47 | 0 | **47** | ✅ **source found** — needs the flag-precedence decision |
| Bucks | 50 | 0 | 50 | ❌ enumerated: stalled 2023-10-26 |
| **Centre** | 35 | 0 | **35** | ✅ **source found, fresh** — ready after 2 vocab enumerations |
| Dauphin | 30 | 0 | 30 | not probed |
| Lehigh | 34 | 5 | 29 | not probed |

**Next in this seam: Centre (35) then York (47) = 82 more dark pages with live sources already found.**

---

## 🔬 CONNECTOR OPTION-SURFACE AUDIT — one root class, one LIVE instance worth ~52,000 records (2026-08-03)

Run on the founder's instruction after the `status_const` defect turned out to be live in a second
entry. **The question was whether other options carry the same divergence across connectors. They do,
and one of them is not a latent hazard but a defect already in production.**

### The root class

A registry entry is plain JSON handed to one of five connectors. **A key the receiving connector does
not implement is not an error and not a warning — it is silently ignored.** So an entry can look
complete, pass every other test, and behave nothing like what its author wrote. `status_const` was one
symptom; the class is bigger than that option.

**The dangerous case is a typo.** `recency_day`, `spatial_point_cols`, `max_row` — each is accepted by
the JSON, ignored by the connector, and invisible in review.

### 🔴 THE LIVE INSTANCE — `include_types` is csv-only and SEVEN entries rely on it

`include_types` is implemented **only** in `sources/csv.ts` (`grep -rn include_types sources/` matches
csv.ts and nothing else). Seven arcgis/socrata entries carry it, and **in every one it mirrors that
entry's own `type_map` keys exactly** — so it was plainly meant as a drop-filter. It drops nothing.

**And type does NOT fail closed the way status does.** `arcgis.ts:354` is
`typeHit?.value || entry.use_type_const || "unclassified"` — an unmapped type still PUBLISHES the row,
labelled `unclassified`. (An unmapped *status* is excluded; the asymmetry is deliberate but it is what
makes this silent.)

**Measured in the live cache:**

| entry | records | `unclassified` | % | has an `extra_where` that filters type? |
|---|---|---|---|---|
| `columbus-building-permits` | 42,067 | **40,469** | **96.2%** | none |
| `cincinnati-building-permits` | 10,842 | 7,856 | 72.5% | none |
| `nashville-building-permits-issued` | 9,025 | 3,561 | 39.5% | date-only |
| `portland-building-permits` | 2,329 | 177 | 7.6% | none |
| `cleveland-issued-building-permits` | 92,357 | 644 | 0.7% | ✅ filters `PERMIT_TYPE` |
| `fairfax-active-site-construction` | 8,349 | 0 | 0% | ✅ |
| `fairfax-recent-building-permits` | 19,103 | 0 | 0% | ✅ |

**The collapse to ~0% wherever an `extra_where` happens to duplicate the intent is the tell** — the
filter differs, not the data. **~52,000 records are published beyond what their entries intended**,
40,469 of them from Columbus alone.

⚠️ **This was HALF-KNOWN.** The Cincinnati case was noticed on 2026-07-28 and flagged for the owner
("Pre-existing defect noticed while confirming this"). What that note missed is that it is **7 entries,
not 1**, and it never measured the consequence. *A defect flagged without a magnitude gets triaged as
small.*

**NOT FIXED HERE — it is a gated change** (it removes tens of thousands of records from live pages,
i.e. it changes what residents see). Two options for the founder: (a) move each whitelist into the
connector's `extra_where` — config-only, per-entry, reversible; or (b) implement `include_types` in
arcgis/socrata — one code change, fixes all seven at once and makes the option mean the same thing
everywhere. **(b) is the better fix** precisely because the root class is per-connector divergence.

### The divergence matrix — same NAME, different behaviour

| option | arcgis | socrata | carto | ckan | csv |
|---|---|---|---|---|---|
| `status_const` | **RAW value**, resolved through `status_to_bucket` | **IS the bucket** | — | — | — |
| `include_types` | ignored | ignored | ignored | ignored | **implemented** |
| `recency_days` | `>= DATE '…'` — **breaks on STRING date cols, NO escape hatch** | ISO + **`recency_expr`** escape hatch | `> now() - interval` | `> 'YYYY-MM-DD'` — **STRING compare, silently wrong on `M/D/YYYY`** | parse-time |
| `spatial_zip_radius_mi` | geometry envelope | `within_circle` **and REQUIRES `spatial_point_col`** (else quarantined → emits ZERO) | **not implemented** | **not implemented** | row coords |
| `use_type_const` | only connector that has it; mutually exclusive with `type_map` (guarded, `arcgis.ts:245`) | — | — | — | — |

Two further notes worth carrying:
- **`recency_days` inclusivity is not consistent** — arcgis uses `>=`, ckan and carto use `>`. A
  one-day boundary difference on the same option name.
- **ckan's string comparison is the NYC trap in a different connector.** `nyc-dob-permit-issuance` was
  found on 2026-08-02 to have never placed a record because a lexicographic compare met `MM/DD/YYYY`.
  ckan's `recency_days` has exactly that shape. No live ckan entry hits it today (Boston and Pittsburgh
  both carry ISO dates) — but it is one wire away, and there is no guard.

### What shipped

`test/connector-option-surface.test.mjs` (suite 78 → 79 files). It rejects unknown keys **by default**
rather than reporting them, so a typo cannot pass review; ratchets the 7 known entries so the list may
only shrink; requires each still to carry the option it is excused for (a stale excuse is its own false
record); pins the two load-bearing asymmetries so a future "harmonisation" must face them; and
self-tests that it catches a typo'd `recency_day`.

**`shelby-county-building-permits` declares `platform: "opendatasoft"`, for which no connector exists** —
the entry does nothing at all. Known and queued (QUEUE.md item 8, SHELBY-429).

---

## 🟦 FIVE COLUMBUS ZIPs ARE HONEST-EMPTY **BY DESIGN** — a ruling, not a regression (founder, 2026-08-03)

**If you are reading this because five Columbus pages show only the EPA facilities floor: that is the
intended state. Do not "fix" it.**

`43140` (London) · `43064` (Plain City) · `43082` (Westerville) · `43210` (**OSU campus**) · `43146`
(Orient) carry **no `columbus-building-permits` records** following the `type_source` re-point from
`GENERAL_TYPE` to `B1_PER_SUB_TYPE`.

**Why they are empty, enumerated before the change — this was their ENTIRE content in the connector's
365-day window:**

| ZIP | every record it held |
|---|---|
| 43064 | 3 × MEP |
| 43082 | 2 × Fire Protection, 1 × MEP |
| 43140 | 2 × MEP |
| 43146 | 29 × MEP |
| 43210 (OSU) | 6 × **Sign**, 1 × MEP |

**Zero development by any definition** — HVAC/plumbing/electrical permits and six signs. Columbus issued
no structural, new-construction, major-alteration, addition or demolition permit in any of these five
ZIPs in a year. **Every Columbus page is Columbus-only** (no other registry source covers Franklin
County), so they fall to the national EPA facilities floor rather than to a thinner page.

**The founder's reasoning, recorded verbatim so it is not re-litigated:** *"Those pages currently make a
typed-pin promise the data does not keep; showing HVAC permits and signs on a 'what is being built near
me' map is the fabrication problem in a different costume. The EPA facilities floor is the honest state
for a ZIP where Columbus issued no development permits in a year. Honest-empty over false-typed."*

**Do not widen the whitelist to rescue them.** That was proposed and **measured**: adding
`Minor Alteration` back rescues **ZERO** of the five (none of their records are that class) while adding
64,113 minor jobs to all 49 pages. Withdrawn on the measurement.

**What WOULD legitimately change this:** Columbus actually issuing development permits in these ZIPs
(the pages repopulate on the next refresh with no code or config change — the whitelist is not a
per-ZIP exclusion), or a second Franklin County source being wired. Neither is a reason to touch this
entry today.

### 📅 THEY DO NOT EMPTY UNTIL ~2026-08-09/10 — that delay is a SAFETY CONTROL, not a failed deploy

**Deployed 2026-08-03 15:55Z. All five ZIPs returned clean HTTP 200s with `development: 0` — and all
five were REJECTED by `dev_refresh_collect()`'s transient-safe guard**, which refuses any update taking
a FRESH row's development count from >0 to 0 (flake protection: a momentary source failure must never
blank a good page). So immediately after the deploy:

- **44 of 49 pages persisted** the re-point — 14,421 records, **0 unclassified** (from 40,468).
- **5 pages kept serving their stale MEP/sign records**, and the cache still showed 45 unclassified —
  exactly 3+4+2+29+7, i.e. entirely those five pages' old content.

Their last successful refresh was 2026-08-02/03, so the guard's 7-day escape clause expires around
**2026-08-09/10**, at which point the clean empty response wins and the pages settle to the EPA
facilities floor. **If you are reading this AFTER that date and the pages are empty: that is the
intended end state, arriving on schedule.** If you are reading it BEFORE and they still show HVAC
permits: also expected — do not re-fire them, and do not hand-write the cache to force it.

Full rule: `docs/maps-go-live-governance.md`, "A RE-CACHE CANNOT SHRINK A PAGE TO EMPTY WITHIN 7 DAYS".

---

## ✅ include_types ENFORCEMENT — COLUMBUS MEASURED (2026-08-03), three entries pending a DB outage

Deployed 15:55Z on merge commit `5a4c24a`. Columbus re-cached and materialized the same hour; the other
three were interrupted by a **platform-side Supabase outage** (`FATAL: 57P03 … not accepting
connections, Hot standby mode is disabled`) — unrelated to this change, and any failure inside that
window is an artefact of the outage, not of the wire.

### Columbus — measured vs expected, on the 49 baseline ZIPs

| | expected | measured |
|---|---|---|
| records | 14,445 | **14,466** (14,421 on the 44 pages that persisted) |
| keep rate | 34.2% | **~34.3%** |
| **unclassified** | — | **40,468 → 0** on every persisted page |
| missing `record_url` / coordinates | 0 | **0 / 0** |
| pages emptied | 5 | 0 today, **5 on ~08-09/10** (guard, see above) |

**0.17% variance from prediction** — inside the stop-tolerance (30–38% keep, no sixth page dark), so the
run proceeded. The 45 unclassified still in the cache are exactly the five held pages' old content
(3+4+2+29+7), not a classification miss.

**The point of the whole exercise:** every surviving Columbus record now carries a real `use_type`.
Before the re-point, 96.2% of them rendered as typed pins with no type.

### Two protocol gaps this deploy exposed — both now governance rules

1. **A re-cache cannot shrink a page to empty within 7 days** (the guard above). "Re-cache and measure"
   silently assumes a re-cache can REDUCE a page. It cannot, and an intentional emptying looks
   identical to a failed deploy.
2. **`net._http_response` can be purged between firing and collecting.** An 86-request batch was lost
   when the table went to 0 rows minutes after firing. Fire modest batches, collect within ~2 minutes,
   and check `max(id)` before concluding a re-cache "did not work."

### Pending when the database returns

Re-fire and measure **cincinnati** (expect a large drop — 111,022 trades records dropped at source),
**nashville** (baseline 9,027 / 3,562 unclassified) and **portland** (baseline 2,329 / 177), each
against its pinned pre-deploy baseline. Cincinnati and Nashville will likely hit the same 7-day guard on
any page whose development count reaches zero — that is expected, not a defect.

---

## 🔬 ARCGIS `maxRecordCount` AUDIT — 124/124 entries probed; exactly 2 truncated (2026-08-03)

Run after the server-capped paging defect was found. **Every arcgis entry's layer was probed for
`maxRecordCount`; 0 unresolved.**

| | count |
|---|---|
| healthy (`maxRecordCount ≥ pageSize`) | **122** |
| **truncated** (`maxRecordCount < pageSize`) | **2** |

| entry | layer cap | entry pageSize | pages carrying | cached | pages AT the cap |
|---|---|---|---|---|---|
| `portland-building-permits` | 200 | 1000 | 21 | 1,814 | **5** |
| `colorado-springs-planning-applications` | 200 | 1000 | 29 | 3,237 | **4** |

**Portland's 5 capped pages measured against the source in the connector's own scope: 321 + 313 + 345 +
234 + 351 = 1,564 true vs 1,000 cached — 564 records missing (36%).**

⚠️ **CORRECTING AN OVER-WARNING I ISSUED BEFORE RUNNING THIS AUDIT.** On finding the defect I wrote that
"Columbus, Cincinnati and Nashville totals may be undercounts." **They are not.**
`columbus-building-permits` already carried `page_size: 2000`, exactly matching its layer's
`maxRecordCount: 2000`; `nashville-building-permits-issued` is 1000/1000; `cincinnati-building-permits`
is **socrata**, a different connector entirely. Only Portland among that day's measurements was affected.
*A blast-radius estimate stated before the audit is a guess wearing a number's clothes — this one was
~60x too wide (2 entries, not 124).*

**Coverage, not just volume:** truncation stops the fetch after one page, so a page holding 0 records
stays at 0 — **it cannot darken a page**. The only path by which fixing it could LIGHT a dark page is a
page whose first 200 fetched rows all fail post-fetch filtering; with the type whitelist now pushed down
at source, that requires all 200 to be status-excluded. Measured empirically after the fix deploys
rather than asserted.

### Why this was found at all

An 18% variance on Portland's record total that did not match its expected drop. Chasing it instead of
averaging it away surfaced a defect **older than every change in this session** — silent, and invisible
in any total, because a truncated fetch and a small source look identical unless you notice the count is
a suspiciously round 200.

---

## PA SEAM CLOSED — CENTRE + YORK WIRED AND MEASURED (2026-08-04)

Both counties recorded 2026-08-03 as "SOURCE FOUND, NOT YET WIRED" are now live. With
Delaware (#570) and Chester (#574/#575), **every one of the six PA counties recorded as
"county-hub URL guesses 404'd" is resolved** — 4 wired, 2 rejected with receipts (Bucks
stalled 2023-10-26, Lancaster has no activity layer).

### Measured, both surfaces (the surface-matrix rule)

| county | pages | with records | dark | `development_reports` | `app_projects` pages / rows | worst page |
|---|---|---|---|---|---|---|
| Centre | 35 | **34** | 1 | **7,686** | 35 / 7,879 | 935 |
| York | 47 | **46** | 1 | **2,444** | 47 / 3,060 | 155 |

Across all 10,130 records from both sources: **0 missing `record_url`, 0 missing
coordinates, 0 unclassified.** Bidirectional gate proof, cache-wide over all 12,722 ZIPs:
the query returns exactly two rows — Centre records ride ONLY PA/Centre pages, York ONLY
PA/York. No leakage.

### Both remaining "dark" pages are HONEST — and they are honest in DIFFERENT ways

This is the part worth keeping. A page with no records is not one finding; **characterise
the zero in two steps — unwindowed control first, then windowed:**

- **Centre 16686 (Tyrone)** — unwindowed envelope control **0**. The layer has no permits
  within 3 mi of that centroid at all. Tyrone sits on the Blair County line. True absence.
- **York 17372 (York Springs)** — unwindowed control **80**, windowed **0**. Not absence:
  80 plans are on record, but **none received in the last 5 years**. Honest "no recent
  activity."

Reporting either as simply "dark" would have hidden which one it was, and only the second
would change if the window changed.

### CENTRE — the opaque status code was decoded on EVIDENCE, not guessed

`Open_Y_N` is C 58,676 / O 1,414 / null 7 / I 1 (sums to exactly 60,098) and the layer
publishes **no `codedValues` domain**, so the meaning is stated nowhere in metadata. Three
independent lines establish **C = Closed, O = Open**:

1. the field is named `Open_Y_N`;
2. **recency inverts** — 2026 permits are 487 O / 177 C (73% open) against 2.4% open across
   all history, exactly what "recent permits are still open" predicts;
3. **`Close_Date`** is populated on 31.7% of C rows but **0.4% (6 of 1,414)** of O rows — a
   79× asymmetry.

`Percent_Complete` was **tested as a decoder and REJECTED** (null on 58,085 of 58,676 C
rows). `I` — one row, no `Close_Date`, no signal — is **declared in `exclude`** rather than
left unmapped, per the `delaware-county-pa` defect. Live confirmation on 16801: approved
183 + operating 752 = 935, the O/C split reproduced end to end.

**`Property_Type_Group` was rejected as the type source because it is ITSELF opaque**
(R/C/A/S/T). `Permit_Type` is self-describing and closed.

**Fields chosen from live non-null counts, not the schema — and it mattered.** Over the
4,247 windowed rows, `Home_Address` is populated **0** times and `Type_Description` **0**
times, though both exist in the schema and both read like the obvious title/address choice.
Wiring either would have shipped blank records. `Construction_Description` is 99.6%.

### YORK — use is a SET OF 8 FLAGS, not a column; the design question is settled

There is no single use field anywhere in the schema. `column_map` arrays **JOIN with a
single space and keep every non-empty part** (`arcgis.ts` `readCol`), so `type_source` is
the 8 flag columns **in precedence order** and each `type_map` key is 8 space-joined
`YES`/`NO` tokens. **No connector change was needed.**

Safe ONLY because the flags are never NULL: probed live, **0 rows** with a NULL flag, with a
non-zero control from the same query shape (`PLAN_TITLE IS NOT NULL` → 1,269). A NULL would
have shortened the joined key and silently missed the map. The flags carry the layer's own
`BOOLEAN` domain, so the key space is closed.

**Precedence — the one judgement call, and it is reversible by editing that map alone:**
`IND > COM > MF > MHP > SR > SF > AG > OTHER`. Most intensive use wins, because the question
the page answers is *what is coming near my home*, and a plan flagged both single-family and
agricultural is a subdivision on farmland. Consequence over the window: Residential 752,
Commercial 226, Industrial 137, Development 154, **0 unclassified**.

**⚠️ CORRECTS THE 2026-08-03 NOTE that "`PT_FINAL` YES/NO is the closest thing to a
lifecycle signal." IT IS NOT.** The `PT_*` flags are themselves a multi-flag set, and **323
rows carry `PRELIM+FINAL` together** — they describe plan TYPE, not stage, and cannot order
a lifecycle. Status is therefore a `status_const`, self-describing and a key in its own map,
matching `chester-county-pa-act247-plans` — the same Act 247 mechanism next door.

### THREE NEW STANDING ANSWERS

1. **RULE 13 GOVERNS VOCABULARY WIDTH, NOT JUST COUNTS — enumerate at the EXACT window you
   wire.** York's use-flag set has **29** combinations in a 3-year window and **32** in the
   5-year window actually wired; `SF+SR`, `IND+OTHER` and `MF+SR+OTHER` exist only in the
   wider one. Enumerating at 3y and wiring at 5y would have dropped those rows to
   `unclassified` with nothing failing. A vocabulary is a function of the window.
2. **A JOINED FLAG ARRAY IS NOT AN EMPTY `type_source`, so `use_type_const` CANNOT catch its
   all-`NO` rows.** York's 34 no-flag rows join to `"NO NO NO NO NO NO NO NO"` — a present
   value. The constant fills only on an EMPTY value (the 2026-08-03 ruling), so those rows
   need an **explicit key**. Centre, whose type source is a single column with 1 genuinely
   blank row, is the opposite case and does use the constant. Same ruling, two mechanisms.
3. **A RE-FIRE SELECTOR MUST KEY ON THE FIELD THAT CHANGES AT FIRE TIME, NOT AT COLLECT.**
   Filtering pending work on `refreshed_at` re-fired the *same* 9 Centre ZIPs twice and
   never advanced, because `refreshed_at` only moves when `dev_refresh_collect()` runs. The
   claim field is `last_refresh_attempt_at`, which `dev_refresh_fire_batch` sets AT FIRE.
   Same family as the 80005 remediation-anchor catch, in the other direction: there the
   selector moved too fast, here it never moved at all.

### One instrument cleared of suspicion

18 in-flight requests showed no `net._http_response` row and I read that as the
`fire_failed` class. **That was premature — they were still in flight and all landed.**
`dev_refresh_log_fire_failures()` is sound: it inspects only requests whose response has
LANDED (`join net._http_response`), so an in-flight request is never logged as a failure.
The reading was the error, not the instrument. Also note `dev_refresh_collect()` returns a
GLOBAL count including the scheduled refresh's ZIPs — it is not evidence about your own
fires; measure the target rows directly.

### Wire facts

- **Centre** — `gissites4.centrecountypa.gov/.../Building_Permits/MapServer/2`, polygon
  (shoelace centroid; `return_centroid` NOT set — a classic MapServer silently ignores it),
  60,098 rows, no ZIP column → spatial 3 mi. Every date is an `esriFieldTypeString` in
  `M/D/YYYY`, so `recency_days`' DATE literal cannot apply and — unlike Anaheim's
  `yyyy/mm/dd` — a lexicographic compare has no purchase either. Year-suffix `LIKE` list
  (the `worcester` technique), **with 2027 included preemptively** so the window widens at
  the year turn instead of silently truncating. Rule 13 probes with non-zero controls:
  16801 15,862 → 937; 16803 13,220 → 789.
- **York** — `arcweb1.ycpc.org/.../PLANNING_Subdivisions/FeatureServer/0`, **point**
  geometry (no centroid needed), 26,884 rows at wire time vs 26,879 the day before — the
  layer grew by 5 and the 5-year window moved 1,267 → 1,269 by the same amount. `MCD` was
  deliberately NOT used in the title: it is a coded municipality domain and `readCol` would
  emit the raw code (`"10"`). Rule 13 probes: 17331 1,868 → 102; 17402 2,247 → 111.

---

## ALLEGHENY COUNTY PA — `allegheny-county-asbestos-permits` WIRED; PA dark 322 → 272 (2026-08-04)

The county-wide seam behind Pittsburgh. `pittsburgh-pli-permits` already covered 27 of
Allegheny's 119 ZIP pages; the ~130 suburban municipalities had no county-wide source.
**Config only** — same host (WPRDC) and same connector (`sources/ckan.ts`) as the Pittsburgh
entry, so no connector, engine or schema change.

### Measured, post-deploy, from `development_reports` (not source-side)

| | before | after |
|---|---|---|
| Allegheny live | 27 | **77** |
| Allegheny dark | 92 | **42** |
| PA dark | 322 | **272** |
| national | 4,482 / 12,722 (35.24%) | **4,532 / 12,722 (35.62%)** |

50 pages carry the source · 215 records in `development_reports` · 210 in `app_projects`.
Native `zip_code`, so the page count is EXACT, not a spatial-radius estimate.

**The 215 vs 210 gap is explained, not loss:** exactly 5 records are `scope:"area"` (no
coordinates) and `app_projects` carries only the 210 point records. Verified it is NOT dedup —
all 10 records on 15260 have distinct `case_number`s.

### Discovery — by ENUMERATION, not a guessed hostname

Found via WPRDC CKAN `package_search?q=permit` → 35 packages. **PASDA
(`mapservices.pasda.psu.edu`) was enumerated first and is a DEAD END for activity data in these
counties** — `pasda/AlleghenyCounty/MapServer` 41 layers, `pasda/MontgomeryCounty` 30,
`pasda/DauphinCounty` 2, `pasda/LehighCounty` 7, and **every one is base cartography**
(contours, parcels, building footprints, landslides, hydrology). PASDA carried Bucks only
because Bucks published a planning docket there; it is not a standing route for permits.

Allegheny's own `gisdata.alleghenycounty.us` was also enumerated: folder **`Accela` is EMPTY**
(0 services, 0 folders) — the name is a lure; `OPENDATA` = Address_Points_Test1 + Parcels;
`EGIS` = address/buildings/municipalities/parcels; `LandRecords` = Parcel_Features; `DPW` =
facilities/districts/snow routes.

### Vocabularies — both complete, each summing to EXACTLY 433 (positive control = row total)

`status` (6): `Active - Issued` 185 · `Closed - Completed` 119 · `Approved - Renovation` 80 ·
`Approved - Demolition` 46 · `Closed - Cancelled` 2 · `Issued` 1.
`project_type` (4): `PAA` 307 · `UND` 46 · `DEM` 46 · `RES` 35.

**Type is a constant via `type_map`, and that is the honest choice.** `project_type` is a
permit-CLASS code, not a building-use vocabulary — the 307 `PAA` rows span a sushi restaurant,
West Penn Hospital, Chevron Science Center, a church, a school and Lock 4 of the Allegheny
River. Mapping it to any single use would be fabrication, so all four map to the generic member
`Development` (Sussex / Weld / Phoenix precedent).

⚠️ **`use_type_const` was deliberately NOT used** — it is implemented only in
`sources/arcgis.ts` and is not a field on `CkanRegistryEntry`, so on a ckan entry it is
**silently ignored** (the option-surface class), and `ckan.ts` publishes an unmapped type as
`unclassified` rather than failing closed.

### PUBLISHER SUSPENSION — disclosed, on the reprobe list

The package notes carry a note dated **07/29/2026**: the county identified **undercounting**
after an October 2025 software transition and has **SUSPENDED updates** pending a new solution;
permits in `in progress` status are excluded. What is published is real, dated, addressed and
per-record (max `permit_issue_date` 2026-06-29, oldest 2025-08-11), and undercounting is
incompleteness rather than fabrication — but this entry **will age**. **Do not restate its
coverage as complete county coverage.**

### Rejected alongside, on enumeration

- **`Applications for Development, ACCD`** (resource `f3b9a9aa`) — a genuinely DIFFERENT
  package from the previously-rejected `Implemented Stormwater Control Measures, ACCD`, but
  falls to the same disqualifier, now byte-verified from its real field list: `municipali,
  Feature_ID, Status, App_Date, App_Sort, Acres, LandUse, PreImperv, PostImperv, Dschrg_Pts,
  Max_nonStr` — municipality only, **NO address, NO zip, NO coordinates**; geometry exists only
  in an SHP resource the ckan connector cannot read. **NO_GEOGRAPHY.**
- **Dauphin County (30 dark pages)** — its hub DCAT enumerated in full: **30 datasets, all
  parcels / hydrology / tax roll / zoning / voting. candidates_exhausted.**

### Standing answer — an empty DCAT dataset array is NOT an empty server

Second time this has paid (Centre, then Montgomery). Montgomery PA's hub
`data-montcopa.opendata.arcgis.com` returns a literal `"dataset": []`, while its **server root**
`gis.montcopa.org/arcgis/rest/services` carries **19 folders** including
`Planning/Montgomery_County_Act247_Proposals` — Act 247 is the PA Municipalities Planning Code
provision requiring municipalities to file subdivision and land-development proposals with the
county planning commission, i.e. a county-wide development docket. **Enumerate the server root
before recording a rejection.** ⚠️ `opendata-mcgov-gis` is Montgomery County **MARYLAND**
(already wired) — the cross-state lookalike trap.

---

## DEFECT (FIXED) — the geocode geofence existed in 2 of 5 connectors (2026-08-04)

CLAUDE.md §8 lists the fence among **"the five rules that never bend."** It was implemented in
`arcgis.ts` and `socrata.ts` — each with its OWN copy, socrata's named `GEOCODE_FENCE_MI_GEO` /
`milesBetweenGeo` and commented *"kept in lockstep"* — and **absent from `ckan.ts`, `carto.ts`
and `csv.ts`.** Same divergence class as `status_const` and `include_types`, on a safety rule.

**Live proof**, on the first ckan entry that ever geocoded: `allegheny-county-asbestos-permits`,
ZIP **15202**, `"294 UNION AVENUE"` cached at **lat 42.993118 / lng −74.398022**,
`geo_precision "address"`, `scope "point"`, with
`matched_address "295 UNION AVE EXD, JOHNSTOWN, NY, 12095"` — wrong state, wrong ZIP, wrong
house number, ~300 mi from Pittsburgh. Both fence checks would have rejected it.

**Cache-wide census at the time of the fix: only 2 records geocode at all on those three
connectors** — this one, and a Boston record that matched correctly
(`8D ALLSTATE RD, DORCHESTER, MA, 02125`). Small blast radius, but every future entry on those
connectors would have inherited the unfenced path.

**Fix:** `sources/geo-fence.ts` is now the single implementation, called by all five.
**Semantics unchanged** — the two copies were already identical in every operative detail
(25 mi, same equirectangular distance, same trailing-ZIP regex, same mismatch test, same
null-out, same reason strings); only the identifiers differed, so nothing was reconciled.
`arcgis.ts` re-exports `GEOCODE_FENCE_MI` / `milesBetween`. `ckan.ts` and `carto.ts` gained an
optional `deps.zipCentroid`; `index.ts` passes it to all five. Both halves fail OPEN when their
input is absent, as before.

**Regression:** `test/geocode-fence.test.mjs` DRIVES the fence through all five shipped
connectors in both directions (wrong-state rejected → coords nulled, area scope, record still
emitted with `record_url`, geofence quarantine reason; correct match passes untouched), plus a
guard that every connector reaching `deps.geocode` routes through `fenceGeocode()`, defines no
private copy, and that **all 5 were actually checked**. Suite 85 → 86 files.

⚠️ **The guard's first version matched the old identifiers inside socrata.ts's own explanatory
COMMENT.** It now matches a definition, not a mention — a grep is a lead, not a fact.

---

## MONTGOMERY COUNTY PA — `montgomery-county-pa-act247-proposals` GO-LIVE MEASURED: 62 dark → 0 (2026-08-04)

Third PA Act 247 entry (after Chester and York) and PA's largest remaining dark block.
**Config only.** Baseline captured BEFORE mutating: 64 pages, 2 live, 62 dark, 0 missing cache rows.

| | before | after |
|---|---|---|
| Montgomery live / dark | 2 / 62 | **64 / 0** |
| PA live / dark | 288 / 272 | **350 / 210** (62.50%) |
| national | 4,532 / 12,722 | **4,591 / 12,722 (36.09%)** |

**3,628 records — IDENTICAL in `development_reports` and `app_projects`**, across all 64 pages.
**0 invariant violations**: 0 missing `record_url`, 0 missing coordinates, 0 `unclassified`,
0 non-`point` scope, 0 non-`record` precision. Bidirectional gate proof: **PA/Montgomery ONLY,
64 pages, 0 records on any other county.**

⚠️ **The 2 pages that were already "live" were NOT partial coverage** — they are exactly
`19118` + `19128`, the two physically-Philadelphia ZIPs modelled under Montgomery by the Census
crosswalk, lit by `philadelphia-li-permits` spill. They now carry BOTH sources (19118: 162
sourced = 42 Montgomery + 120 Philadelphia; 19128: 247 = 48 + 199). That is real adjacency
across the city line, not leakage. **A "which pages are still dark" retry selector would have
skipped both**, and they would have silently missed the new source — the retry selector was
`refreshed_at`, the Chester lesson, and it is what caught them.

### The ruling, recorded so it is not re-proposed

`status_const` = `Submitted for county review` → bucket **`proposed`** (founder ruling
2026-08-04). Act 247 requires a municipality to SUBMIT a subdivision or land-development plan
to the COUNTY commission for REVIEW BEFORE the municipality acts, so a row is a filing under
advisory review, not an approval; understating stage is the honest direction. On arcgis,
`status_const` is the RAW value resolved through `status_to_bucket` (unlike socrata, where it
IS the bucket), so the constant is a self-describing string that is also a key — wording
deliberately identical to `chester-county-pa-act247-plans`. Measured after go-live: proposed
3,628 / approved 0 / operating 0.

### Type is a constant — same conclusion as Allegheny, reached the same way

Neither candidate column is a use vocabulary. `Proposal_Type` enumerates EXACTLY against the
layer total as a positive control — Plan Only 5,463 + Ordinance Only 301 + Plan and Ordinance
56 + NULL 1,381 = **7,201** — but it is a FILING CLASS. `Land_Use_1` is a closed 19-value set
whose values are OPAQUE CODES (`T RDE RAE RSA RSD AG RE RM MUN INE RDC INS U RME PO IND C OS`);
the eight R-prefixed residential variants cannot be decoded without the county's legend, and
`use_type` drives the pin SHAPE. `use_type_const: "Development"` (Sussex/Weld/Phoenix).
**Future refinement if the county publishes a Land_Use legend — not chased (founder).**

### The NULL-type problem dissolves inside the window

1,381 of 7,201 NULL layer-wide (19%), but only **4** inside 1,095 days — and those 4 are exactly
the rows with a NULL `Proposal_Name` and NULL `URL_Documents`. Measured: window AND named AND
type IS NULL → **exactly 0**. The `Proposal_Name IS NOT NULL` guard drops 4 unusable rows and
leaves a clean 813 in-scope. In-scope completeness: 817 → 813 named, 813 with URL, **817/817
`MCPC_Number`**.

### ⚠️ Window differs from both siblings — FLAGGED, not silently reconciled

Named-row counts: **365d 253 · 1095d 813 · 1825d 1,396.** Chester and York both use
`recency_days: 1825` on the SAME Act 247 mechanism (plan review is slow-moving). The founder
ruled **1095**, so 1095 is wired (Rule 0 — a founder-set value is not mine to change). The 1,396
figure is recorded so the three PA Act 247 windows can be reconciled deliberately later rather
than by drift.

### Verified rather than assumed

- **Native SR is PA State Plane (wkid 102729 / latestWkid 2272, feet), NOT WGS84.** The
  connector's `outSR=4326` IS honoured by this server — probed live, returned
  `spatialReference {wkid 4326}` with first vertex `[-75.282085, 40.070857]` (Spring Mill Road,
  Montgomery County PA). Had it been ignored, every centroid would have been a State Plane FOOT
  value rendered as a lat/lng. **Check outSR on any layer whose native SR is not 4326.**
- **`return_centroid` deliberately NOT set** — classic ArcGIS Server MapServer silently ignores
  it; the shipped shoelace centroid is the path.
- **`column_map.lat/lng` = `__lat`/`__lng`** — the Sussex defect otherwise lands every record on
  the ZIP centroid at `scope=area`, silently, while still publishing and counting normally.
- **`record_url_precision: "record"`, PROVEN to discriminate** (San Diego OpenDSD standing
  answer): real id 108325 → 5,329 bytes of document listing; bogus id 99999999 → 2,178 bytes
  matching not-found. Stronger than either sibling, both dataset-precision.

### Editorial note
The Norristown page (19401, 86 records) carries **five data-centre filings** in March 2026 —
600 River Road, 411 Swedeland Road, 2100 Renaissance Blvd, 3200 Horizon Drive and Renaissance
Blvd. Relevant to the data-centre thread.

---

## LEHIGH COUNTY PA — CLOSED (2026-08-04): WAF on its own server, hub enumerated clean

The last PA county never probed beyond PASDA. Three surfaces, three verdicts:

- **PASDA `pasda/LehighCounty/MapServer`** — 7 layers, all base cartography (abandoned
  railroads, railroads, road centreline, building footprints, municipal boundary, parcels,
  wards). **candidates_exhausted.**
- **Its own `gis.lehighcounty.org`** — live but behind an **Incapsula/Imperva WAF**: returns a
  212-byte JS challenge page (`_Incapsula_Resource`) to `pg_net`, not JSON. The Tampa class.
  **verification_blocked → nightly reprobe list.**
- **Its hub `open-data-lehighgis.opendata.arcgis.com`** — DCAT enumerated in full: **13
  datasets**, all parcels / assessment / owner / voting precincts / bridges / landuse CODES /
  farmland preservation / COVID testing. **Zero development-activity layers. candidates_exhausted.**

Note the hub here is NOT empty (unlike Montgomery's) — it is populated and genuinely carries no
activity layer, which is a different and firmer verdict than "the hub listed nothing."

## PA SEAM — STANDING AFTER MONTGOMERY (measured 2026-08-04)

**PA: 560 pages · 350 live · 210 dark · 62.50%.**

| county | pages | live | dark | verdict |
|---|---|---|---|---|
| Montgomery | 64 | 64 | **0** | ✅ wired today |
| Delaware | 40 | 40 | 0 | ✅ wired |
| Chester | 39 | 39 | 0 | ✅ wired |
| York | 47 | 46 | 1 | ✅ wired |
| Philadelphia | 46 | 45 | 1 | ✅ Carto L&I |
| Centre | 35 | 34 | 1 | ✅ wired |
| **Allegheny** | 119 | 77 | **42** | ✅ wired; residual is COVERAGE-LIMITED, not unprobed — the asbestos source has no records in those 42 ZIPs |
| **Lancaster** | 56 | 0 | **56** | ❌ enumerated across 3 surfaces: no activity layer exists |
| **Bucks** | 50 | 0 | **50** | ❌ enumerated: PASDA docket STALLED 2023-10-26 |
| **Dauphin** | 30 | 0 | **30** | ❌ enumerated: hub DCAT 30 datasets, all base |
| **Lehigh** | 34 | 5 | **29** | ❌ hub enumerated clean; own server WAF-blocked (reprobe) |

**Every PA county is now either wired or rejected on ENUMERATION.** The 210 remaining dark pages
are not unprobed — 165 are firm rejections (Lancaster 56 + Bucks 50 + Dauphin 30 + Lehigh 29),
42 are coverage-limited inside a wired county, and 3 are single stragglers. **The PA seam is
closed.** The only routes left are a Bucks reprobe (its docket may resume), a Lehigh reprobe (if
the WAF lifts), or municipal-level wiring in Lancaster/Dauphin.

### ACT 247 WINDOW RECONCILED TO 1825 — measured (2026-08-04)

All three PA Act 247 entries now share `recency_days: 1825`. Montgomery shipped at 1095 and was
reconciled the same day (founder ruling): three entries on one mechanism with two windows is
drift, the siblings shipped first, and 1825 is also the more accurate window because Act 247
plan reviews run multi-year.

| | at 1095 | at 1825 |
|---|---|---|
| records (`development_reports` / `app_projects`) | 3,628 / 3,628 | **6,126 / 6,126** |
| pages carrying the source | 64 | **64** |
| oldest `file_date` | 2023-08-08 | **2021-08-05** |
| invariant violations | 0 | **0** |

**The oldest `file_date` is the proof, not the count** — 2021-08-05 is exactly the 1825-day
boundary, so those records could not exist under the old window. **+2,498 page-records from
+583 source rows is spatial fan-out, not inflation**: scoping is 3 mi, and the pages-per-row
ratio is stable across the change (4.46 → 4.39).

⚠️ **Batch size when the refresh cron may be running: 16, not 64.** A 64-wide burst returned
62 × 503 `BOOT_ERROR` while `dev_refresh` was active, moments after the same function answered
a single probe 200. Nothing was corrupted — `dev_refresh_collect` reads only 200s. Batches of
16 ran clean. Measure completion by `refreshed_at` on the TARGET rows; the collect return value
is global and includes the cron's ZIPs.

---

## OHIO — the shape correction, and SUMMIT/AKRON wired (2026-08-05)

### ⚠️ OH is NOT "county seams around the wired metros" — measure before framing

The remaining OH dark pages were described as seams around Columbus/Cincinnati/Cleveland. Measured,
that is wrong in a way that changes the work:

| county | pages | live | dark | |
|---|---|---|---|---|
| **Summit** | 41 | 0 → **14** | **27** | Akron — wired today |
| **Montgomery** | 39 | **0** | **39** | Dayton — UNPROBED |
| **Lucas** | 30 | **0** | **30** | Toledo — UNPROBED |
| Hamilton | 56 | 34 | 22 | Cincinnati ✅ |
| Medina / Warren / Butler | 49 | 0 | 49 | collars — UNPROBED |
| Delaware | 19 | 4 | 15 | Columbus collar |
| Cuyahoga | 52 | 39 | 13 | Cleveland ✅ |
| Franklin | 49 | 45 | 4 | Columbus ✅ |

**159 of the original 213 dark pages (75%) were in counties with ZERO wired source**, three of them
separate metros. The three wired counties were already at 91.8% / 75.0% / 60.7%. Only 54 dark pages
are true seams. **OH is three fresh metro builds plus trim, not a trim job.**

### ⚠️ TRIPLE CROSS-STATE COLLISION ON "MONTGOMERY COUNTY" — the worst one in the dataset

Searching Montgomery County GIS returns, in this order: `montcopa` = Montgomery County
**PENNSYLVANIA** (wired 2026-08-04), `mcgov` = Montgomery County **MARYLAND** (wired earlier), and
PASDA's `MontgomeryCounty` (also PA). Ohio's is **`mcohio.org`**. Three same-named counties, two
already in this registry. Anyone probing Dayton must confirm entity from CONTENTS, not hostname.
`gis.mcohio.org/arcgis/rest/services` returns 404 HTML — the real OH service host is still unfound.

Summit has the same trap: `summitcountyco.gov` and `summitcountypropertyappraiser.org` are not Ohio,
and `maps.summitcounty.org` is a live ArcGIS server carrying only parcel viewers, entity unconfirmed.
Summit OHIO is `summitoh.net`.

### ✅ `summit-county-oh-planning-commission-items` — GO-LIVE MEASURED: 0 → 14 pages

| | before | after |
|---|---|---|
| Summit live / dark | 0 / 41 | **14 / 27** |
| OH live / dark | 122 / 213 | **136 / 199** (40.60%) |
| national | 4,591 | **4,604 / 12,722 (36.19%)** |

**36 records, identical in `development_reports` and `app_projects`**, 14 pages, **0 invariant
violations** (0 missing `record_url`, 0 missing coords, 0 unclassified, 0 non-`point`, 0 non-`proposed`).
Bidirectional gate proof: **OH/Summit ONLY**. 36 page-records from 16 source rows = 2.25x spatial
fan-out at 3 mi.

**The 27 still-dark pages are the documented coverage limit, not a failure**: the county commission
reviews UNINCORPORATED TOWNSHIPS. Akron and the incorporated cities run their own planning
departments. Do not describe this as county-wide coverage.

**Host derived from the hub's OWN dataset accessURLs**, never guessed — `scgis.summitoh.net` and the
AGO org `services3.arcgis.com/3Ukh5HzAdI6WZ3KP`. Entity confirmed from contents (townships Sagamore,
Copley, Springfield, Richfield).

**Enumerated on every surface before wiring**: hub 138 datasets · server root 16 folders / ~100
services · `Admin_and_Planning` / `DOSSS` / `Hosted` folders.

⚠️ **The `tyler` folder is EMPTY — 0 services.** Tyler is the EnerGov permitting vendor, so the
folder NAME promises a permit system and delivers nothing. **Second empty vendor-named folder found**
(Allegheny's `Accela` was the first). **A vendor name in a folder listing is not a source.**
`permitsearch.summitoh.net` is a Bootstrap HTML app with no exposed API.

⚠️ **THE LAYER CHOICE IS LOAD-BEARING — layer 2, not layer 0.** Layer 0 Point (24 rows) is NOT
development: county-wide zoning ORDINANCE TEXT amendments (`Short Term Rentals`, `OH HB 361
Discussion`, `Definitions: RVs`), all `ItemType: Text`. Layer 1 Line is empty. Layer 2 Polygon (16)
is the real per-parcel docket. **Read the rows, not the service name.**

**`SCPCRec` was deliberately REJECTED as the status source.** It is the commission's RECOMMENDATION,
and the commission is ADVISORY to the townships under ORC 303/711 — the same mechanism PA Act 247
encodes. Mapping `Approve` (12 of 16) to the approved bucket would assert a project is approved when
the township that decides has not acted. `status_const` wording and `recency_days: 1825` are
IDENTICAL to the three PA Act 247 entries, so all four read the same.

### ⚠️ METHOD ERROR MADE AND CAUGHT — do not select a re-cache batch by "still dark"

Firing batches selected by `still dark` re-fired the same ZIPs twice: a ZIP that legitimately returns
ZERO records never leaves the dark set, so it is re-picked every round while genuinely-unfired ZIPs
wait. Caught at 21/41 refreshed. **`refreshed_at` is the only correct selector** — this is the Chester
lesson, and it applies to the FIRING selector as well as the retry selector.

---

## 🚫 MONTGOMERY COUNTY OH (DAYTON) — WIRED, DEPLOYED, THEN REVERTED: the host blocks the ENGINE (2026-08-05)

**OUTCOME: NOT WIRED.** `dayton-oh-capital-improvement-projects` was wired (#594), merged, and
deployed — and the deploy proved the source is **unreachable from the Supabase edge runtime**. The
entry was reverted the same hour. Montgomery OH stays **0 of 39**. Everything below is the recon
record, which stands; only the wire is withdrawn.

### ⛔ THE BLOCKER — and the standing answer that comes out of it

The deployed engine reached the entry and failed at the network layer, identically on 4 of 4
Montgomery ZIPs (45402, 45403, 45404, 45410), `fetched 0 / emitted 0`:

```
fetch failed: error sending request for url (https://maps.daytonohio.gov/.../MapServer/0/query?...):
client error (Connect): Connection reset by peer (os error 104)
```

**The control is the strongest available: the SAME URL, byte for byte.** The exact query string the
connector emitted — envelope, `inSR`/`outSR=4326`, `outFields=*`, `resultRecordCount=1000` — returns
**HTTP 200, 413,143 bytes, 212 features** through `pg_net`, minutes apart from the engine's reset.
Two clients, one URL, opposite outcomes. The error is at **Connect**, before HTTP, so it is not a
query-shape, URL-length or response-size problem: it is a source-IP block on Supabase's edge egress.
This is the **Tampa / El Paso class** (there a WAF 403, here a TCP reset).

**No reachable route exists.** Every ArcGIS Online item for this data — `CIP Public Project Points`,
`Active Capital Improvement Project Points`, and the `CIP All Projects Public Webmap` — is a *Map
Service reference* pointing back at `maps.daytonohio.gov`. There is no hosted copy on
`services*.arcgis.com`, so there is nothing to re-point the entry at.

**🔑 NEW STANDING ANSWER — A `pg_net` 200 IS NOT EVIDENCE THE ENGINE CAN FETCH THE HOST.** Recon in
this repo runs on `pg_net` (Postgres egress); the engine runs on the Deno edge runtime (different
egress IPs). **A host can be 100% reachable to every recon probe and 0% reachable to production**, and
because *all* recon is `pg_net`-based, this failure mode is invisible to recon **by construction** —
no number of green probes can detect it. Tampa and El Paso were caught during recon only because
their block happened to be an HTTP 403 that `pg_net` also received. Therefore: **for any NEW HOST,
the first post-deploy re-cache is a DEPLOY VERIFICATION, not a formality — read
`arcgis_reports[].fetched/emitted` and the `quarantined` reasons, never just `counts`.** A page
showing 0 development records looks exactly like a legitimately empty page; only the connector report
distinguishes "fetched nothing" from "could not connect". That check is what caught this, one probe
after deploy and before any coverage was claimed.

**🔁 REPROBE:** Dayton goes on the reprobe list. The data is good and the config is proven correct —
if the block lifts, restoring the entry is a one-object re-add. A future edge-reachability preflight
(a cheap engine-side probe of a candidate host before wiring) is proposed, not built.

---

### Recon record (stands — the wire is withdrawn, the findings are not)

Montgomery was **0 of 39 pages live** — with Lucas (0/30) the largest fully-dark block in Ohio.

**What it is.** The City of Dayton's own ArcGIS Server (`maps.daytonohio.gov/gisservices`),
`CapitalPlanning` folder: the full municipal capital-project register — 264 rows, point geometry,
per-record project names and descriptions. This is the **municipal analogue of the UDOT / TxDOT /
NDOT infrastructure-project precedent**, not a permit ledger. Sample rows: `WF2412` "Midtown Water
Main Improvements — installing approximately 1,100 LF of 8-inch water main in various streets
within the Midtown Area" (Construction), `WF2403` "Belmont Area Water Mains Improvements, Phase 1",
`WF2320` "Ryburn Avenue Water Main Improvements".

**Pre-wire measurement, computed against live `communities` centroids before any commit:
22 of 39 Montgomery pages** fall within 3 mi of at least one of the 264 points.

### ⚠️ WORST NAME COLLISION IN THE REGISTRY — two of the three are already wired

"Montgomery County GIS" returns `montcopa.org` (Montgomery **PA** — WIRED as
`montgomery-county-pa-act247-proposals`), `opendata-mcgov-gis` (Montgomery **MD** — WIRED as the
`montgomery-county-md-*` trio), and PASDA `MontgomeryCounty` (also PA). Ohio's county host
`gis.mcohio.org/arcgis/rest/services` returns **404 HTML** and the real Montgomery County **Ohio**
service host remains unfound. Confirming entity by hostname here would have wired the wrong state's
data onto Ohio pages. Entity is confirmed from **CONTENTS only**: the rows name Midtown, Belmont,
Ryburn Avenue, Merrimac Avenue and Riverside Drive — all City of Dayton, Ohio.

### Discovery — the host was derived from the org's own item URLs, never guessed

The city's eGIS hub DCAT **404s**; its Zoning hub returns **HTTP 200 with an EMPTY dataset array**
— the *third* instance of the empty-DCAT case after Centre PA and Montgomery PA. **An empty DCAT is
not an empty server.** The AGO community `self` endpoint confirmed a real org (`3dDB2Kk6kuA2gIGw`,
urlKey `DaytonOhio`); an orgid-scoped search returned 74 items whose item URLs exposed
`maps.daytonohio.gov/gisservices/rest/services`.

**The server root was enumerated IN FULL before wiring — all 35 folders, not a sample:** Accela,
Accela_UPDATES, AddressEdits, Airport, AsBuiltEditing, AsBuiltProcessManagement, Base, Basemap,
Basemaps, Basemaps_105_1, BuildingServices, CapitalPlanning, CapitalPlanningINTERNAL, COD_Webpage,
COVID19, EmergencyManagement, Engineering, Environmental, FieldMaps, Fire, Hansen, LCRR, OpenData,
Orthos, Planning, Police, PublicWorks, Rhythm, Sustainability, Utilities, Viewer, Water,
WaterReclamation, WPA, WUFO. **There is no permit ledger and no zoning-case ledger anywhere on it.**
BuildingServices holds only `HousingInspectionAreas` + a personal editing service; Planning holds
only cartographic lot-link label layers; OpenData is police-only; `COD_Webpage/Zoning` is a zoning
**district** polygon layer, not cases.

### 🚫 ACCELA REJECTED ON RECORD CLASS — a sixth disqualifier, `WRONG_RECORD_CLASS`

This is **not** the empty-vendor-folder case. Unlike Summit's `tyler` and Allegheny's `Accela`
(both 0 services), this Accela folder holds a real, fresh, per-record, point-geometry layer:
`Accela_UPDATES/AccelaIncidents_UPDATE/MapServer/0`, **12,879 rows**, `RECORD_DATE` spanning
2026-01-02 → 2026-07-01. It is still not development:

- **`COMPLAINT_TYPE` has exactly ONE value across all 12,879 rows — `HOUSING`.**
- `STATUS` enumerates CLOSED 5,072 / OPEN 4,955 / ACTIVE 1,520 / ABATED 965 / PAID 196 /
  ABATED-PAID 61 / RESEARCH-UNDER REVIEW 48 / APPEAL-PPC 26 / EXTENSION GRANTED 23 /
  NO SERVICE 13 — **sums to 12,879**.

Abatement, payment and appeal outcomes on housing complaints are a **code-enforcement** ledger; the
`development` bucket is defined as *permits, construction filings, planning notices*. Publishing
complaints against named addresses as development records would also misrepresent residents'
properties. **New standing answer:** the five recorded disqualifiers (NO_GEOGRAPHY · STALE ·
AGGREGATE_NOT_PER_RECORD · NEW_CONNECTOR_FAMILY · candidates_exhausted) have a sixth sibling —
**`WRONG_RECORD_CLASS`: live, fresh, per-record, geolocated, and still not the thing.** A schema
that passes every mechanical check can still be the wrong ledger; read the vocabulary, not the
field names.

### ⚠️ THE LAYER CHOICE IS LOAD-BEARING AND THE SERVICE NAME IS MISLEADING

`CapitalPlanning` exposes both `Active_Capital_Improvement_Projects` (43 rows) and
`Completed_Capital_Improvement_Projects` (264 rows). **"Completed" is NOT a completed-only archive —
it is the FULL register**, and Active is exactly its `Construction` + `Bidding & Award` subset.

**Proven by identity, not by count:** Active's `PROJPHASE` is Construction 32 + Bidding & Award 11
= 43, and querying Completed for those same two phases returns 43 rows whose `PROJID` set contains
**every one** of Active's 43 (set difference = **0**). Wiring both would double-emit those 43 — the
`houston-plat-applications` subset trap from the polygon pass, which exact-identity dedup cannot
catch across two `source_registry_id`s. **ONE entry is wired: Completed.**

### Vocabularies — complete, each summing to EXACTLY 264

| `PROJTYPE` | n | → `use_type` |
|---|---:|---|
| Water | 153 | Utility |
| Sewer | 61 | Utility |
| Facility | 32 | Civic/Public |
| Stormwater | 18 | Utility |

| `PROJPHASE` | n | → bucket |
|---|---:|---|
| Archive | 211 | operating |
| Construction | 32 | approved |
| Bidding & Award | 11 | approved |
| Planning | 6 | proposed |
| Design | 2 | proposed |
| Survey | 1 | proposed |
| *(null)* | 1 | **unmapped — fails closed** |

`Archive` → `operating` reads a completed capital project as built infrastructure, the same reading
as `Closed - Completed` on Allegheny and `DONE` on Phoenix. **No `status_const` is used** — unlike
Summit and the three PA Act 247 entries, this layer carries a real per-record phase column, so
nothing has to be asserted. Note the register carries **no street/roadway class at all**: Dayton's
CIP is utility-heavy because the city's Department of Water serves the wider region.

### Config decisions, each measured

- **Date field chosen on live non-null counts over all 264 rows — and the semantically correct
  field won.** PROJNAME 264 / PROJDESC 264 / FISCALYR 264 / `created_date` 252 / PROJID 206 /
  `PLANSTART` 193 / ConstructionStrtDate 192 / `PLANEND` 188. `created_date` has better coverage but
  is a **GIS edit timestamp, not a project date**; `PLANSTART` (73%) is the project's own planned
  start and is used as `file_date`, `PLANEND` as `decision_date`. The 71 rows with no `PLANSTART`
  emit with no date — absent fields stay absent, never interpolated. `column_map` arrays JOIN rather
  than fall back (`readCol`), so one field must be chosen.
- **No `recency_days`, deliberately.** A window drops all 71 undated rows purely for lacking a date,
  plus the `Archive` tier the `operating` bucket exists for. Measured page lift: **22 unwindowed /
  17 at 1825 days / 19 at 3650 days**. 264 rows total, so there is no size pressure (contrast
  Henderson's 28,391, where recency was the lever).
- **Geometry** is `esriGeometryPoint`, 264 of 264 rows carrying geometry (verified by pulling every
  feature with `outSR=4326`). `column_map` lat/lng are `__lat`/`__lng`, without which every record
  silently lands on the ZIP centroid at `scope=area` (the Sussex defect).
- **Scoping is spatial at 3 mi** — the layer has no ZIP column and no address column of any kind.
- **`record_url_precision: "dataset"`** — `ProjectPath`, `ConstructionPlansPath`, `AwardedBidPath`
  and `ContractNumber` are all NULL on the sampled Construction rows and are internal file paths
  regardless, so templating a per-record URL would be guessing (Boulder / Philadelphia / Boston
  precedent). `dataset_url` is the city's own **public** Hub site application (AGO item
  `b5f930a7f4754f5ca96a44e81d558403`, `access: "public"`), live-verified **HTTP 200 / 43 KB** with
  the matching title.

### ⚠️ FRESHNESS — the weakest part of this wire, stated plainly

`max(last_edited_date)` is **2025-12-09**, about eight months before wiring, and the companion
public "Active Capital Improvement Projects" dashboard was last modified **the same day** — the two
agree, so that is the register's real vintage and not a stale mirror. `FISCALYR` tops out at **2025
with ZERO FY2026 rows**, so the register is roughly one fiscal cycle behind.

It is wired anyway, and the reasoning is on the record: this is an **annual capital-budget register,
not a daily permit feed**; it still carries a project with `PLANSTART` 2026-03-01; 43 rows are
currently in Construction or Bidding & Award; and the failure mode of staleness here is
**understating** what is being built, which is the honest direction — the same reasoning the founder
endorsed for the Act 247 `status_const`.

**🔁 REPROBE CONDITION (not open-ended):** if `max(last_edited_date)` has still not advanced past
2025-12-09 by the next fiscal cycle, or FY2026 rows never appear, re-evaluate this entry as
**STALE**.

### Coverage limit, stated plainly

These are the **CITY OF DAYTON's** capital projects. Kettering, Huber Heights, Centerville,
Miamisburg, Trotwood, Oakwood, Vandalia, West Carrollton and the rest of Montgomery County run their
own capital programs and are **not** in this layer, so Montgomery pages outside Dayton's 3-mile
reach stay dark on this source. The `coverage` declaration is county-level because that is the
registry contract's granularity — it would not have been a claim of county-wide coverage.

### Why the entry was REMOVED rather than left in place, documented

A registry entry whose fetch can never succeed still declares `coverage: [{state:'OH', county:
'Montgomery'}]`, and the coverage gate is what the config-based reading of "Live" keys on. Leaving it
would have marked all 39 Montgomery pages covered while the database held **zero** records — the
precise trap already recorded as a standing answer ("the workbook's Live column is COVERAGE-GATE
based, not record based"). Measured from the database, which is the source of truth: Montgomery OH
is **0 / 39**, unchanged, and the failed fetches wrote nothing.

---

## 🚫 TOLEDO / LUCAS OH — REJECTED (2026-08-05): `NO_TEMPORAL_FIELD`, a seventh disqualifier

**Nothing wired. Lucas stays 0 of 30.** Both orgs were confirmed by NAME, not hostname — **City of
Toledo** `2snQ88YUjP9CNEbe` and **Lucas County Auditor** `T8dczfwPixv79EgZ` — and both first-party
servers were derived from their own item URLs (the Dayton method), never guessed:
`gis.toledo.oh.gov/arcgis/rest` (10 folders + 43 root services) and
`lcaudgis.co.lucas.oh.us/gisaudserver/rest` (19 folders).

**No permit ledger and no case ledger on either server.**

- Toledo's `Public/PlanningComAppUNC10419` is a **misnomer** — despite reading as "Planning
  Commission Applications", its 8 layers are the plan commission's **basemap**: Official Zoning
  District Map Numbers, 20/20 Comprehensive Plan, Future Land Use, Zoning Districts, City Parcels,
  Jurisdictions, Overlay Districts. All reference polygons. Third instance of **read the layers, not
  the service name** (after Summit layer 0 and Dayton's "Completed").
- Lucas's `Tyler` and `TylerProduction` folders are **not empty this time** — but they hold only
  Parcels, Cadastre_Annotation, Pictometry, Road_Centerlines and Auditor GIS layers, i.e. the
  Auditor's property data. **A vendor-named folder is not a source whether it is empty or full**
  (Summit's `tyler` and Allegheny's `Accela` were empty; this one is full and still not permits).
- `data.toledo.gov` (49 datasets): the two "Toledo-Lucas County Planning Commission" entries and
  "Demolition" are **web APPLICATIONS** (Experience Builder / instant / webappviewer), not data
  layers — their only distributions are app URLs.

### The one real candidate, and why it was rejected anyway

**`Vibrancy_Projects` layer 2** (`services.arcgis.com/2snQ88YUjP9CNEbe`, a **known-reachable** host —
which after the Dayton edge block is a genuine advantage). It had a strong case: 119 rows, point
geometry, real project addresses and descriptions, **both vocabularies complete and each summing to
exactly 119** — `Incentive_Type` Facade Improvement Grant 77 / White Box Grant 32 / Planning Grant
10, and `Program_Year` reaching **2026 with 19 rows**, so genuinely current. **Measured page lift: 16
of 30 Lucas pages.**

**FOUNDER RULING (2026-08-05): REJECTED. `119/119 undated is the disqualifier, not the missing
status column.`**

> *"Every wire this project has shipped carries a real date or an honest null on a MINORITY of
> records — Dayton was 71/264 and that was already flagged. A source where NO record can be dated
> cannot answer 'what is being built now', cannot be windowed, cannot age out, and cannot be
> reprobed for staleness. It would be permanently unfalsifiable — we could never tell a live
> register from an abandoned one."*

`Program_Year` is an **INTEGER**, the same class as Delaware County PA's integer `Year` — but **there
the entry still had `Entry_Date` to fall back on; here there is nothing**. The layer's only other
date-shaped fields are geocoder output columns.

**`NO_TEMPORAL_FIELD` is a seventh disqualifier and is DISTINCT FROM `STALE`.** Stale means the dates
**stopped** — reprobing can fix it. This means there are **none** — waiting cannot. Recorded in
`docs/maps-go-live-governance.md` §0b.

### Also rejected here

**`DemoCandidates`** — 690 rows, point geometry, but **no date, no status, no case number**. Its only
attributes are `Parcel`, `Address` and `Projected_`, a free-text window ("July-December 2024",
already past), and the parent item is titled "Demo Candidates 2022". A **pre-decision candidate list
naming private residential addresses**, not a filing record — `NO_TEMPORAL_FIELD` plus the
`WRONG_RECORD_CLASS` concern that sank Dayton's Accela layer.

---

## OHIO — STATE CLOSED FOR NOW (2026-08-05). 136 / 335 live, 199 dark

Every OH county is now wired, partially wired, blocked, or exhausted on **enumeration** — none is
merely unprobed.

| County | Pages | Live | Dark | Standing |
|---|---:|---:|---:|---|
| Franklin | 49 | 45 | 4 | **wired** (Columbus) |
| Cuyahoga | 52 | 39 | 13 | **wired** (Cleveland) |
| Hamilton | 56 | 34 | 22 | **wired** (Cincinnati) |
| Summit | 41 | 14 | 27 | **partially wired** — county commission reviews UNINCORPORATED townships only; Akron and the incorporated cities run their own planning departments. A documented coverage limit, not a defect. |
| Delaware | 19 | 4 | 15 | seam off Columbus |
| Montgomery | 39 | 0 | 39 | 🔴 **BLOCKED AT THE EDGE** — source found, wired, deployed, reverted. See the Dayton section above. |
| Lucas | 30 | 0 | 30 | **exhausted** — `NO_TEMPORAL_FIELD` (this section) |
| Medina | 19 | 0 | 19 | **exhausted** — org confirmed Ohio from CONTENTS (Hinckley, Granger, Montville, Litchfield, Brunswick Hills, Wadsworth townships). 348 items: utilities, parcels, zoning, floodplain, parks, recycling. No permit or planning-case ledger; the nearest, "Medina Board of Revision Cases", is property-tax valuation appeals. |
| Butler | 15 | 0 | 15 | **exhausted** — see below |
| Warren | 15 | 0 | 15 | **exhausted** — see below |

**Butler + Warren, with receipts.** Plain `"Butler County" AND Ohio` / `"Warren County" AND Ohio`
searches returned 177 and 97 results dominated by cross-state noise (Indiana DNR, Virginia Tech
student orgs, Miami University) — the standing search-lies rule. Two real first-party owners
surfaced:

- **`comgisservice` = the City of Monroe, Ohio** (confirmed from contents: it publishes "Monroe
  Parcels in Butler County" *and* "Monroe Parcels in Warren County" — the city straddles the line).
  Its 50 items are reference cartography plus `Subdivisions`, `Monroe Planning and Zoning` and
  `City of Monroe Annexation Records`. Monroe's population is ~15k, so the achievable page lift is
  negligible; logged, not wired.
- **OKI Regional Council of Governments** `AeX7yhXqx2UBQyL7` — the Cincinnati-area MPO covering
  Butler, Warren, Hamilton and Clermont. Its 312 items are planning studies (bike level-of-stress,
  heat islands, job hubs, watersheds, freight plan). Its one project-shaped layer,
  **`Prioritization_Projects_2026`, is REJECTED**: 62 **polylines** whose only classification is
  `NoteType`, an **opaque SmallInteger**, with `Name`/`Notes` free text, **no status column and no
  project date** (only `created_date`/`last_edited_date` edit stamps). Opaque coded vocabulary with
  nothing to map verbatim is the **San Jose `planningpermits30`** rejection class; combined with the
  missing date this is a map-markup layer, not a project register.

**🔁 REPROBE CANDIDATES, named:** **Dayton** — the only OH county with a *found, verified, correctly
configured* source. Its `_receipts` and this document carry the full config; if the edge-egress block
lifts it is a one-object re-add. Nothing else in OH is waiting on time.

---

## MISSOURI PASS (2026-08-05) — 3 sources wired, every county closed on enumeration

MO opened at **53 / 264 live (20.1%), 211 dark**. Six counties sat at 0% and held 156 of the 211 dark
pages (74%) — the same shape as Ohio: metro builds, not trim. County distribution was measured
**before** probing, per the standing rule.

### WIRED (3)

| Entry | County | Rows | Measured dark-page lift |
|---|---|---:|---:|
| `stlouis-county-mo-subdivisions` | St. Louis | 42 | **18** (native ZIP; 33 by 3-mi spatial) |
| `kcmo-development-cases` | Jackson · Clay · Platte · Cass | 2,675 in-window (23,166 total) | **14** (J+9 · Cl+2 · P+2 · Ca+1) |
| `columbia-mo-capital-projects` | Boone | 370 | **2** |

Full config reasoning, vocabularies and arithmetic in each entry's `_receipts`. Three findings worth
lifting out:

- **The 1825-day window on KCMO is load-bearing, not conventional.** Unwindowed, `STATUS` is dominated
  by `Closed` at 16,370 of 23,166 (71%) — a terminal state with no recorded *outcome*, so it supports
  neither an approved nor an operating claim. Inside 1825 days `Closed` **disappears entirely** and the
  vocabulary is 17 self-describing values summing to exactly 2,675. `Closed` is nonetheless mapped to
  `exclude`, because the window moves: a case filed 2024 and closed 2027 will be both in-window and
  Closed, and that must fail to a decision already made rather than to silence.
- **Native ZIP beat spatial on St. Louis, and the cheaper number was not chosen.** 18 exact pages via
  `PROP_ZIP` over 33 estimated pages via a 3-mi radius — the standing convention that a real ZIP column
  is exact where a radius is an estimate.
- **A fourth vendor-named folder that is not a source.** St. Louis County's own `Accela` folder holds
  only `Accela_Parcels`. The tally is now Summit `tyler` (empty), Allegheny `Accela` (empty), Dayton
  `Accela` (full — housing code enforcement), St. Louis `Accela` (full — parcels). **Content decides.**

### GO-LIVE MEASURED (2026-08-05, post-deploy, both tables)

| | before | after |
|---|---|---|
| MO live / dark | 53 / 211 (20.08%) | **83 / 181 (31.44%)** |
| national | 4,604 (36.19%) | **4,636 / 12,722 (36.44%)** |

**+30 MO pages.** Per-county: St. Louis 0 → **16** · Jackson 32 → **39** · Boone 4 → **6** ·
Clay 11 → **13** · Platte 6 → **8** · Cass 0 → **1**.

**Identical in both tables, 0 invariant violations:** `stlouis-county-mo-subdivisions` 39 records /
16 ZIPs, `kcmo-development-cases` 1,074 / 13, `columbia-mo-capital-projects` 882 / 3 — the same counts
in `development_reports` and `app_projects`, with **0 records missing `record_url`** and **0 point
records missing coordinates**.

**Bidirectional gate proof, live receipts:** `stlouis-county-mo-subdivisions` rides **MO/St. Louis
only** (16 ZIPs); `kcmo-development-cases` rides **only** Jackson 8 / Clay 2 / Platte 2 / Cass 1 — its
four declared counties and nothing else; `columbia-mo-capital-projects` rides **MO/Boone only** (3).

⚠️ **THE NEW-HOST DEPLOY VERIFICATION PASSED — and it was read the right way.** `mapd.kcmo.org` had
never been fetched by the engine. Per governance §0 the first post-deploy re-cache was read from
`arcgis_reports[]`, not from `counts`: `kcmo-development-cases f=838 e=664` on ZIP 64108, alongside
`stlouis-county-mo-subdivisions f=8 e=8` and `columbia-mo-capital-projects f=283 e=283`. Unlike
Dayton, this new host is reachable from the Deno edge runtime. **The first probe fired ~1 minute after
the deploy queued and returned an EMPTY `arcgis_reports` — a pre-deploy response.** Re-probed after
the deploy completed; that is the trap §0 exists for, and it was caught by waiting rather than by
reading a zero as a verdict.

**Measured vs predicted:** St. Louis 16 against a predicted 18 (two of the layer's 18 ZIPs are not
modelled as St. Louis County pages), KCMO 13 against 14, Columbia 3 against 2. Close enough to
confirm the pre-wire method, and the measured number is the one that counts.

### REJECTED, with receipts

| County | Candidate | Verdict |
|---|---|---|
| St. Louis | `AGS_ZoningPetitions` (3,945 rows) | `NO_TEMPORAL_FIELD` — **0 of 3,945** dated, `max(last_edited_date)` null. Also opaque *and* dirty: 62% blank, petition numbers (`32-15`, `44-25`) leaking into the procedure column |
| St. Louis | `Active_Construction` Points/Lines | `NO_TEMPORAL_FIELD` — no date field in the schema. (Both 404'd on `/0`: `preserveLayerIds: true`, real ids **101**/**100**, and the 404s arrived as **HTTP 200 carrying an error object**) |
| St. Louis | `PlanningLocationBasedProto` | `WRONG_RECORD_CLASS` — marijuana/tobacco/liquor/childcare **licences** |
| St. Louis **city** | `rdx.stldata.org` | **UNREACHABLE** — re-probed, TLS handshake blackhole. See its own corrected entry |
| Jackson | KCMO BLDS `ntw8-aacc` | **STALE, re-probed and unmoved** — `max(:updated_at)` = `2025-05-09T20:22:20.907Z`, byte-identical to the 2026-07-17 record over 681,036 rows. Three further months, no movement. Stays on the reprobe list |
| Jackson | `BW_NewCommercial_Permits` | Real but **1 page** of lift (797 rows, only **5 distinct ZIPs**), stale 14 months, and `BW_` + 100 `USER_bldg_type_*` columns mark it a one-off study extract. Recorded, not wired |
| St. Charles | `Conditional Use Permit` (707) | **Free-text prose statuses** — `CC_DECISIO` has ~300 distinct strings (`APPROVAL 05/31/00; BILL#1629; ORD #00`, `DENIAL 8/08/05`, `WITHDRAWN 12-31-97`). Nothing to map verbatim — the **Douglas County NV** class |
| St. Charles | `Board of Zoning Adjustment` (1,110) | Opaque, dirty `VOTE`: `D-OT`, `D-OVERTU`, `D/G`, `G G`, `G/D`, `SeeComme`. Undecodable without a legend — the **San Jose `planningpermits30`** class |
| St. Charles | `Zoning Application` (735), `PUD` (47) | `NO_TEMPORAL_FIELD` — no date field |
| St. Charles | `gis.sccmo.org` | **Cloudflare 403 challenge** on the production host. (`gis-dev.sccmo.org` answers 200 and carries the same service — noted, but the layers there were rejected on content anyway) |
| Greene | Springfield org `aOss8CrQf3pARS5q` | `candidates_exhausted` — entity confirmed by name; only redevelopment-area polygons (Ch. 99 / Ch. 353), comprehensive-plan goal layers and `Springfield Subdivisions`. No permit or case ledger |
| Boone | Columbia org (68 services) | Only the CIP register (wired). No permit or case ledger — the rest is parks, trails, canopy, outages, water |
| Franklin · Jefferson | — | `candidates_exhausted` — no first-party org found. Content-scoped searches returned only cross-state noise (Indiana DNR, Virginia Tech, BLM national) and personal accounts with no `orgId` |

**Cross-state trap avoided:** `wcgis` resolves to **Westchester County GIS (NY)**, not Warren County —
recorded during the OH pass and re-confirmed here. Every MO org was verified by returned `name`, and
St. Louis County MO was further confirmed from **contents** ("St. Louis City Boundary Map", "Promise
Zone Developments") against the St. Louis County **Minnesota** namesake.

**Generic-portal control, worth reusing:** five of six urlKey guesses returned byte-identical
**12,477-byte** responses (the anonymous ArcGIS portal); only the real org differed at 18,684 bytes.
Response size is a cheap discriminator for "this subdomain is not an org".

---

## ILLINOIS PASS (2026-08-05) — 3 sources wired, every county closed on enumeration

IL opened at **139 / 474 live (29.3%), 335 dark** — the largest remaining block. County distribution was
measured **before** probing. Shape matched the OH/MO pattern: seven counties at 0% holding 176 dark
pages, plus a **suburban Cook seam of 85** left over after `chicago-building-permits` covers the city.

**⚠️ CHECK THE REGISTRY BEFORE PROBING.** Two IL entries already existed — `chicago-building-permits`
(Cook/DuPage/Lake) and `naperville-building-permits` (DuPage/Will). Discovery independently
"found" Naperville's two permit tables and measured their lift as ~1 page, because its four main ZIPs
(60540 · 60563 · 60564 · 60565) were **already live at 484 / 480 / 333 / 204 records** from the
existing entry. A registry grep is a two-second step that would have skipped that whole branch.

### WIRED (3)

| Entry | County | Rows | Measured dark-page lift |
|---|---|---:|---:|
| `cook-county-il-highway-construction-program` | Cook | 70 | **78 of 85** |
| `lake-county-il-construction-program` | Lake | 39 | **23 of 31** |
| `champaign-il-special-use-permits` | Champaign | 54 | **9 of 33** |

Three findings worth lifting out of the `_receipts`:

- **A season string is not a date, but an edit-stamp date can be.** Cook DOTH's obvious timing field
  `start` is `Spring 2026` / `Fall 2025` — 70/70 populated and unparseable, the `Program_Year` class.
  The layer nonetheless carries `CreationDate`, a real `esriFieldTypeDate` populated **70 of 70** and
  spanning **2026-04-14 → 2026-06-25**, entirely inside the program year the service is named for.
  That is an honest "entered the 2026 program" date and the UDOT `created_dt` precedent.
  **`NO_TEMPORAL_FIELD` means there are NO dates — not that the best-named field is unusable.**
- **`Conforming` is a compliance state, not a lifecycle state.** Champaign's SUP status is exactly
  `Conforming` / `Expired`. Conforming → **operating** (the permitted use is in effect on the ground),
  not `approved`, which would imply a recent decision. Expired → exclude.
- **Same service, adjacent layer, opposite verdict.** Champaign layer 19 `Zoning - Planned
  Developments` has the same 54-row scale, a Status column and a FolderLink — and its only dates are
  `created_date` / `last_edited_date`, GIS edit stamps. Layer 20 was wired because it carries
  `Effective_`, `Site_Visit` and `Expiration`: dates about the permit, not about the GIS record.

### REJECTED, with receipts

| County | Candidate | Verdict |
|---|---|---|
| Madison | `MadisonCounty_DevelopmentChange_1995_2025` | `NO_TEMPORAL_FIELD` — 324 polygons whose entire schema is `LOCALE`, `LOCALE2`, `TYPE`. A 30-year land-use change study, not a filing register |
| Winnebago | Rockford `CIP Web Map` | `NO_TEMPORAL_FIELD` — 90 points, fields are `name`/`TabName`/`description`/`pic_url`/`shortlist_id`/`tab_id`: an Esri **Shortlist app** data layer with no date of any kind. ⚠️ **Corrects the prior "Rockford org live but 0 permit services"** — a CIP Feature Service *does* exist; it is simply not wireable. Full org enumerated (100 items): wards, hydrants, snow routes, fire stations, neighbourhood associations |
| Kane | `Kane 2020 Transportation Plan Projects` | Integer `COMP_YE` year only (the `Program_Year` class), CSV-join field names, item stale 2023-09-05 |
| McHenry | `Woodstock_OpenGov_Permit` | **1 row**, schema `TOWNSHIP` + edit stamps — a boundary polygon. The name promises a permit register and delivers none |
| Champaign | layer 19 `Zoning - Planned Developments` | `NO_TEMPORAL_FIELD` — GIS edit stamps only |
| Lake | layer 1 `Construction Project Lines` | Companion half of the wired points layer (15 rows). Deliberately **not** wired: emitting the same project under two `source_registry_id`s is the houston-plat class, which exact-identity dedup cannot catch |
| DuPage | county org | Only `Adopted_Highways_and_Trails` / `DuPage_Highways` reference layers |
| Will | — | `willcounty` resolves to a generic **"Hub Community"**, not the county's org |
| Kane | Aurora org (217 services) | `AFD_FirePrev_Permits_Dates` — fire-prevention inspections, `WRONG_RECORD_CLASS` |
| Kendall | Oswego / Yorkville | `Oswego Economic Development`, `2024_Zoning_Map` — web maps and reference zoning |
| LaSalle | — | 1 page; no first-party org found |

**Cross-state trap caught:** a search for Kane County transportation projects returned
`bdavis1@utah.gov_uplan :: Kane County Projects` — **Kane County UTAH**. Lake County was the flagged
risk (it exists in IL, IN, OH, FL, CA and MN); its org returns the name *"Lake County Illinois GIS"*
and its contents are Lake County Illinois routes, so entity was confirmed by name **and** contents.

**Coverage ceilings, stated plainly:** Cook and Lake are **county highway programs** — Cook's 130+
suburbs and Lake's municipalities run their own work and are not in these layers. Champaign is the
**city** only; Urbana, Rantoul, Savoy and unincorporated Champaign County are not.

### ILLINOIS GO-LIVE MEASURED (2026-08-05, post-deploy, both tables)

| | before | after |
|---|---|---|
| IL live / dark | 139 / 335 (29.32%) | **255 / 219 (53.80%)** |
| national | 4,636 (36.44%) | **4,752 / 12,722 (37.35%)** |

**+116 pages** — the largest single-state gain in the run. Per-county: **Cook 131 → 211** (dark 85 → 5) ·
**Lake 0 → 27** (dark 31 → 4) · **Champaign 0 → 9** (dark 33 → 24). All three beat or matched their
pre-wire estimates (78/23/9 predicted; 80/27/9 delivered).

Deploy verification read from `arcgis_reports[]`, not counts:
`cook-county-il-highway-construction-program f=1 e=1` (60453) ·
`lake-county-il-construction-program f=7 e=7` (60085) ·
`champaign-il-special-use-permits f=48 e=36` (61820).

**Gate proof, live receipts:** Cook rides **IL/Cook only** (81 ZIPs) · Champaign **IL/Champaign only**
(9) · Lake **IL/Lake only** (27). **0 records missing `record_url`** across all three.

### ⚠️ DEFECT FOUND AT VERIFICATION — the arcgis connector does not flatten `esriGeometryMultipoint`

`lake-county-il-construction-program` writes **77 records across 27 ZIPs in `development_reports` and
ZERO into `app_projects`**. Cook (polyline) and Champaign (polygon) materialized normally; Lake did
not. Cause, read from the shipped code: `featurePoint()` in `sources/arcgis.ts` resolves a pin from
`g.x/g.y`, then the server `centroid`, then polygon `rings`, then polyline `paths` — **there is no
branch for `g.points`**, the multipoint geometry array. Lake's layer 0 is `esriGeometryMultipoint`, so
every record falls through to no coordinate, is correctly labelled `scope: "area"`, and is anchored at
the report centroid (the established, correct behaviour for area items). `app_projects` carries only
point-scope records, so the rail is empty for Lake.

**The pages are genuinely live and nothing is fabricated** — 77 real, dated, sourced records render in
the list on 27 Lake pages. What Lake does not get is per-project map pins or a rail entry.

⚠️ **AND THE INVARIANT CHECK PASSED VACUOUSLY.** The standard check is "0 point-scope records missing
coordinates". Lake returned **0** — because it has *no point-scope records at all*. A count of
violations among a class that is empty is not evidence the class is healthy. **Always report the scope
DISTRIBUTION alongside the violation count**, which is what surfaced this. Same family as the
`app_changes` vs `app_community_meta` mistake: an instrument must prove it ran over something.

**This is a connector code change (one branch in `featurePoint()`), which is outside the
registry-only autonomy grant — flagged, not made.** Fixing it would convert Lake's 77 area records
into pinned point records and populate the rail; the expected shape is a mean of each feature's
`points` array, exactly as `rings` already degrades to a mean vertex.

## ✅ MULTIPOINT GEOMETRY FIX — `lake-county-il-construction-program` now pins (2026-08-05)

**The defect.** `featurePoint()` in `sources/arcgis.ts` resolved a pin from point geometry,
the server's `centroid`, polygon `rings` and polyline `paths` — but **not
`esriGeometryMultipoint`**. A multipoint layer therefore produced records with **no
coordinates**, which fall through to `scope: "area"`, anchor at the report centroid, and are
**dropped by the point-scope-only `app_projects` materializer**.

Found live the day Illinois closed: Lake had **77 records across 27 ZIPs in
`development_reports` and ZERO in `app_projects`**, while the polyline (Cook) and polygon
(Champaign) entries wired the same day materialized normally. Nothing was fabricated and the
records still rendered in the list — but **27 Lake pages served dated records with no pins**.

**The fix.** One branch, last in the chain: the **mean of the feature's `points` vertices** —
the same degradation the polygon branch already uses when a ring encloses zero area. A
multipoint feature has no interior and no length, so there is no centroid or midpoint to
derive; the mean IS the honest representative point. An empty `points` array still yields
`null` — never a fabricated pin. Because the branch sits after `x/y`, `centroid`, `rings` and
`paths`, **no existing source can change behavior** (asserted by branch-order unit tests).

**PRE-DEPLOY AUDIT — Lake was the ONLY multipoint entry.** Scope distribution by
`source_registry_id` cache-wide: Lake 0 point / 77 area (100%). The other high-area entries
were probed live and all return `geometryType: esriGeometryPoint` —
`butler-county-ks-permits` (86.8% area), `pierce-county-pals-permits` (82.7%),
`clark-county-active-dev-permits` (25.1%); their registry entries carry no lat/lng columns, so
they **geocode**, and their area records are geocode failures. A different cause, correctly
labelled. **Nothing had been degrading silently elsewhere.**

**Verified post-deploy** (deploy run 30965128296, `6bfa082b`, green 01:01:49Z; all 31 Lake rows
`refreshed_at` 01:04Z, i.e. after the deploy — the §0 ordering trap avoided):

| measure | before | after |
|---|---|---|
| Lake records checked | 77 | **80** |
| `scope: "point"` | 0 | **80** |
| `scope: "area"` | 77 | **0** |
| pinned at report centroid | 77 | **0 of 80** |
| pinned at own point | 0 | **80 of 80** |
| missing coordinates | — | **0 of 80** |
| missing `record_url` | — | **0 of 80** |
| `app_projects` rows | **0** | **80 across 28 ZIPs** |

The **centroid-vs-own-point control is what proves it is a real fix and not a relabel**: under
the old code every record carried its report's `home_lat`/`home_lng`. Now 0 of 80 equal the
report centroid, and the pins span lat 42.1638–42.4940 / lng −88.1704 to −87.8273 — which is
Lake County IL (Waukegan, Gurnee, Barrington). Counting "records with a non-null lat" would
have passed **both before and after** and proven nothing.

### ⚠️ STANDING ANSWER — the `pg_net` worker can STALL, and a stall is indistinguishable from a dead host

Mid-session the queue held at **256 requests with `min_id` frozen at 9817** across two
observation windows; `max(id)` in `net._http_response` was 9816, so **nothing was being
collected at all**. Every probe fired in that window would have read as "no response" — i.e.
as an unreachable host — and any `EDGE_EGRESS_BLOCKED` / `UNREACHABLE` verdict recorded from
it would have been fabricated from an instrument failure.

- **The signal is `min(id)` in `net.http_request_queue` not moving**, not the queue depth (a
  deep queue that is draining is healthy — 50 engine calls at a 90 s timeout legitimately
  take minutes).
- **The remedy is `select net.worker_restart();`** — it took the queue 256 → 56 within 60 s.
- **Always pair a queue read with the control** `select max(id) from net._http_response` before
  concluding a host is unreachable. A missing response id is not a host verdict.


## MICHIGAN PASS (2026-08-05) — `mdot-stip-projects` wired; county-level candidates enumerated

**Shape first (the standing rule: measure the county distribution before probing).** MI is
**360 modeled ZIP pages, 50 live, 310 dark**. The registry grep — now the standard opening
move — showed 5 pre-existing MI entries, ALL city/township scoped: `detroit-building-permits`,
`detroit-trades-permits`, `detroit-demolition-permits` (Wayne), `ann-arbor-energov-permits`
(Washtenaw), `independence-twp-construction-permits` (Oakland). No county-level and no
statewide source existed.

| county | ZIP pages | live | dark |
|---|---|---|---|
| Oakland | 87 | 9 | **78** |
| Wayne | 76 | 32 | 44 |
| Macomb | 40 | 0 | 40 |
| Kent | 37 | 0 | 37 |
| Genesee | 26 | 0 | 26 |
| Ingham | 24 | 0 | 24 |
| Ottawa | 19 | 0 | 19 |
| Monroe | 17 | 0 | 17 |
| Livingston | 13 | 0 | 13 |
| Washtenaw | 20 | 9 | 11 |
| Shiawassee | 1 | 0 | 1 |

⚠️ **The state-level framing was again a hypothesis, not a brief.** "310 dark" reads as a
uniform gap; the measurement says Oakland alone is a quarter of it, and 8 of 11 counties have
**zero** wired source rather than partial coverage.

### WIRED — `mdot-stip-projects` (statewide MI)

See the registry entry's `_receipts` for the full evidence. Headline: MDOT's own
`Planning/MdotStip` layer 2 'STIP All Projects (Points)', 3,742 point rows, both vocabularies
complete and each summing exactly to 3,742, `PHASE_SCHD_OBLG_DATE` 3,742/3,742 non-null,
FY2026–FY2029 (current program), all 83 MI counties present, all 11 modeled counties
represented (1,866 rows). Only the point union is wired — layers 1/3/4 are subsets or the same
projects as segments.

### REJECTED, with receipts

- 🚫 **Oakland County's own GIS — `WRONG_RECORD_CLASS`.** Real host recovered as
  `gisservices.oakgov.com` (the guesses `gisrest.oakgov.com` and `gis.oakgov.com` are DNS-dead
  and 404). Its `Enterprise` folder was enumerated in full: 13 MapServices, and the only
  development-sounding layer, `EnterpriseOpenPlanningMapService/2 'Development Authority'`,
  is by **its own description** *"The DevelopmentAuthority polygon feature class identifies
  certain types of entities … Downtown Development Authorities (DDA), Tax Increment Finance
  Authorities (TIFA)"* — **district boundaries, not filings.** The rest are `Current Land Use`,
  `Composite Master Plan` and administrative districts. No per-record permit layer exists.
- 🚫 **Ottawa County — `candidates_exhausted` on enumeration.** Real host `gis.miottawa.org`
  (the `data-miottawa.opendata.arcgis.com` guess 404s "Domain record(s) not found"). Both
  service folders enumerated in full; the only permit-adjacent services are
  `BuildingFootprints`, `Buildings`, `CompleteBuildings` and `MasterPlanZoning` — **0 permit
  services**.
- 🚫 **Grand Rapids / Kent — `STALE`.** The city's AGO org is real (`L81TiOwAPO1ZvU9b`,
  confirmed via `portals/self`, not guessed) and holds 2,008 items. Its only per-record
  construction layer, `CGR_Construction_Projects/FeatureServer/0` (4,488 polygon rows), is
  **frozen**: max `FiscalYear` **2023**, max `ProjectedStartDate` **2022-07-01**, max `EDATE`
  **2017-10-05**. It is also thinly dated — `ProjectedStartDate` non-null on only
  **1,441/4,488 (32%)** and `EDATE` on **172/4,488** — the Dayton 71/264 class. Stale is the
  governing disqualifier; the dating would have been a second flag. `Eng_RoadConstruction`
  (1,114 rows) carries the same schema with shapefile-truncated field names — an older export
  of the same data, not an independent source. The remaining permit-named services in that org
  are **aggregates** (`EPA_4_1_(A) Number of New Dwelling Units Permitted`,
  `Multi_Family_New_Construction_Stats_2011_to_2018_YTD`) or **districts/zoning**
  (`Zoning_All_Types`, `Downtown_Development_Authority_Boundary`,
  `Development_Opportunity_Parcels`). → nightly reprobe list.
- 🚫 **Michigan statewide, non-DOT.** The ArcGIS Hub datasets API over MI returns exactly one
  state permit dataset, EGLE `Groundwater Sanitary Discharge Permits` — an environmental
  authorization for an existing facility, i.e. the `facilities` class, not a development
  filing.

### Method notes added this pass

- **URL-guessing county GIS hosts is not discovery.** All 8 first-pass host guesses failed
  (3 DNS-dead, 4 404, 1 "Invalid URL"); every real host in this pass — `gisservices.oakgov.com`,
  `gis.miottawa.org`, `mdotgis.state.mi.us`, `maps.grcity.us`, `services2.arcgis.com/L81Ti…` —
  was recovered from **item URLs inside AGO search results**, never typed from a pattern.
- **A username suffix is a derived org key, not a guess.** `akaka@grand_rapids.mi.us_grandrapids`
  yields `grandrapids.maps.arcgis.com`, whose `portals/self` returned the real org id. That is
  materially different from typing `<city>.maps.arcgis.com` and reading the generic anonymous
  portal — the standing trap. `lansing.maps.arcgis.com` did exactly that and returned nothing.


## ELEVEN ZERO-COVERAGE STATES — STATEWIDE DOT DISCOVERY PASS (2026-08-05)

Scope: the 11 states with **zero** live pages and no registry coverage of any kind — 2,159 pages
where a statewide DOT wire is the ENTIRE play. **Discovery is complete for all 11; NOTHING IS
WIRED YET** (the wiring, deploy and go-live measurement are the next step, deliberately not
rushed). Every finding below is a live probe receipt.

### Verdicts

| state | pages | verdict | source / reason |
|---|---|---|---|
| **NJ** | 359 | ✅ **WIREABLE** | `NJDOTGIS` `Tran_STIP_24_33`, 264 polyline |
| **ME** | 273 | ✅ **WIREABLE** | `MaineDOT_OpenData` Public Projects Points, 1,109 **multipoint** |
| **IA** | 225 | ✅ **WIREABLE** | `IowaDOT_GIS` PSS Public Bid Point, 362 point |
| **VT** | 212 | ✅ **WIREABLE** | `maps.vtrans.vermont.gov` Project Point Locations, 1,037 point |
| **RI** | 81 | 🟡 **WIREABLE, multi-entry** | `risegis.ri.gov` RI STIP FFY18-27, **15 program-split layers** |
| **AK** | 101 | 🚫 `NO_TEMPORAL_FIELD` | `AKDOT_GIS` STIP 24-27 Final: 2,282 points, real `Status`, but **ZERO date-typed fields** |
| **WV** | 212 | 🚫 `candidates_exhausted` | `owner:WVDOT_Publisher` enumerated — 64 items, **0** project/STIP services |
| **NH** | 247 | 🚫 no first-party source | `owner:NHDOT` → **0 items** (no such org); `NHDOT_Projects` is owned by a personal account |
| **OK** | 197 | 🚫 no source found | 2 query shapes → 0 ODOT project services |
| **ND** | 155 | ✅ **OVERTURNED 2026-08-28 — WIRED** | `nddot-special-road-fund-projects`. The rejection was a SEARCH artifact: `nddot.maps.arcgis.com` IS a real org (`EDijJFsQQwgz8X53`). See "NORTH DAKOTA WIRE PASS" below. |
| **HI** | 97 | 🚫 no source found | 13 items, 0 project services |

**Wireable total: 1,150 pages (NJ+ME+IA+VT) + RI 81.** Rejected: 1,009 pages across 6 states.

> ⚠️ **THREE ROWS OF THIS TABLE ARE SUPERSEDED — 2026-08-06 seven-zero-state pass.**
> **AK ✅ WIRED** (`akdot-stip-24-27`) and **HI ✅ WIRED** (`hdot-active-design-projects`): both
> rejections were overturned. AK's was wrong on the RULE (`file_date` is optional — five wired
> entries omit it), HI's was wrong on the FACT (a live first-party org and layer exist; the
> "13 items, 0 project services" enumeration missed them). **RI stays rejected but for a
> different reason** — `NO_LIFECYCLE_VOCABULARY` (§0w), not `NO_TEMPORAL_FIELD`; see the
> re-derivation appended to the RHODE ISLAND section below. OK/ND/NH/WV re-probed and all four
> confirmed. Full pass: "SEVEN-ZERO-STATE PASS" below.

### Per-source evidence

**NJ — `Statewide_Transportation_Improvement_Program_STIP_Project_Locations/0`** (services.arcgis.com,
owner `NJDOTGIS`). Layer 0 = `Tran_STIP_24_33`; the service's own description opens *"Federal
legislation requires that each state develop one multimoda[l]…"* — it is the STIP. 264 rows,
polyline (rides `featurePoint`). Dates: `PROJ_RECD` **246/264 non-null**, max **2023-08-03**;
`DESCRIPTION_UPDATE` max 2023-03-24; `AWARD_DATE` **entirely null**; `UPDATED_DATE` max 2012-10-26
(a decoy — do not pick it). ⚠️ **No usable status**: `CMSSTATUS` is BLANK on **253 of 264**
(blank 253 + "N/A" 8 + "Determination Required" 3 = 264 exact) → needs `status_const`, bucketed
`proposed` per the MDOT `Programmed` precedent. The program is current (FY_2024…FY_2033 funding
columns) even though the date columns lag.

**ME — `MaineDOT_OpenData/MapServer/4` "Public Projects Points"** (gis.maine.gov, owner
`MaineDOT_OpenData`). 1,109 rows, **`esriGeometryMultipoint`** — ⚠️ **this source is only
wireable because of the multipoint fix shipped earlier today**; before it, Maine would have wired
and produced records with NO coordinates, exactly the Lake County IL failure.
⚠️ **Use `reporting_status`, NOT `proj_status_code`.** `proj_status_code` is **opaque numeric
codes** with **no coded-value domain** ("10" 647, "20" 311, "01" 53, "54" 41, "60" 37, "63" 15,
"50" 5 = 1,109 exact) — the San Jose "30" fail-closed class. `reporting_status` on the SAME layer
is **self-describing** and also sums exactly: "2 - Design/Permitting Phase" 503 · "4 - Construction
Complete" 414 · "1 - Awaiting Kick-Off" 117 · "3 - Construction Phase" 75 = **1,109**.
**Never let an opaque field decide when a self-describing one exists on the same layer.**
Dates are thin — best fields are `ko_actual` **503/1,109** and `conbegin_forecast` **501/1,109**
(others: `ko_forecast` 117, `conbegin_actual` 73, `concomp_forecast` 72), so **a majority of rows
are undated**; wire with a window that requires a date and **state the ceiling** (~503 of 1,109).
Layer 5 is the same projects as lines (1,138) — wire points only.

**IA — `Project_Scheduling_Public_Bid_Point_View/0` "PSS Public Bid Point"** (services.arcgis.com,
owner `IowaDOT_GIS`). 362 rows, point, native `COUNTY_NAME`. `STATUS` is a clean 4-value
vocabulary summing EXACTLY: Awarded 206 · Completed 120 · Active 35 · New 1 = **362**.
`CONTRACT_AWARDED` **322/362 non-null**. ⚠️ **The obvious candidate is the WRONG one**: Iowa's
"Five Year Program Projects" (668 rows) is the named STIP equivalent but has **no date-typed
column at all** — only integer `Year2` — i.e. `NO_TEMPORAL_FIELD`, the Toledo class. The Bid Point
layer is smaller but dated and statused. **STALE-but-dated**: content dates stop at
`CONTRACT_AWARDED` 2023-10-02 / `CONSTRUCTION_ACTUAL_START` 2022-08-01 while the edit stamp
`REST_UPDATED` is 2026-01-28 → wire it, state the span, set a reprobe condition.

**VT — `Master/AMP/FeatureServer/10` "Project Point Locations"** (maps.vtrans.vermont.gov).
1,037 rows, point, richest schema of the group (7 date fields, `County`, `Town`).
**FRESH — `PublishDate` max 2026-08-02, three days before this pass**; construction starts run to
2033. ⚠️ Status is sparse: `ProjectStatus` null 636 + ACTIVE 350 + ON HOLD 50 + CANCELLED 1 =
1,037 exact (**39% statused**), and `ConstructionStatus` is WORSE (null 954 = 92%). `County`
populated 795/1,037. So `ProjectStatus` is the field, with a stated ceiling of ~401 emitting rows.
Layer 9 (segments, 588) is the same projects — wire points only.

**RI — `STIPMap_1827_Amend26`** (risegis.ri.gov, owner `DOA_C.DelageBaza` — RI Dept of
Administration administers the RI STIP, so first-party). ⚠️ **Slow host**: pg_net **timed out at
30 s** (29.7 s in the HTTP response phase) and succeeded at **90 s** — a timeout here is NOT a dead
host, and the §0 edge-runtime question is wide open for it. Structure is the blocker: the STIP is
**split across 15 program-specific layers** (Bridge / Pavement / Drainage / Traffic Safety / TAP /
Transit Capital, each × points and lines) rather than one union — so RI is several registry entries
with a subset-identity proof per pair, not one wire. Smallest prize (81 pages); deferred.

### Method notes

- **The generic query out-performed the per-state queries.** `q=STIP transportation improvement
  program` surfaced first-party DOT STIP layers that the targeted `"<State> DOT projects"` searches
  missed — including NJ's real STIP (the per-state search had only found a stale
  `ConstructionMap_2019`) and AK's. It also surfaced leads for LATER states: **NCDOT**
  (`gis11.services.ncdot.gov` NCDOT_STIP), **WisDOT** (`dotmaps.wi.gov` STIP Projects 4-Year),
  **TDOT** (`spatial.tdot.tn.gov` Tennessee STIP Projects), **MDT Montana**. NC/WI/TN are all in
  the "coverage but no statewide entry" list.
- **Third-party copies are not first-party.** NJ, ME, NH and ND all surfaced project layers owned
  by consultants, universities or personal accounts (`ljmarxen_rutgers`, `hk1071`,
  `ulteiginnovation`, `pjacques@vhb.com_VHB`). Only the DOT-owned service counts.
- **A named "STIP" layer is not automatically the right one** — Iowa's is dateless while its
  humbler Bid Point layer is fully dated and statused. Check the fields, not the title.

## 🚫 RHODE ISLAND — REJECTED (2026-08-05): `NO_TEMPORAL_FIELD`, all 15 layers enumerated

**RI is the last of the eleven zero-coverage states, and it closes the pass.**

Source examined: **`risegis.ri.gov/hosting/rest/services/RIDOA/STIPMap_1827_Amend26/MapServer`**
— the RI STIP FFY 18-27 (Amendment #26), owner `DOA_C.DelageBaza`. **First-party**: the RI
Department of Administration administers the state STIP, so provenance was never the issue.

### The structural question turned out to be MOOT — state that plainly

The open design question was whether the 15 program-split layers are **disjoint programs**
(→ separate registry entries, fine) or **a union and its parts** (→ wire the union only and prove
the subset by identity). The enumeration answers it: every layer carries the SAME schema keyed on
**`TIPID`** + **`TIPprogram`**, i.e. they are **disjoint program partitions** of one master TIP
table — Bridge Capital, Pavement Capital, Drainage Capital, Traffic Safety Capital, TAP, Transit,
Maintenance Capital & Operations, Truck Toll Facilities — each published as Points and/or Lines.
So they would have been separate entries.

**But it does not matter, because the source is disqualified before that decision is reached.**
Do not re-open the 15-layer question: it is downstream of a test the source already fails.

### The disqualifier — measured across ALL 15 layers, not a sample

| layers | geometry | date-typed fields |
|---|---|---|
| 0–6 (Truck Toll, TAP-Pts, Transit-Pts, Maintenance, Drainage, Bridge, Traffic Safety-Pts) | point | **0** |
| 7–13 (Transit-Lines, SRTS Details, TAP-Lines, Bridge-Line, Traffic Safety-Lines, Drainage-Line, Pavement) | polyline | **0** |
| 14 (Drainage Capital) | polygon | **0** |

**Zero `esriFieldTypeDate` / `esriFieldTypeDateOnly` fields in any of the 15.** The only temporal
signal is the funding columns **`FY2018` … `FY2027`** — per-fiscal-year dollar amounts, which is
the same class as Iowa's integer `Year2` and Toledo's `Program_Year`: **a programme year is not a
date.** A source where no record can be dated cannot be windowed, cannot age out, and cannot be
reprobed for staleness — permanently unfalsifiable.

**Consistent with the AK ruling in the same pass**: Alaska's STIP has 2,282 points and a real
`Status` column and was still rejected on exactly this test. Rhode Island is the same verdict on
the same evidence.

### Also noted (not the governing reason)

The host is **slow but healthy** — it times out at a 30 s pg_net timeout and answers cleanly at
90 s. That was an acceptable risk given both state DOT hosts (`gis.maine.gov`,
`maps.vtrans.vermont.gov`) verified clean against the edge runtime this same session, so **the
host was never the blocker**. The programme is also FFY **2018-2027** with the only alternative
being `Old_STIP_1827_Amend3` — i.e. no newer published RI STIP map exists to prefer.

**81 pages stay on the EPA facilities floor.** → nightly reprobe list; revisit if RIDOA publishes
a STIP layer carrying real dates.

### ⚠️ RE-DERIVED 2026-08-06 — the VERDICT HOLDS, the REASON ABOVE DOES NOT. Read this half.

The section above is superseded in its reasoning and in two of its factual claims. It is kept
verbatim because the correction is the point.

**Why it had to be re-derived.** RI was rejected on `NO_TEMPORAL_FIELD` *citing Alaska as
precedent*. In the seven-zero-state pass (2026-08-06) **that precedent was overturned** — AK and HI
were both wired carrying **zero date-typed fields**, because `file_date` is optional in the
connector and five wired entries already omit it. Under §0w, a rejection whose cited precedent
falls must be re-derived rather than left standing.

**Two factual corrections to the section above:**

1. **"every layer carries the SAME schema" is false.** There are two schema families:
   layers 0-6, 10, 14 use `TIPID` / `ProjectStatus` / `Municipaliy` (sic) and — on layer 5 only —
   real `Latitude` / `Longitude` columns; layers 7-9, 11-13 use `TIP_ID` / `ProjectSta` /
   `Municipality` / `ProjectType`.
2. **"the only temporal signal is the funding columns" understates what is there.** Every one of
   the 15 layers carries a **status column**, which the original pass never looked for. Its
   `ilike '%stat%'` filter also misses `ProjectSta` — the truncated name on 6 of the 15.

**The governing reason is `NO_LIFECYCLE_VOCABULARY` (§0w), measured across all 15 layers.**
Status is 100% populated on every layer and sums **exactly** to each layer's `returnCountOnly`
(12, 17, 30, 9, 2, 719, 82, 5, 11, 47, 719, 10, 1, 188, 32) — and every value is prose restating
the funding year:

| layer | n | a verbatim value |
|---|---|---|
| 13 Pavement Capital | 188 | `This project had been included in the STIP 18-27 for funding in FY2018` (31) |
| 5 Bridge Capital | 719 | `This bridge had been included in the STIP 18-27 within Bridge Group 07, funding in FY2026` (40) |
| 0 Truck Toll Facilities | 12 | `This bridge had been included in the STIP 18-27 within Rhodeworks Toll Facilities, funding in FY2018` (12) |

Layer 5 has **153 distinct values, none a lifecycle state**. There is no proposed/approved/
operating distinction to map, so nothing can be bucketed without inventing it. That is the same
test AK's `Status` (Approved/Draft/Retired/Archived) and HI's `currentphase` (Design/Construction/
Planning/Right of Way) **passed** — so the date test was never what separated them.

**Two candidate sources closed in the re-derivation, both new:**

- **`RIDOA` folder fully enumerated (16 services).** The only STIP services are
  `STIP_1827_Amend21` and `STIPMap_1827_Amend26` — Amend26 is already the newest. Confirms the
  original "no newer STIP" note by enumeration rather than inference.
- **🚫 `RIDOT/ePermitting` — `WRONG_RECORD_CLASS`.** The prior pass never enumerated the separate
  `RIDOT` folder (9 services), and the name is the most promising string in it. Its 6 layers are
  `E-911 Address Points`, `State Maintained Roads`, `Maintenance Districts`, `Municipalities`,
  `County Boundaries`, `State Boundary` — the **basemap behind** a permitting application, not the
  permits. Its `FeatureServer` sibling exposes no layers at all.

**Verdict unchanged: 81 pages stay on the EPA facilities floor.** The reprobe trigger changes,
though — do not revisit on "RIDOA publishes dates." Revisit only if RIDOA publishes a STIP layer
whose status column carries a **project lifecycle**; dates alone would not have made this source
wireable and would not now.

## NEW YORK — NO STATEWIDE SOURCE EXISTS (2026-08-05). NY must be done county-by-county

**Shape measured first (764 pages, 233 live, 531 dark).** Registry grep: all **12** existing NY
entries are sub-state scoped — `nyc-dobnow-approved-permits` and `nyc-dob-permit-issuance` (the
five boroughs + a Nassau declaration) and `buffalo-building-permits` (Erie). No county-level and
no statewide entry existed, which under §0c makes the statewide DOT the first thing to try.

| county | pages | live | dark |
|---|---|---|---|
| Suffolk | 107 | 0 | **107** *(deferred — needs ten town wires)* |
| Westchester | 74 | 0 | **74** |
| Nassau | 70 | 2 | **68** |
| Erie | 72 | 17 | **55** |
| Monroe | 52 | 0 | **52** |
| Albany | 47 | 0 | **47** |
| Dutchess | 34 | 0 | **34** |
| Saratoga | 27 | 0 | **27** |
| Rockland | 26 | 0 | **26** |
| New York | 100 | 77 | 23 |
| Putnam | 9 | 0 | **9** |
| Kings / Queens / Richmond / Bronx | 146 | 137 | 9 |

**Non-Suffolk dark: 424.**

### 🚫 The statewide play FAILS in New York — three independent rejections

1. **`data.ny.gov` `ygg4-74a7` "Statewide Transportation Improvement Plan"** (Socrata, 2,489 rows)
   — **`NO_GEOGRAPHY` + `NO_TEMPORAL_FIELD`.** Complete column list: `region, mpo, pin, county,
   agency, title, description, fund_types_all, _2026, _2027, _2028, _2029, fa_cost, nfarollup`.
   **No point, no lat/lng, no ZIP** — `county` alone cannot be resolved to a location, and
   `_2026…_2029` are funding amounts, not dates (the RI/AK class).
2. **`data.ny.gov` `rz8t-4kmq` "Transportation Projects in Your Neighborhood"** (Socrata, 1,937
   rows) — **`NO_GEOGRAPHY`.** This one is otherwise excellent: real `contract_award_date` and
   `estimated_or_actual_completed_date` (both `calendar_date`), a real `status`
   ("Completed Project"), `type_of_work`, `public_friendly_description`. But there is **no
   geometry column of any kind**; the only spatial field is `region` ("10 LONG ISLAND"), a DOT
   administrative region. ⚠️ The prose in `project_status` DOES name counties ("…Nassau and
   Suffolk Counties"), which is exactly the trap — **parsing geography out of free text is
   guessing, and the anti-fabrication rule forbids it.**
3. **NYSGIS_GPO** (the NY State GIS Program Office AGO org, **97 items enumerated**) — the only
   project-named services are `Capital District Transportation Authority` (transit-authority
   boundaries), `Regional Economic Development Councils` (regions), and `DEM Projects` (LIDAR
   elevation extents). **Zero per-record development or permit layers.** Also
   `gis.dot.ny.gov/arcgis/rest/services` → **404**.

### The standing answer this produces

⚠️ **§0c's statewide-DOT-first move is the right OPENING, not a guarantee.** New York publishes
its STIP through **MPOs** (NYMTC, CDTC, GBNRTC …) rather than as one statewide geometry layer, so
the state-level shortcut that lit Michigan in a single wire does not exist here. **When the
statewide probe fails, say so with receipts and fall back to county-by-county** — do not keep
re-probing the state.

**NY is therefore a county-by-county state.** Next targets by dark count: Westchester 74 ·
Nassau 68 · Erie 55 (Buffalo already wired; the county is the gap) · Monroe 52 (Rochester) ·
Albany 47 · Dutchess 34 · Saratoga 27 · Rockland 26 · Putnam 9. **Suffolk 107 last** — it needs
ten town wires.

## 🚫 `NO_GEOGRAPHY` — THE CANONICAL WORKED CASE: `rz8t-4kmq` (NYSDOT, 2026-08-05)

**Keep this as the reference example, because it is the most TEMPTING version of the
disqualifier** — everything else about the source is right.

`data.ny.gov` **`rz8t-4kmq` "Transportation Projects in Your Neighborhood"**, NYSDOT, Socrata,
**1,937 rows**, first-party. It has:

- ✅ **Two real `calendar_date` fields** — `contract_award_date`, `estimated_or_actual_completed_date`
- ✅ **A real status** — `status` ("Completed Project"), plus `project_status`, `schedule_performance`
- ✅ **Rich per-record content** — `project_title`, `type_of_work`, `public_friendly_description`,
  `construction_amount`, `contract_number`, `major_pin`
- ✅ **Per-record granularity** — one row per contract

It fails on **one** thing: **there is no geometry column of any kind.** No point, no lat/lng, no
ZIP, no address. The only spatial field is `region` — `"10 LONG ISLAND"`, a DOT administrative
region covering multiple counties.

### ⚠️ The trap, stated explicitly

The free-text `project_status` prose **does** name counties — a real row reads *"…Towns of Oyster
Bay, Islip and Babylon, **Nassau and Suffolk Counties**"*. It is genuinely tempting to regex the
county out of the description and place the record.

**Do not. Parsing geography out of free text is guessing**, and it is exactly what the
anti-fabrication prime directive forbids: every rendered marker must trace to a real record's own
stated location, not to an inference drawn from prose. A county name in a sentence is not a
coordinate, and even if it were, a county is not a ZIP.

**The rule:** a source is `NO_GEOGRAPHY` when it carries no point, no lat/lng pair, no ZIP and no
geocodable street address — **regardless of how good the rest of the schema is, and regardless of
whether place names appear in prose.** Dates and statuses cannot rescue a record that cannot be
placed.

### NEW YORK — the MPO fallback and the county sweep BOTH come up empty (2026-08-05)

Following §0i, after the three statewide rejections the next question was **who New York delegates
to**. Both remaining layers of the search were run. **Neither yields a wireable source.**

**MPO layer — searched NYMTC, CDTC, GBNRTC, GTC.** Result sets: NYMTC 20 items, CDTC 8, GBNRTC 2,
GTC **0**. Exactly one TIP feature service exists in that set:
`services2.arcgis.com/dU6jdOIkCUj2UDe9/…/TIP/FeatureServer/0` "Point Projects", owner
`Putnam_County_NY`. Probed live: **11 rows**, `County` = **PUTNAM** for all 11, `mpoName` =
**MHSTCC** for all 11 (Mid-Hudson South Transportation Coordinating Committee — one sub-regional
council, not the NYMTC region). Point geometry, first-party, real per-record content.
🟡 **Recorded as a MARGINAL candidate, deliberately NOT wired**: 11 records against **9 ZIP pages**,
and its three date-ish fields are all `esriFieldTypeString` (`CreationDa` "DATE ORIGIN", `EditDate`
"DATE EDITED", `Produpdate` "PLAN YEAR" — a year, not a date), so it would need the Anaheim
string-compare treatment. A full wire cycle for 9 pages is poor value while ~415 NY pages have no
source at all. Revisit if NY's other counties open up.

**County sweep — orgs enumerated, not guessed.** Every one returned a real, non-empty result set
and **zero permit or development feature services**:

| county | dark pages | items enumerated | permit/development services |
|---|---|---|---|
| Westchester | 74 | **261** | **0** |
| Erie | 55 | **182** | **0** |
| Albany | 47 | **177** | **0** |
| Dutchess | 34 | **45** | **0** |
| Monroe | 52 | **22** | **0** |
| Nassau | 68 | **26** | **0** |

⚠️ Westchester's only permit-named layer is a **Film Permit** service — `WRONG_RECORD_CLASS`, and a
good reminder that matching the word "permit" is a lead, not a finding.

These are **negatives with stated, non-zero denominators** (§0a): 713 items enumerated across six
counties, none of them a development source.

**Where that leaves NY:** the state has no statewide source, no MPO source beyond an 11-row
Putnam layer, and no county source in its six largest dark counties. The wired coverage that
exists — NYC's five boroughs and Buffalo — is **city-published**, which is §0j's shape exactly.
Remaining NY work is therefore **city-by-city** (Yonkers, White Plains, New Rochelle, Mount
Vernon; Rochester; Albany; Syracuse — noting Syracuse was already rejected STALE 2025-08-16 in the
NEW YORK WIRE PASS), not county-by-county — a different and more granular search than any run so
far.

## 🛑 NEW YORK — CLOSED (2026-08-05): every above-floor candidate rejected. Municipal-tier wiring is its own project.

**Floor set and measured BEFORE probing** (not guessed): count the dark pages each candidate city
could plausibly reach, and reject anything under ~5 rather than wiring for the count. Measured
from `communities`:

| city | county | dark pages | verdict |
|---|---|---|---|
| **Rochester** | Monroe | **25** | 🚫 `NO_TEMPORAL_FIELD` |
| **Buffalo** | Erie | **12** | ✅ already wired — see below |
| **Albany** | Albany | **12** | 🚫 `candidates_exhausted` |
| White Plains | Westchester | 5 | 🚫 **0 items** returned |
| Yonkers | Westchester | 5 | 🚫 no city source |
| Great Neck · Schenectady | Nassau · Albany | 4 | ⬇️ below floor, not probed |
| Mount Vernon · Poughkeepsie · New Rochelle | — | 3 | ⬇️ below floor, not probed |

### The rejections

- **Rochester — `NO_TEMPORAL_FIELD`.** The city's own server is live and its `Open_Data` folder
  fully enumerated (**35 services**). ⚠️ **The prior pass's note "no permit layer; demolitions
  token-required" was incomplete** — there IS a `Planning_Projects_Open_Data` service it missed.
  Probed: **56 rows**, polygon, with `PROJECTNAME`, `PROJECTDESCRIPTION`, `WEBADDRESS`,
  `PROJECTSTATUS`, `FUNDINGSOURCE` — and **zero date-typed fields**; `PROJECTYEAR` is a
  `esriFieldTypeString` year. Same class as AK, RI, Iowa's Five Year Program and Toledo. (Even
  had it passed, 56 rows over 25 pages was marginal.)
- **Albany — `candidates_exhausted`.** 15 items enumerated, **0** city permit/development
  services: zoning, parking signs, cannabis consumption locations, election districts, a
  consultant's "South End Map", an Ulster County water inventory, and a Putnam trailway.
- **Yonkers** — 2 items, both owned by `stalin.espinal_brooklyncollege` (a student project).
  **White Plains** — **0 items**. Neither city publishes.
- **Rochester Socrata** — `data.cityofrochester.gov` returns `Domain not found`. No portal.

### ⚠️ Buffalo is already county-scoped — its 12 dark pages are a WINDOW limit, not a scope gap

`buffalo-building-permits` declares `coverage: [{state: NY, county: Erie}]` with a native `zip`
column and per-record `latitude`/`longitude`, so it already rides **all 72 Erie pages**; 17 carry
records. The 12 dark pages *named* "Buffalo" simply have no permit within `recency_days: 365`.
**Do not re-wire Buffalo or "extend its scope"** — the scope is already county-wide. Widening the
window is a change to an existing entry (gated, non-additive) and was not made.

### The honest conclusion

**NY needs municipal-tier wiring at a scale that is its own project — the same answer as Suffolk's
ten towns, and for the same reason.** The state has:

- **no statewide source** (3 rejections with receipts),
- **no MPO source** beyond an 11-row Putnam layer (below floor),
- **no county source** across its six largest dark counties (**713 items enumerated, 0 dev services**),
- **no city source** at any of the four cities above the 5-page floor.

Its 233 live pages come entirely from **NYC's five boroughs + Buffalo** — two municipal
publishers. Lighting the remaining **531** would mean wiring dozens of small municipalities at
3–5 pages each, which is a different kind of project from the county- and state-tier work that
carried UT→NY so far. **Recorded and stopped, rather than ground down for marginal counts.**

**Reprobe candidates:** Rochester (if `PROJECTYEAR` is ever replaced by a real date) · Syracuse
(STALLED 2025-08-16 per the NEW YORK WIRE PASS) · Putnam TIP (if it grows beyond 11 rows).

### NY DISPOSITION UNDER §0k: `MUNICIPAL_TIER_REQUIRED`

Restating the New York closure in the standing policy's own vocabulary, with the audit figures
§0k requires.

**Stamp: `MUNICIPAL_TIER_REQUIRED`.** Both conditions are met — closing NY needs **far more than
~5 wires**, and **every remaining wire lights well under 20 pages**.

| figure | value | basis |
|---|---|---|
| dark pages remaining | **531** (424 non-Suffolk + 107 Suffolk) | measured |
| largest surviving single-wire yield | **< 5 pages** | the four above-floor cities are all rejected; every remaining place is 3–5 pages |
| estimated wires to close non-Suffolk | **~85–140** | 424 pages ÷ 3–5 pages per municipality |
| estimated wires to close Suffolk | **10** | its ten towns, ~10.7 pages/wire |
| **total estimated wires** | **~95–150** | |

**§0k threshold is >5 wires at <20 pages each. NY is ~95–150 wires at 3–5 pages each — an order
of magnitude past it.**

**Search layers already exhausted (the §0k three-layer stop, all with non-zero denominators):**
statewide → 3 rejections · regional/MPO → 1 sub-threshold layer (Putnam, 11 rows / 9 pages) ·
county → 713 items enumerated across six counties, **0** development services. A fourth layer
(city) was run anyway because Rochester and Albany cleared the page floor; **both rejected**, which
confirms the stop rule rather than contradicting it.

**Applied §0k decisions, recorded not reported:** Putnam TIP → `SUB_THRESHOLD` (11 rows / 9 pages,
string dates) · Great Neck, Schenectady, Mount Vernon, Poughkeepsie, New Rochelle → below floor,
**not probed** · Rochester → `NO_TEMPORAL_FIELD` · Albany, White Plains, Yonkers →
`candidates_exhausted`.

⚠️ **NY is not abandoned.** It carries 233 live pages from NYC + Buffalo, and the reprobe list
stands (Rochester if `PROJECTYEAR` becomes a real date · Syracuse, stalled 2025-08-16 · Putnam TIP
if it grows). It is a scoped finding that the remainder is a **project, not a pass**.

---

## CALIFORNIA PASS (2026-08-05) — 386 dark, ONE county wire live, one reverted, seven counties `MUNICIPAL_TIER_REQUIRED`

**Baseline measured before any probe:** CA has **523 modelled ZIP pages, 137 lit, 386 dark**,
across exactly ten modelled counties. Registry grep first per §0c/§0j: four CA entries existed,
**all city- or county-scoped** — `marin-county-building-permits`, `anaheim-land-use-cases`,
`san-jose-permits`, `san-diego-approved-permits` (the City of San Diego CSV). **No statewide entry.**

### Statewide — REJECTED, and it is a real counter-example to §0c

Caltrans' DCAT catalogue was enumerated in full: **69 datasets, 0 project or programme layers.**
Every one is asset or network inventory — highway network lines, postmiles, bridges, tunnels, rest
areas, park-and-ride, transit stops and routes, airports, rail, districts, traffic counts, climate
risk. `data.ca.gov` answers "Domain not found" to the Socrata catalogue API.

⚠️ **Standing answer: statewide-DOT-first is an opening move, not a guarantee, and California is
the clean counter-example.** UDOT, TxDOT, MDOT, FDOT, MassDOT, NJDOT, MaineDOT, Iowa DOT and VTrans
all publish *projects*. Caltrans publishes *assets*. The disqualifier is
`WRONG_RECORD_CLASS`, decided on the enumerated catalogue rather than on a guessed URL.

### §0i regional fallback — FIRED, FOUND, then REJECTED on the schema

§0i says that when the statewide probe fails, ask who the state delegates to. In California that is
the MPOs, and the probe **worked as a discovery step**: MTC (Metropolitan Transportation Commission,
the nine-county Bay Area MPO) returned 110 items including the 2027 and 2025 Transportation
Improvement Program project layers and the OBAG 3 County Program layers. MTC's footprint is
**185 dark CA pages** — Alameda 51 + Contra Costa 43 + Sonoma 40 + San Mateo 31 + Santa Clara 15 +
Marin 5. It was the largest single-wire prize in the state.

**It fails on the schema, and the failure is systematic across the whole family:**

| layer | rows | date-typed fields | status field |
|---|---|---|---|
| `mtc_tip2027_projects_point` | 251 | **0 of 10 fields** | none |
| `obag3_projects_pt` | — | **0 of 6 fields** | none |
| `Project_Mode` (2025 TIP point) | — | **0** | none |

`mtc_tip2027_projects_point` carries `tip_id, Project_County, sponsor, Project_Cost, Project_Mode,
Project_Name, Project_Description, Geometry_Type, Project_Number` — a complete project record with
**no time and no stage**. `obag3_projects_pt` carries `county, id, sponsor, project, mode_`. Three
enumerated layers, three non-zero denominators, three empties → the §0k three-layer stop.
**`NO_TEMPORAL_FIELD`.** SCAG (30 items) and SANDAG (29 items) were probed too: 0 project layers.

⚠️ Worth keeping: §0i's *first successful use* still ended in a rejection. The rule earned its
place by finding the right layers quickly — the layers themselves were not wireable. A fallback
that surfaces the correct candidate and lets the schema gate kill it is working, not failing.

### WIRED — `slo-county-planning-permits` (San Luis Obispo, 29 pages, 0 lit before)

`gis.slocounty.ca.gov` → `PLN/PLN_EG_SERVICES_DATA/MapServer/79` "Prod1PointHistory", the
production EnerGov case-history point layer (`Dev1*`/`Stage1*` are the non-production twins and are
not wired). **50,969 rows**, `esriGeometryPoint`.

- **Found by enumeration, not guess:** service root → 21 folders → `PLN` → 6 map services → an
  84-layer roster. The AGO title search returned 10 items (non-zero denominator) and surfaced only
  water-well and inspection-zone layers — a weak instrument on a county that publishes properly.
- **Fresh:** `max(ApplicationDate)` = **2026-08-04**, one day before the pass; min 1988-09-27;
  populated on **50,969 of 50,969**.
- **Type vocabulary complete:** `CaseType` = **93 values summing exactly to 50,969**, proven on
  both `n DESC` and `n ASC` (the Mesa/Gilbert `$limit`-truncation defence). **49 kept (33,138
  rows)**; the 44 dropped are records-research (5,638), enforcement (2,187 + cannabis code +
  vehicle abatement), trades MEP (1,389), express/over-the-counter (1,982), septic (920 — the same
  wrong-record-class call made against Sonoma's septic layer) and procedural classes.
  `WorkClass` was measured too (209 values, also exact) and **not** used — `CaseType` is the
  coarser self-describing field.
- ⚠️ **New standing answer — a trailing space in a publisher value is safe here, but only because
  it was MEASURED.** `includeTypesClause` trims values before quoting them into the `IN` list, and
  two `CaseType` values carry a trailing space. Probed live: `IN ('Renewable Energy')` → **3,359**
  and `IN ('Express')` → **1,664**, exactly the groupBy counts of the space-carrying values, so the
  SQL Server ANSI padding semantics hold. An **internal** double space (`Renewable Energy  ASB`)
  survives the trim and stays in the `type_map` key.
- **No status column** → `status_const: "Submitted"` → proposed; approved/operating/exclude
  deliberately empty (NDOT/VTrans precedent).
- **`record_url`:** no per-record column; dataset precision on the county's Tyler EnerGov Citizen
  Self Service portal, **recovered from the county Planning & Building page's own HTML**
  (`sanluisobispocountyca-energovweb.tylerhost.net/apps/selfservice#/search`) rather than templated
  from `CaseId` (Boston/Philadelphia precedent).
- **Placeholder-coordinate check:** three consecutive sample records shared an identical
  13-decimal-place coordinate. Probed rather than assumed — a ~40 m box around that point holds
  **8 of 50,969** records, i.e. a real parcel with eight cases, not a geocoder dump point.

### REVERTED — `san-diego-county-discretionary-permits`: wired, deployed, measured, un-wired (53 dark pages)

`gis-public.sandiegocounty.gov` → `PDS/PDS_Layers/MapServer/20` "Discretionary Permits",
**50,306 rows**, `esriGeometryPoint`, found by enumerating 25 folders → a 122-layer roster.
Layer 19 "Project Review" is a **group layer** (`geometryType` null, `fields` null,
`returnCountOnly` errors 400) — enumerated and skipped, not mistaken for an empty layer.

- **Fresh:** `max(PER_OPEN_DATE)` = **2026-07-24**, populated on **50,306 of 50,306**.
- **Status vocabulary complete:** `PER_STAT` = **11 values summing exactly to 50,306** —
  DIR Approved 18,198 · Approved 11,649 · BOS Approved 7,741 · Open 6,033 · In Review 2,367 ·
  PC Approved 2,141 · Out to Applicant 1,438 · Issued 459 · ZA Approved 225 · Post-Approval 38 ·
  Public Review 17. **40,451 approved + 9,855 proposed = 50,306.**
- **Type:** `PER_TYPE_DESC` = **69 values, also exact**, every one naming a *case class*
  (Major Use Permit, Tentative Map, Rezone, Grading Permit Maj …) rather than a building use — so
  there is nothing to map to the closed `use_type` vocabulary without guessing.
  `use_type_const: "Development"` with **no `type_map`** (the Phoenix precedent: the generic member
  is written `Development`, never an off-vocabulary `"Other"`).
- **`extra_where` drops 10,822 of 50,306**: the Landscape Plan family (9,653 — submittals attached
  to already-approved projects) and the purely procedural classes (time extensions 475, resolution
  amendments 57, appeals 34, verification requests 96, initial consultations 402, planning-historical
  7, subdivision violations 9, miscellaneous 89). **39,484 kept.**
- ⚠️ **The layer HAS a `LINK` column and it is NULL on every row** — `count(LINK)` = **0** against a
  layer count of 50,306. Measured, not assumed; a column's existence is not evidence it is
  populated. Dataset precision on the county's own Accela Citizen Access portal
  (`publicservices.sandiegocounty.gov/CitizenAccess/`, probed live: HTTP 200,
  `<TITLE>Citizen Access</TITLE>`).
- The 53 dark SD pages are the unincorporated and North County ZIPs — Fallbrook 92028, Ramona
  92065, Alpine 91901, Valley Center 92082, Julian 92036, Borrego Springs 92004 — exactly where
  county discretionary permits land, while the 62 lit ones are the City of San Diego CSV's.

⚠️ **IT DOES NOT WORK THROUGH THE ENGINE, AND THE ENTRY WAS REMOVED THE SAME DAY.** Everything
above was verified from pg_net and is correct about the *layer*. It says nothing about whether the
*deployed engine* can fetch it — and it cannot.

**Measured after deploy (get-address-report v171), 20 attempts, 20 failures:**

| instrument | result |
|---|---|
| 19 dark SD ZIPs, batch re-cache | **19/19** `arcgis_reports` → `fetched: 0, emitted: 0, quarantined: "fetch failed: Signal timed out."` |
| 92028 alone, queue empty, no concurrent load | **same** — `fetched: 0`, `"Signal timed out."`, `counts.development: 0` while `counts.facilities: 30` |
| the byte-identical connector query from pg_net | **HTTP 200 in under a second, 59.5 KB** (with `extra_where`) and 70.9 KB (without) |

The gate **failed closed exactly as designed** — 0 emitted, a named quarantine reason, and not one
fabricated record on any page. The 53 pages stayed dark rather than going live with nothing behind
them, which is the whole point of the anti-fabrication contract.

⚠️ **THE CAUSE IS UNDETERMINED, AND I AM NOT ASSERTING THE ONE I FIRST BELIEVED.** The connector
sends a fixed `User-Agent` (`sources/arcgis.ts:742`), so the obvious hypothesis was a WAF rule on
the request signature. A three-way control on ONE URL in ONE window looked like it confirmed that:

| headers | result |
|---|---|
| `Accept: application/json` only | **200, 70,855 bytes** |
| + the connector's exact `User-Agent` | **timed out, 0 bytes — reproduced twice** |
| + `User-Agent: Mozilla/5.0` | **HTTP 400, 339 bytes** |

**That control is not admissible, because the instrument is disqualified.** Earlier the same day,
`services3.arcgis.com` — Esri's own hosted service, which certainly serves User-Agent-bearing
browsers all day — returned **HTTP 400 `Bad Request - Invalid Header. The request has an invalid
header name.`** to a pg_net request carrying a custom `User-Agent`, and **200** to the byte-identical
request without one. Two unrelated hosts rejecting header-bearing pg_net requests is far better
explained by pg_net's header serialisation than by two coincidental WAF rules.

**New standing answer: pg_net custom headers are NOT a valid instrument for testing what a host
does with a header.** Probe bare; if a header-bearing probe fails, suspect the instrument first.
A test whose failure mode is indistinguishable from the thing it is testing proves nothing —
the §0a shape, one level up.

**What IS established, on a clean instrument:** the layer is live and fast from Postgres egress,
and the deployed engine times out on it in 20 of 20 attempts including one with an idle queue.
Whether that is edge-egress blocking (the Tampa / El Paso class) or a request-signature rule
cannot be separated from the sandbox, because the only egress available here is the one just
disqualified.

**Disposition: `EDGE_EGRESS_BLOCKED`, entry reverted, added to the reprobe list.** Leaving it wired
would have cost every one of San Diego County's 115 pages a 30-second timeout on every refresh in
exchange for nothing. The 50,306-record layer and its exact vocabularies stay documented above so a
future session with a working instrument — a GitHub-runner probe, which has neither pg_net's header
handling nor the edge runtime's egress — can settle the cause in one run and re-wire in one commit.

### Window choice — the rule applied uniformly, on measured pages not projections

Per §0k both windows were measured on both entries, and the **densest page was measured directly**
with a 3-mile envelope around its ZIP centroid rather than projected from the county total:

| entry | county-wide 365 / 1095 / 1825 | densest page 365 / 1095 / 1825 | chosen |
|---|---|---|---|
| SLO | 8,319 / 24,119 / 36,386 of 50,969 | Paso Robles 93446 — 218 / 724 / **1,345** | **1825** |
| San Diego | 1,218 / 4,795 / 8,385 of 50,306 | Fallbrook 92028 — — / 205 / **292** | **1825** |

**The rule: take the largest window (capped at 1825) whose worst MEASURED page stays far under the
measured ceiling** — Cleveland 44127 at 5,511 sites / 5.98 MB. SLO's worst is ~875 sites after the
65% type whitelist; San Diego's is 292. `require-a-date` is **vacuous on both** (dates are 100%
populated), which is itself the §0h check working: it filters nothing and would reach back to 1988.

### REJECTED with receipts — the seven remaining dark counties

| county | dark | enumerations run (all non-zero denominators) | disqualifier |
|---|---|---|---|
| **Orange** | 85 | AGO title search 5 items · OC org (`UXmFoWC7yDHcDN5Q`) scoped `permits` 28 items → NPDES/discharge only · scoped `development` 64 items → watershed BMP/aquifer layers only · `gis.ocgov.com` and `ocgis.com` both dead | `candidates_exhausted` |
| **Alameda** | 51 | county DCAT **163 datasets** → 1 zoning polygon, 0 permits · Berkeley Socrata **66 datasets** → 2 zoning polygons · Oakland Socrata → 11 name matches, all zoning / parking-permit zones / affordable-housing counts / workforce | `candidates_exhausted` |
| **Contra Costa** | 43 | AGO search 8 items → 0 · county server `INTERNET` folder → 1 base-data service · `_Authoritative` → 11 boundary layers · `PublicWorks` → **499 Token Required** | `candidates_exhausted` |
| **Sonoma** | 40 | AGO org 118 items → septic + coastal-commission jurisdiction · AGO search 197 items → same · **the county's own server enumerated: 40 folders**, and `AccelaPublic` holds only Parcels + Addresses while `OneStopMapPublic` holds only Parcels + Parks | `WRONG_RECORD_CLASS` |
| **Ventura** | 34 | AGO search 35 items · county server `DataDownloads` → 22 services, only `Permitting` is case-like → 3 layers: Communication Facilities, **Mining Permits 29**, **Oil Permits 393** | **`STALE`** |
| **San Mateo** | 31 | AGO search 28 items → 0 · AGO search 131 items → only the county CIP · `gis.smcgov.org` 404 · the CIP layer itself (210 rows) has **no date and no status field** — every column is `nvarchar(4000)` plus fiscal-year budget integers | `NO_TEMPORAL_FIELD` |
| **Santa Clara** | 15 | `san-jose-permits` already in the registry; `data.sanjoseca.gov` answers "Domain not found" to the Socrata catalogue API | below the wire-for-the-count line |

⚠️ **Ventura's Oil Permits looked wireable and are not.** 393 polygons with a real
`aprv_date` (`esriFieldTypeDate`), a complete 4-value status vocabulary summing exactly to 393
(EXPIRED 249 · ACTIVE 137 · ANNEXED 6 · DENIED 1) and per-permit geometry — everything the gate
asks for except currency. `max(aprv_date)` = **2015-05-14**, eleven years stale. The vocabulary
being perfect is not evidence the layer is alive; **check the max date before enumerating the
vocabulary**, not after.

### Stamp: `MUNICIPAL_TIER_REQUIRED` for the seven

After the two wires, **~304 pages remain dark** across Orange 85, Alameda 51, Contra Costa 43,
Sonoma 40, Ventura 34, San Mateo 31, Santa Clara 15. Every county tier above is exhausted with
receipts, so closing them means city-tier wiring: Orange has ~30 incorporated cities, Contra Costa
19, San Mateo 20, Alameda 14. **§0k's threshold is >5 wires each lighting <20 pages — this is
~80+ wires at a handful of pages each**, an order of magnitude past it.

**California is not abandoned.** It carries 137 pre-existing live pages plus the two new county
wires, and the reprobe list stands (Oakland and Berkeley both run live Socrata portals that simply
have no permit dataset today; OC Public Works publishes 1,499 feature services and could add one).

---

## CONNECTICUT PASS (2026-08-05) — 269 dark, one STATEWIDE wire, six counties lifted off zero

**Baseline measured before any probe:** CT has **288 modelled ZIP pages, 19 lit, 269 dark**.
Registry grep first: **2 CT entries, both city-scoped** — `hartford-building-permits` (9 pages) and
`stamford-major-developments` (10). **No statewide entry**, and **six of eight counties at zero**:
New Haven 41 · Litchfield 40 · New London 33 · Windham 29 · Middlesex 23 · Tolland 16
(Hartford 51 dark of 60, Fairfield 36 of 46).

⚠️ **Connecticut is the state where §0c matters most, for a structural reason: it abolished county
government in 1960.** There is no county tier to wire — only the state, nine Councils of
Governments, and 169 towns. A statewide source is not a convenience here, it is the **only** tier
above the municipality, and its absence would have forced `MUNICIPAL_TIER_REQUIRED` at 169 wires.

### WIRED — `ctdot-project-work-areas` (statewide, all 288 pages in scope)

CTDOT's own hosted AGO layer, `CTDOT_Project_Work_Areas` layer 0. **2,311 rows**,
`esriGeometryPolygon` in wkid 103016 (CT State Plane) — the connector requests `outSR=4326` and
`featurePoint()` derives the shoelace centroid, so this rides the polygon-geometry pass.
`coverage: [{state: 'CT'}]` with no county, per the UDOT statewide precedent.

- **Fresh:** `max(last_edited_date)` = **2026-04-30** — actively maintained.
- **Status vocabulary complete:** `CurrentSchedulePhase` = **9 values summing exactly to 2,311**,
  a numbered lifecycle that buckets itself — 01_Planning 229 + 02_Pre-Design 36 → **proposed 265**;
  03_Final-Design 163 + 04_Contract-Processing 20 + 05_Construction 200 + 05_Construction (Pending)
  10 + Construction (Missing Dates) 318 → **approved 711**; 06_Completed 433 + 06_Completed (Closed)
  902 → **operating 1,335**. 265 + 711 + 1,335 = 2,311. `exclude` deliberately empty — no cancelled
  or abandoned stage exists in this vocabulary.
- **Window — the clean §0h program-class case.** require-a-date keeps **2,155 of 2,311 (93%)**; a
  1825-day backward window on `CurrentADVdate` keeps only **855**. The ~1,300-record gap is almost
  exactly the 1,335 COMPLETED projects, whose advertisement dates are naturally old and which are
  the honest *operating* content on a development page. **require-a-date wins**, as it did for
  NJ / ME / IA / VT. No `recency_days`.
- **Date field chosen on measured population:** `CurrentADVdate` 2,155/2,311 beats
  `EstConstrCompletionDate` 1,421/2,311.
- ⚠️ **Sentinel dates are dropped at source — and finding them corrects my own measurement.**
  The first wire checked only `max(CurrentADVdate)`, reported "5 absurd future rows" (> 2035, the
  maximum in the year **2222**), and kept them. Measuring the **other end** after go-live found a
  second sentinel the max could never reveal: **26 rows dated exactly 1900-01-01**. Both ends now
  bound `extra_where`, and the three counts reconcile exactly — **26 below 1990 + 5 above 2035 +
  2,124 kept = 2,155** dated rows. A false date on a page that makes factual claims about real
  projects is worse than a dropped record, so the 31 are excluded rather than published with a
  filing date that reads as fabricated. **156** rows carry no ADV date at all and were already
  dropped.
  **Standing answer: measure BOTH ends of a date field.** A max proves freshness; a min catches
  sentinels; neither substitutes for the other. The go-live measurement is what caught it —
  `min(submitted_at)` over the materialized rows came back **1900-01-01**.
- **Page yield measured directly, not projected** — a 3-mile envelope around one DARK ZIP centroid
  per uncovered county:

| county | probe ZIP | projects in a 3-mile envelope |
|---|---|---|
| New Haven | 06511 | **196** |
| Middlesex | 06457 | **128** |
| New London | 06320 | **111** |
| Windham | 06226 | **108** |
| Tolland | 06084 | **91** |
| Litchfield | 06759 | **66** |

  Every zero-coverage county has substantial content, and the densest page is two orders of
  magnitude under the measured row-size ceiling.

### Rejected with receipts

- **CT geodata hub (`geodata.ct.gov`) — `AGGREGATE_NOT_PER_RECORD`.** The DCAT catalogue enumerates
  **574 datasets**; four match permit/project/construction by title, and **all four resolve to the
  same layer** — `HousingDashboardDECD_Permits`, whose fields are `Municipality`, `year` (a string),
  `places` and `Shape__Area`. ⚠️ Two of those four ("Permitting - Permits", "Permitting - Demos")
  are **Web Maps, not feature services**; walking their `operationalLayers` (the Frisco precedent)
  showed every one of their eight layers pointing at that same town-polygon aggregate. **A distinct
  catalogue title is not a distinct dataset — resolve the layer before counting it as a candidate.**
- **`CTDOT_Active_Capital_Projects_with_Funding_Type` (18 fields) and `CTDOT_LOTCIP_Projects`
  (16 fields) — `NO_TEMPORAL_FIELD`.** Both carry date-typed fields, and in both cases the ONLY ones
  are `created_date` and `last_edited_date`. ⚠️ **Editor tracking is metadata about the row, never
  the record's own date** — checking field TYPES alone would have passed both. This is the
  check-the-types rule with a second clause: check what the typed field *means*.
- **`data.ct.gov` Socrata catalogue** — both catalogue queries timed out at
  `api.us.socrata.com` and are recorded as **unresolved, not as an absence**; the statewide wire
  landed on the CTDOT layer instead, so this was not pursued further. It stays on the reprobe list.

---

## ALABAMA PASS (2026-08-05) — 237 dark, two statewide grant-programme wires, CPMS rejected

**Baseline:** AL has **262 modelled ZIP pages, 25 lit, 237 dark**, and **eight of ten counties at
zero** — Jefferson 60 · Mobile 39 · Montgomery 28 · Tuscaloosa 27 · Baldwin 24 · Shelby 18 ·
Morgan 16 · Lee 15. Registry grep: **1 AL entry**, `huntsville-building-permits` (Madison 20,
Limestone 5). No statewide entry.

### WIRED — two ALDOT grant programmes, statewide

ALDOT's org (`LZzQi3xDiclG6XvQ`) was found by walking an item owned by `spearsd_ALDOT` and reading
its `orgId`; a scoped search then returned **138 feature services**, of which three are project
layers. Two are wired:

| entry | layer | rows | kept | freshness |
|---|---|---|---|---|
| `aldot-rebuild-alabama-grant-projects` | `RALGCenterPoint08102023` | 1,858 | **765** | `SELECTED_DT` max 2025-07-07 |
| `aldot-atrip-ii-projects` | `ATRIPIICenterPoint03282022` | 385 | **326** | `SELECTED_DT` max 2025-01-10 |

They are **separate funding programmes**, not one subset of the other, so each gets its own entry
per the Chester precedent.

- **Rebuild Alabama vocabulary is complete:** `SELECTED_IN` = 3 values summing **exactly to 1,858**
  — Y 765 / N 556 / a single-space blank 537. Y → approved; N → exclude (an unfunded application is
  not a project); the blank states nothing and is excluded rather than guessed.
- ⚠️ **The same schema behaves differently on the two layers, which is why both were checked.**
  On Rebuild Alabama, `SELECTED_IN='Y' AND SELECTED_DT IS NULL` returns **0** — award and date agree
  exactly. On ATRIP-II the identical query returns **59**, so 59 of its 385 awards carry no
  selection date and are dropped. And `SELECTED_IN` on ATRIP-II is **single-valued** (Y, 385 of 385)
  where on Rebuild Alabama it carries three values. Inferring either layer's behaviour from the
  other would have been wrong in both directions.
- The Y → approved mapping is written as a **mapping, not a constant**, precisely so an `N`
  appearing in a future ATRIP-II refresh is excluded by the existing bucket rather than silently
  accepted.
- ⚠️ **`RPT_URL` is populated on 100% of rows and is still NOT record precision.** Two different
  awarded projects return the byte-identical URL
  (`aldot.maps.arcgis.com/sharing/rest/content/items/3ffc668341094c66a83eaed7fa6879c2/data`) — it is
  the fiscal-year *Awarded Projects Report*, one per year. **Standing answer: a populated per-row
  URL column is not evidence of record precision — compare the values across rows before claiming
  it.** This is the mirror of the San Diego `LINK` finding (a column that exists but is empty);
  here the column is full and still not what it looks like.
- ⚠️ **Stated ceiling — these are thin sources per page, measured not assumed.** Rebuild Alabama is
  a *rural* road-resurfacing programme whose points sit on county roads rather than in the
  population centres HomeSignal models. A 3-mile envelope around eight dark ZIP centroids, one per
  uncovered county:

| probe ZIP | county | Rebuild Alabama | ATRIP-II | CPMS |
|---|---|---|---|---|
| 35401 Tuscaloosa | Tuscaloosa | 1 | **13** | 1 |
| 35203 Birmingham | Jefferson | 1 | 3 | 3 |
| 36104 Montgomery | Montgomery | 2 | 0 | 0 |
| 36602 Mobile | Mobile | 0 | 1 | 0 |
| 36830 Auburn | Lee | 1 | — | — |
| 36532 Fairhope | Baldwin | 0 | — | — |
| 35124 Pelham | Shelby | 0 | — | — |
| 35601 Decatur | Morgan | 0 | — | — |

  Both clear the §0k ≥5-page floor across 262 pages, but neither will carry the state alone.

### Rejected with receipts

- **`CPMS Project Location` — no status vocabulary.** ALDOT's own project list, 204 polylines
  statewide, and the richest-looking of the three: `Project_ID`, `title`, `region_county`,
  `type_of_work`, `route`, `project_number`, `project_start`, `project_completion`, `project_cost`,
  `funding_source`, `impact`. Its `project_start` is a **string in ISO `YYYY-MM-DD` form**, which
  the Anaheim precedent handles fine. What it does not have is any status field — and there is no
  self-describing value anywhere in the schema to constify. `status_const: "Programmed"` would be
  **my** word, not the publisher's, so the layer is rejected rather than wired on an invented stage.
  On the reprobe list: one status column would make it wireable tomorrow.
- **`RPO Project Status` (West Alabama Regional Commission) — `SUB_THRESHOLD`.** A real §0i regional
  find, polyline, with `Status`, `Type_of_Work` and `Description` — but **71 rows** covering a rural
  region whose modelled pages are a handful of Tuscaloosa-area ZIPs.
- **`algis.alabama.gov` and `gis.dot.state.al.us`** — both hosts fail to answer (no response, not a
  404), so ALDOT's org on ArcGIS Online is the only reachable first-party publisher.

---

## WASHINGTON PASS (2026-08-05) — 225 dark, one STATEWIDE wire, every zero-coverage county lifted

**Result: WA 137 → 336 of 362 pages (38% → 93%). National 5,449 → 5,648 distinct
`app_projects` ZIPs (42.83% → 44.40%).** One registry entry family, no connector, engine or
schema change. `development_reports` cache 12,722 rows.

### What was wired

**`wsdot-project-delivery-plan-{proposed,under-construction,complete}`** — three registry entries
over ONE layer, WSDOT's own server:
`data.wsdot.wa.gov/arcgis/.../WSDOTProjectDeliveryPlanCurrent/FeatureServer/0`. 1,582 rows,
`esriGeometryPolyline` **but with native `Longitude`/`Latitude` populated on 1,582 of 1,582**, so
records place by the publisher's own point rather than a derived polyline midpoint. Statewide
coverage with no county (the UDOT precedent). `spatial_zip_radius_mi: 3`.

Found via the WSDOT hub DCAT: 467 datasets enumerated, 10 project-titled, of which
*Project Delivery Plan Current* is the only one that is not a frozen year snapshot (2018–2023 are
separate archived layers).

### ⚠️ The layer publishes NO status column, and the obvious workaround fabricates 586 completions

The tempting single-entry design was `extra_where: OperComplete IS NOT NULL` with
`status_const: "Operationally Complete"` → operating, on the reading that a populated completion
date means the project is complete.

**Measured before wiring:**

| predicate | rows |
|---|---|
| `OperComplete <= CURRENT_TIMESTAMP` | 803 |
| `OperComplete > CURRENT_TIMESTAMP` | **586** |

It is a **scheduled** completion date. That design would have marked **586 not-yet-built projects
as built**, on pages naming real projects — the exact fabrication class the anti-fabrication
contract exists to prevent, and one no downstream invariant catches (`record_url` present, coords
present, vocabulary complete, gate passes). **Standing answer promoted to governance §0l: a
populated date field is not an assertion that the event has happened.**

### The three-slice design, with live proof it was necessary

| registry_id | predicate | layer rows | bucket |
|---|---|---|---|
| `…-proposed` | `AdDate > CURRENT_TIMESTAMP` | 366 | proposed |
| `…-under-construction` | `AdDate <= CURRENT_TIMESTAMP AND OperComplete > CURRENT_TIMESTAMP` | 222 | approved |
| `…-complete` | `OperComplete <= CURRENT_TIMESTAMP` | 803 | operating |

366 + 222 + 803 = 1,391. The remaining **191 rows carry neither date**, are matched by no
predicate, and are **dropped rather than bucketed by guess**. Predicates use `CURRENT_TIMESTAMP`,
evaluated server-side per request, so the buckets stay correct as time passes with no redeploy.
Cost: three fetches per WA page instead of one, bounded at ~20 records each.

**Live bucket split across all 2,646 emitted records: proposed 482 · approved 625 · operating
1,539.** Under the naive design all 2,164 approved+operating records would have read as *built* —
so **625 live records are correctly showing as under-construction rather than complete**. The
fabrication is measurable on the pages it did not reach.

### Invariants — all zero, across all 2,646 records from the three entries

`0 missing record_url · 0 missing coordinates · 0 non-point scope · 0 missing use_type`.
**Bidirectional gate proof with live receipts: 0 WSDOT records on any non-WA page, cache-wide.**

### Vocabularies (measured, neither used as a status)

`ImprovementTypeDesc` 125 values and `ProgramDesc` 5 values, **each summing EXACTLY to 1,582**
(Preservation 856 / Improvement 609 / WSF Construction 88 / Traffic Operations Capital 26 /
Highway Management and Facilities 3). Neither names a building use, so `use_type_const: "Utility"`
per the DOT convention.

### ⚠️ Stated ceiling — freshness is the weak point

`max(LastUpdated)` = **2024-11-27**, twenty months before this pass, while the hub's
dataset-level `modified` claims 2025-10-07. **The row-level field is the honest one and it is the
older of the two.** This is a multi-year capital plan with AdDates running to 2042, so a stale
edit stamp is far less damaging than on a permit ledger — but it is stated rather than buried, and
**WSDOT goes on the reprobe list**.

### Per-county result — every previously-zero county is off zero

| county | pages | lit | dark |
|---|---|---|---|
| King | 107 | 103 | 4 |
| Pierce | 65 | 62 | 3 |
| Spokane | 46 | 46 | 0 |
| Snohomish | 33 | 32 | 1 |
| Yakima | 26 | 19 | 7 |
| Clark | 20 | 19 | 1 |
| Thurston | 19 | 17 | 2 |
| Whatcom | 18 | 14 | 4 |
| Skagit | 14 | 12 | 2 |
| Benton | 10 | 9 | 1 |
| Kittitas / Lewis / Stevens | 1 each | 1 each | 0 |
| Whitman | 1 | 0 | 1 |

**Snohomish, Yakima, Whatcom, Skagit, Benton and Whitman were the six counties at zero.** Five are
now lit; Whitman is a single rural page with no WSDOT project inside 3 mi — an honest empty, not a
wiring defect.

**26 pages remain dark**, thinly spread across rural ZIPs where no capital project falls within
the 3-mile envelope. That is the source being honest about its own footprint.

### ⚠️ Predicted yield ran ~25% high — the probe envelope is not the connector's

Pre-wire probes predicted Auburn 98001 = 25; the deployed engine emitted **19**. Same direction on
the other probes. The probe counted layer features in a bare 3-mi envelope; the connector applies
its own paging, dedup and column projection on top. **Treat pre-wire yield as an upper bound and
an ordering signal, not a forecast** — it is still the right instrument for deciding *whether* to
wire, and it correctly said every dark county had real content.

### Operational findings from the re-cache (both worth keeping)

1. **`dev_refresh_collect()` processes a BOUNDED batch per call.** After firing 225 ZIPs, a single
   collect showed 65 of 225 refreshed and the number appeared stuck; it was not — eight further
   calls walked it 65 → 148 → 214 → 225. **Call collect until the count stops advancing; one call
   after a large fire is not evidence of failure.** (Distinct from §0g's global-count caveat.)
2. **`dev_refresh_inflight` is a rolling log, not a queue.** It stayed at 225 for the WA targets
   long after every one had landed, so **its row count is not a progress instrument** — measure
   `development_reports.refreshed_at` instead.
3. 11 of 225 fires returned 503/timeout on the first pass and succeeded on a re-fire. Batches of
   24 per §0g.

---

## ARIZONA PASS (2026-08-05) — 208 dark, one STATEWIDE wire, five of six zero counties lifted

**Result: AZ 156 → 224 of 364 pages (43% → 62%), dark 208 → 140. National 5,736 distinct
`app_projects` ZIPs.** One registry entry, no connector/engine/schema change. All 208 dark ZIPs
re-cached and materialized.

### What was wired

**`adot-tip-fy2026-2030`** — ADOT's own hosted AGO layer
(`services6.arcgis.com/clPWQMwZfdWn4MQZ/.../lyrTIPAdoptions_Final2630_view/FeatureServer/0`),
the **adopted FY2026-2030 Transportation Improvement Program**. 247 rows, polyline, statewide
with no county (the UDOT precedent). 234 kept after exclusions.

**Result on the ground: 159 records across 77 ZIPs — 141 point-scope, 18 area (genuinely
geometry-less rows). 0 missing `record_url`, 0 missing coordinates, 0 missing `use_type`.
Bidirectional gate proof: 0 ADOT records on any non-AZ page, cache-wide.**

### Discovery took three hops — ADOT has no hub domain

`azdot-adot` and `gisdata-azdot` `.opendata.arcgis.com` both return *"Domain record(s) not
found"*, and `gis.azdot.gov` answers but 404s every REST path. **A server-issued 404 means the
host is alive and the path is wrong — not that the source is dead** (the Frisco precedent). The
route in was the **AZGeo state clearinghouse DCAT** (1,296 datasets, 23 project-titled), which
showed ADOT publishing to AGO org `clPWQMwZfdWn4MQZ`; enumerating that org's **886 services**
surfaced the TIP layers.

### ⚠️ The obvious candidate was the wrong one

**`ADOTProjects_AZGEO` is named exactly like the thing we want and is REJECTED.** Its
`serviceDescription` is literally **"ADOT Projects DRAFT"**; it holds 57 centroids; and its
`Status` column is **free-text prose** whose most common value is the unedited template
placeholder `<Delete this text and enter an explanation for the AR or BS status.>` (4 rows), the
rest project-manager notes dated 2023 (*"NTP issued 5/4/23"*). Its `ProjectPhase` column IS a
clean 5-value vocabulary summing exactly to 57 (null 19 / Design 17 / Scoping-Procurement 15 /
Construction 4 / Study 2) — but a third is null and the service is self-labelled draft.
Rejected: STALE + free-text status + SUB_THRESHOLD (the Douglas County NV precedent).

### ⚠️ The sibling layer is a 59% duplicate — and the first overlap measure was 3x wrong

`lyrTIPAdoptions_Tentative2731_view` (268 rows, tentative FY27-31) shares **146 of this layer's
247 `TIP_ID`s**. Wiring both would double-emit 146 projects with **contradictory stages on one
page** — adopted vs tentative — the Houston-plat class, uncatchable by exact-identity dedup
across two `source_registry_id`s.

**Measured on `TRACS` first, it read 52 of 194 — an understatement of nearly 3x.** `TRACS` is not
an identity; it is a **comma-separated list** of ADOT project numbers
(`"70124, M722401X,70129,70125,70126,70127,70128"`), so string equality compares list membership
*and order*. `TIP_ID` is the real identity (247 distinct for 247 rows). **Standing answer, same
family as ALDOT's `RPT_URL`: read a field's VALUES before using it as a key.**

### Status and date

The layer publishes **no status column and no date column of any type**. `status_const` states
exactly what the layer is — an *adopted* programme entry, funded and scheduled but not built →
`approved`; the other three buckets are deliberately empty, because the layer asserts one thing
about every row. No `file_date`, which is permitted — five wired entries already omit it,
including `nvdot-project-boundaries`, the closest analogue. **Per §0l no date is read as a stage
assertion here at all: the `FY2026..FY2030` columns are programmed dollar amounts, not dates.**

### Vocabularies — both complete, both sum to exactly 247

`COUNTY` reaches every dark county: Maricopa 78 · Yavapai 24 · Pima 24 · Coconino 21 · Pinal 19 ·
Yuma 16 · Apache 13 · Cochise 10 · Mohave 10 · Navajo 9 · Statewide 6 · Santa Cruz 6 · Gila 5 ·
Graham 2 · Greenlee 2 · La Paz 2. `TYPE`'s 22 values also sum to exactly 247 — recorded as
measured but **not** used as `use_type` (none names a building use → `use_type_const: "Utility"`,
the DOT convention).

### Exclusions reconcile exactly

10 rows are `PROJECT_LIMITS='Not Location Specific'`, 6 are `COUNTY='Statewide'` — administrative
line items such as *"Statewide AZTRaCS Yearly License Fee"*. Real budget entries, but **not
development at a location**, and they must never render as a project on a resident's ZIP page.
247 − 234 kept = 13, and 10 ∪ 6 = 13, so exactly 3 rows carry both flags. The clause is written
`(PROJECT_LIMITS IS NULL OR PROJECT_LIMITS <> …)` because **3 rows have a NULL** `PROJECT_LIMITS`
and a bare `<>` would drop them silently under three-valued logic — measured, not assumed.

### 🔴 THE DEFECT THIS PASS PRODUCED, AND THE STANDING ANSWER

**The entry first shipped WITHOUT `lat`/`lng` in `column_map`, and 128 of its first 129 records
came back `scope:"area"` anchored at the report centroid instead of pinning. AZ moved 156 → 157.**

The layer was never at fault — it serves real multipart polyline `paths` in wkid 4326, verified
directly. `sources/arcgis.ts` computes `featurePoint()` and writes the derived point into the
**synthetic** columns `row.__lat` / `row.__lng`, which only reach the record if `column_map` maps
them. Every other working non-point entry does exactly that — `txdot-projects-info-all`,
`nvdot-project-boundaries`, `fort-worth-zoning-cases`, `clark-county-active-projects`.
**WSDOT was unaffected only because it has native `Longitude`/`Latitude` columns**, which is why
the omission survived the Washington pass without showing itself.

> **STANDING ANSWER: an arcgis entry on a NON-POINT layer must declare `lat: "__lat"` and
> `lng: "__lng"`, or every record silently degrades to area scope at the ZIP centroid — it still
> lists, still carries a `record_url`, and still renders, but it never pins on any of the three
> map views and never counts as LIVE, because `app_projects` is point-scope only.**

This is the **Austin `spatial_point_col` failure class**: config that looks complete, passes every
unit test, and produces records that do not do the job. Not a fabrication issue — v18 anchors area
items at the report centroid by design and those coordinates are never rendered; the cost is
coverage, not correctness. **What caught it was the arithmetic: +1 page against 68 ZIPs of cached
records. "Did records land" would have read as success.** Fixed and re-cached the same day.

### Per-county result — five of six zero counties lifted

| county | pages | lit before | lit after | dark |
|---|---|---|---|---|
| Maricopa | 136 | 102 | 119 | 17 |
| Pima | 52 | 35 | 36 | 16 |
| Navajo | 32 | **0** | **11** | 21 |
| Pinal | 28 | 3 | 17 | 11 |
| Yavapai | 27 | 1 | 7 | 20 |
| Coconino | 25 | 15 | 17 | 8 |
| Mohave | 24 | **0** | **3** | 21 |
| Cochise | 22 | **0** | **5** | 17 |
| Yuma | 10 | **0** | **7** | 3 |
| Santa Cruz | 7 | **0** | **2** | 5 |
| Apache | 1 | **0** | **0** | 1 |

### 🛑 THE REMAINING 140 ARE `MUNICIPAL_TIER_REQUIRED`

Closing them needs a separate per-city or per-county permit source for Kingman / Lake Havasu
(Mohave 21), Show Low / Winslow (Navajo 21), Prescott (Yavapai 20), Sierra Vista / Douglas
(Cochise 17), Nogales (Santa Cruz 5) and the Maricopa/Pima rural fringe — **more than ~5 separate
wires, each lighting well under 20 pages.** That is the §0k arithmetic for
`MUNICIPAL_TIER_REQUIRED`. Recorded as a scoped finding, not abandonment.

### ⚠️ Stated ceiling — annual cadence

`editingInfo.dataLastEditDate` = **2025-06-25**, thirteen months before this pass
(`schemaLastEditDate` 2025-10-28). Normal for a programme adopted each June rather than a permit
ledger, and the sibling is still labelled *tentative*, so FY26-30 is still the adopted programme
by the publisher's own labelling. **ADOT goes on the reprobe list — when FY27-31 is adopted, this
entry is the one to REPLACE, not supplement, given the 59% overlap.**

### ⚠️ Predicted yield was wrong in BOTH directions

Pre-wire 3-mile envelope probes on one dark ZIP per uncovered county returned Yuma 5 · Pinal 4 ·
Mohave 2 · Santa Cruz 2 · Navajo 1 · Apache 0 · Cochise 0 · Yavapai 0 — which read as "thin, but
clears the floor". The wire actually lit **68 pages**, and Cochise and Yavapai, both probed at
**zero**, came back with 5 and 7 lit pages. A single-ZIP probe samples one 3-mile circle in a
county of thousands of square miles. **Pre-wire yield orders candidates; it does not size them,
and a zero at the county seat is not a zero for the county.** (WA ran the other way — probes
over-predicted by ~25%.)

### Follow-up opened by the `__lat`/`__lng` audit (numbers, not a diagnosis)

Auditing every arcgis entry with no `lat`/`lng` in `column_map` found **11**. Nine are the
**geocode path** (geometry-less tables carrying an address — the Boulder precedent) and are
working: measured point-scope share in the live cache is **75%–98.4%**
(hartford 98.4 · worcester 96.6 · boulder 95.2 · anaheim 94.4 · virginia-beach 93.1 ·
columbus 91.5 · bellevue 91.1 · naperville 77.3 · clark-county-active-dev 75.0).

**Two are anomalous and are NOT yet explained:**

| entry | records | point-scope | % |
|---|---|---|---|
| `butler-county-ks-permits` | 1,194 | 158 | **13.2%** |
| `pierce-county-pals-permits` | 13,033 | 2,255 | **17.3%** |

Both carry `spatial_zip_radius_mi`. Pierce is the larger prize — **10,778 records that list but
do not pin**, in a state (WA) otherwise at 93%. Two candidate explanations, neither yet tested:
the ADOT defect (a point/polyline layer whose derived geometry is never mapped), or ordinary
geocode failure plus the v20 25-mile geofence nulling out-of-polygon matches.

**This does not change any coverage claim** — page counts are measured from `app_projects`, which
already excludes area-scope records, so WA's 336/362 and every other reported figure stand as
measured. It is a possible *recovery*, logged with its numbers and deliberately not diagnosed
from the armchair.

### RESOLVED — the Pierce / Butler follow-up (2026-08-05, same day)

**Diagnosed by elimination, not assumption.** The two candidate causes — the `__lat`/`__lng`
omission, or geocode failure on a geocode-path entry — are separated by one fact: **does the
layer have geometry?** Both layers were probed directly:

| entry | geometryType | probed geometry | correct county? |
|---|---|---|---|
| `pierce-county-pals-permits` | `esriGeometryPoint` | `-122.6018, 47.2417` | ✅ Pierce County WA |
| `butler-county-ks-permits` | `esriGeometryPoint` | `-96.8284, 37.7662` | ✅ Butler County KS |

`sources/arcgis.ts` sets `returnGeometry=true` unconditionally and flattens every feature into
`row.__lat`/`row.__lng`. Neither entry mapped them. **Verdict: the config omission (§0n) — a
one-line registry fix each, NOT a data-quality ceiling.** The partial pinning that made them look
alive rather than dead came from the **geocode path** on their `address` columns.

**After the fix, deploy and re-cache of all 78 affected ZIPs:**

| entry | before | after |
|---|---|---|
| `pierce-county-pals-permits` | 2,255 / 13,033 (17.3%) | **13,003 / 13,033 (99.8%)** |
| `butler-county-ks-permits` | 158 / 1,194 (13.2%) | **1,201 / 1,201 (100%)** |

**+11,791 records recovered from listed-but-unpinned to pinned.**

### ⚠️ The page-count effect was small, and the reason is worth keeping

**WA 336 → 338 (+2). National 5,851 → 5,856.** All 78 affected ZIPs are lit; 23 of them carry
Pierce or Butler as their **sole** source — yet nearly all were *already* lit before the fix.

**Because a page counts as lit on ONE point record, and the geocode path was already supplying at
least one on almost every affected ZIP.** So the coverage metric was never wrong. What was wrong
was **map rendering density**: those pages showed a handful of pins where the source had dozens to
hundreds, and a resident looking at the 2D/satellite/focus views saw a fraction of the real
development around them.

**This is the inverse of §0m and belongs beside it.** §0m catches "records landed, pages didn't
move". This is "pages moved barely, and the fix still mattered enormously." **Page count is a
coverage metric, not a completeness metric — it saturates at one record. Neither number alone
describes a source; check both, and check point-scope share per source when the question is what
a resident actually sees.**

---

## UTAH PASS (2026-08-05) — 201 dark, NO WIRE, and the completeness metric earns its place

**Result: UT unchanged at 109 / 310 pages (35.2%) — no source survived. But the second number is
the finding: UT's median is 3 records per lit page against a national 62, p10 = 1, and 33 of its
109 lit pages carry EXACTLY ONE record.** 1,722 records total.

This is the first state closed under the two-number scoreboard (§0q), and it immediately separated
two things a coverage number had merged: UT is not only under-covered, it is **thin where it is
lit** — and the two have different causes and different fixes.

### ✅ THE SCOPE/WINDOW/RADIUS HYPOTHESIS IS REFUTED — UDOT is correct as configured

UT was flagged because it is the one state with a statewide DOT already wired yet stuck at ~35%.
The natural suspicion was that `udot-active-projects` was being throttled by its own config. It is
not, and the evidence is worth keeping because the tempting "fix" would have been a fabrication.

`udot-active-projects` reads `All_Projects` (**2,145 rows**) and filters
`pin_stat_nm NOT IN ('Closed','Abandoned')`, keeping **358**. The status vocabulary is complete and
sums EXACTLY to 2,145: Closed 1,368 · Abandoned 419 · Scoping 74 · Proposed 71 · STIP 62 ·
Active 53 · Close Out 47 · Under Construction 22 · Funding 15 · Substantially Compl 7 ·
Region Review 4 · Physically Complete 2 · Awarded 1.

So the filter discards **83% of the layer**, and "just include Closed" looks like a free 1,368-row
win. **Applying §0l settles it:**

| `pin_stat_nm='Closed'` | count |
|---|---|
| `est_compl_dat <= CURRENT_TIMESTAMP` | **49** |
| `est_compl_dat > CURRENT_TIMESTAMP` | 0 |
| **`est_compl_dat IS NULL`** | **1,319 (96%)** |

**96% of Closed rows carry no completion date at all.** Bucketing them `operating` would assert
that 1,319 projects were built on the strength of a status word with nothing behind it — the WSDOT
fabrication in a new costume, and this time it would have been argued as a coverage improvement.
Control: `Abandoned` with a past completion date returns **0**, consistent with never-built, so
that half of the exclusion is right too.

`recency_days` is absent (no window) and `spatial_zip_radius_mi` is the standard 3.
**Scope, window and radius are all ruled out. UDOT's 358 rows are its real ceiling.**

⚠️ Also observed: `All_Projects` repeats a project across rows (pin 20029 appears 4× with identical
attributes and differing geometry), so **2,145 rows ≠ 2,145 projects** — relevant to any future
per-project count on this layer.

### The real limiter, measured

**UDOT alone carries ALL 109 lit UT pages** (957 records, 8.8/zip). Only **16 ZIPs** have any
city permit source at all — `slc-planning-petitions` (570 records / 12 ZIPs) and
`provo-planning-applications` (195 / 4). That is the whole of Utah's municipal tier.

The per-county table shows what coverage alone hides:

| county | pages | lit | dark | **median records/lit page** |
|---|---|---|---|---|
| Salt Lake | 36 | 34 | 2 | **21** |
| Weber | 14 | **14** | 0 | **12** |
| Davis | 14 | 12 | 2 | **2** |
| Utah | 29 | 17 | 12 | **2** |
| Washington (St George) | 22 | **0** | 22 | 0 |
| Sanpete | 14 | 0 | 14 | 0 |
| Cache | 19 | 6 | 13 | 1 |

**Weber is 100% covered at median 12; Davis is 86% covered at median 2.** Under a coverage-only
scoreboard those two read as near-equivalent successes. They are not.

### Three enumerations, all empty with non-zero denominators — §0k stop

1. **Utah state clearinghouse** (`opendata.gis.utah.gov` DCAT, **608 datasets**): 8 permit-titled,
   and every one is environmental — DAQ Title V, DAQ Approval, MS4 stormwater, groundwater,
   permitted uranium mines — plus building *footprints* and historic districts. **No per-record
   development permit ledger exists at the state tier.**
2. **Washington County** (the single largest dark block, 22 pages): `BuildingPermits` on
   `services2.arcgis.com/NdghJNs5zewWZRy3` EXISTS — 667 rows, `esriGeometryPoint`, Feature Layer,
   with Address / PermitNum / PermitType / IssuedDate / Builder / Subdivision. **REJECTED: STALE.**
   `dataLastEditDate` 2021-10-04 **and** an independent `orderByFields=IssuedDate DESC` probe
   returns 2021-10-01 — two instruments agreeing, four years ten months old. Its sibling services
   are Zoning_View and Subdivisions_View (boundaries, not filings). → reprobe list.
3. **AGO search across the remaining targets**: a permit-titled Feature Service search returning
   **3,186** results yielded, among Utah owners, only DAQ / floodplain / MS4 / groundwater /
   non-resident OHV permits — every development-permit hit was an out-of-state lookalike (Waterloo,
   Sonoma, Eugene, San Marcos TX, Dallas, Sydney, Calgary, Kitchener, Baltimore, Louisville,
   Salem, Fairfax). St. George's own **93** items contain **zero** permit/planning/zoning/
   subdivision layers. An owner search for `CacheCountyGIS` / `loganutah` / `TooeleCounty` /
   `sgcity` returns **0 items** — those owners do not exist. `opendata.utah.gov` **404s**.

### ⚠️ New standing answer — a GUESSED orgid returns a real 200 for someone else's data

Probing `services.arcgis.com/hRUr1F8lE8Jq2uJo` as a guess at St. George returned **HTTP 200 with
370 KB of genuine services** — `Azerbaijan_Buildings`, `Grenada_Buildings`, `DC_3D_Monuments`,
`Coronavirus_Cases`, `Esri_US_Campus_Buildings`. A real org, real content, **nothing to do with
Utah.** This is the `<guess>.maps.arcgis.com` generic-portal trap in a harsher form: there the 200
is empty and obviously wrong, here it is full and plausibly wrong. **A 200 from a guessed org id
is not evidence you found the right publisher — read the service NAMES before believing it.**

### 🛑 UTAH IS `MUNICIPAL_TIER_REQUIRED` + `candidates_exhausted`

Stronger than the usual stamp: it is not that closing the 201 would take more than ~5 wires each
lighting under 20 pages — it is that **no wireable first-party per-record source was found to
wire at all**, across three enumerated layers. Utah's cities publish parcels, zoning and
footprints; they do not publish permit ledgers as open data. The one county that does (Washington)
stopped updating in 2021.

**Also logged as a completeness item, not a coverage one:** the 93 UT pages whose only source is
UDOT sit at 1–3 records each. Even a modest Utah municipal source would raise the *median* far more
than it would raise the *page count* — which is exactly the distinction §0q exists to surface, and
the reverse of the Pierce case.

### DAYTON REPROBE #2 — 2026-08-05: THE BLOCK HAS NOT LIFTED. Reverted again.

Re-wired, deployed and tested per the OHIO closure record's named reprobe. **Negative result,
recorded with its receipt so the next session does not re-run it blind.**

**Host still live and unchanged from `pg_net`:** 264 rows, HTTP 200, same count as the original
recon. **Still irrelevant to the question** — and that is the point of the standing answer.

**Deploy-verification probe, ZIP 45309 (Montgomery), through the deployed engine:**

```
arcgis_reports[0] = {
  registry_id: "dayton-oh-capital-improvement-projects",
  fetched: 0, emitted: 0,
  quarantined: [{ reason: "fetch failed: error sending request for url (…):
                  client error (Connect): Connection reset by peer (os error 104)" }]
}
counts.development = 0
```

**Byte-identical failure mode to 2026-08-04: a TCP reset at Connect, before HTTP.** Not a WAF 403,
not DNS, not query shape — the connector's own emitted URL, rejected at the socket. The source-IP
block on Supabase edge egress is unchanged after one day.

**⚠️ The instrument is the finding, again.** `counts.development: 0` on this page is
indistinguishable from a legitimately empty rural ZIP. Only `arcgis_reports[].quarantined[].reason`
separates *"could not connect"* from *"fetched and found nothing"*. Had the check been
`counts`-only, this would have been recorded as "Dayton wired, 0 records, thin county" — a wire
that produces nothing, reported as coverage.

**Status: reverted again (registry 148 → 147). Dayton REMAINS on the reprobe list**, config proven
and parked in #594 / this document — a one-object re-add if the block ever lifts. **Re-test cadence:
not worth re-running more often than monthly**; the block has now held across two tests a day apart,
and nothing on our side can influence it. The proposed edge-reachability preflight (a cheap
engine-side probe of a candidate host *before* wiring) would have turned both of these deploy cycles
into one probe — still proposed, still not built, and this is the second time it would have paid.

---

## INDIANA PASS (2026-08-05) — 196 dark of 198. NO WIRE. The DOT publishes potholes, not projects.

**Result: IN unchanged at 2 / 198 pages (1.0%), median 1 record per lit page.** The lowest-covered
state in the country, and the §0c statewide-DOT first move **fails on the merits rather than on
reachability** — a first for this project.

### ⚠️ THE STARKEST WAY TO STATE IT: Indiana has ZERO pages lit by an Indiana source

Its only two lit pages are lit by **`chicago-building-permits` spilling across the state line** —
Hammond `46327` (1 record) and Whiting `46394` (19), both in Lake County within 3 miles of Chicago.
Every other Indiana page, including all 40 in Marion (Indianapolis) and all 33 in Allen (Fort
Wayne), is dark. Nine of ten modelled counties are at literal zero.

### 🔴 INDOT PUBLISHES A MAINTENANCE-DEFECT SYSTEM, NOT A PROJECT REGISTER

INDOT has a real, active ArcGIS Online organisation — **193 owned items, 42 published services**.
Enumerated in full, they are:

**`INDOTGenDef_*` (18 services)** — General Defects: `Pothole`, `Graffiti`, `DeadTree`,
`DamagedGuardrail`, `DamagedFence`, `DamagedSign`, `DamagedCableBarrier`, `Debris`, `Drainage`,
`Striping`, `SignalMalfunction`, `SmallCulvert`, `RoadwayLightOutage`, `WaterPollution`, `Open`,
`Closed`, `RO`, `Other`. **This is a work-order / maintenance-ticket system** — `WRONG_RECORD_CLASS`
for a development tracker; a pothole report is not a project.

**The rest** — `Interchanges`, `ReferencePosts`, `Ref. Posts 100th`, `INDOT_DISTRICT_SUBDISTRICT_UNIT`,
`IR_Units`, `Indiana Mask`, `GIO_COUNTY_BOUNDARY`, `DOTGIS_Railcrossing_INDOT_FRA`, `DBE_from_DW`,
`ITR_*`/`Toll Road Travel Plaza` (toll road ops), `Collector_QA_{Kirk,Lloyd,Marty,Tim}` (field-crew
QA), `EnviroPermit`, `link_tbl` — reference geometry and internal operations.

**There is no capital-project, STIP, TIP or construction-programme layer among them.**

### The one project-shaped trail, followed to its end

INDOT's org contains a **`STIP Project Viewer`** Web Map + Web Mapping Application
(`KSandy@indot.IN.gov_indot`, modified **2017-03-23**). Walking the item → web map →
`operationalLayers` (the Frisco recovery path) yields three backing services:

```
AGOL_AdminBoundaries -> http://gis.in.gov/arcgis/rest/services/DOT/AGOL_AdminBoundaries/MapServer
INDOT_Roads          -> http://gis.in.gov/arcgis/rest/services/DOT/INDOT_Roads/MapServer
STIP_Map - JoinedData-> https://gisq.in.gov/arcgis/rest/services/DOT/STIP_Map/MapServer/0
```

**Both `gis.in.gov` and `gisq.in.gov` FAIL DNS** — "Couldn't resolve host name", all four probes.
The viewer is a nine-year-old application pointing at decommissioned infrastructure. Indiana's
current state ArcGIS Server, `gisdata.in.gov` (live, **ArcGIS Server 11.5**, folders DNR /
DOR_Utilities / Geocode / Hosted / IDEM / IDHS / Incidents / IndianaIndoors / IOT_Visits / Test /
Utilities), **has no DOT folder at all.** The DOT data did not move — it stopped being published.

### Rejected with receipts

| candidate | why |
|---|---|
| `INDOT Projects` (`services5…/INDOT_Projects`) | **3 rows.** Owner `arcgis_svc`, modified **2016**. `SUB_THRESHOLD`. |
| `TIP_Point` / `TIP_Links` | **4 rows.** Owner **`MinaeiN_cdmsmith` — CDM Smith**, a private consultancy, not INDOT. `SUB_THRESHOLD` + not first-party. |
| `CR Projects` / `CR_Projects_view` | Owner **`ewilder@hntb.com_HNTBCorp` — HNTB**, a private engineering firm. Not a first-party publisher. |
| `Community Crossings 2021 Round 2` | Owner `rmlawson2`, a 2021 grant round snapshot. |
| Indianapolis `data.indy.gov` (**651 datasets**) | 31 permit/zoning-titled candidates, and **every one is a historical zoning ORDINANCE document** — the 1948 county ordinance, amendments `67-AO-1`, `75-AO-2`, `97-AO-11` … — with **no REST URL on any of them**. `WRONG_RECORD_CLASS`: legislative text, not filings. |
| Fort Wayne | AGO search returns no permit/planning/development layer. |
| IndianaMap (**554 items**) + statewide permit searches | Only `BZA_and_PC_Cases_in_Richmond` (Wayne County, pop. ~35k) and a `Building Permit Inputs` form owned by `DemotteAdmin` (pop. ~5k). Below any floor. |

⚠️ **Provenance note worth keeping:** a plain `INDOT` search returns 776 items and the four most
project-shaped results are owned by **private consultancies and service accounts, not INDOT** —
HNTB, CDM Smith, `arcgis_svc`, `rmlawson2`. They rank highly because "INDOT" appears in their
metadata. **The word in the title is not the publisher; check `owner` before treating a hit as
first-party.**

### 🛑 INDIANA IS `candidates_exhausted` + `MUNICIPAL_TIER_REQUIRED`

Five enumerated layers, all empty with non-zero denominators (193 INDOT items / 42 services · 554
IndianaMap items · 651 Indianapolis datasets · 281 "INDOT" feature services · a statewide permit
search). **This is the first state where the statewide DOT exists, is active, is first-party and is
reachable — and simply does not publish the class of record we need.** `NO_DOT_PROJECT_REGISTER` is
the honest disqualifier, and it is distinct from every prior DOT rejection, which failed on
reachability, staleness or vocabulary.

**Indiana is not a wiring problem. It is a publication gap**, and no amount of probing on our side
changes that. Recorded so no future session re-runs these five enumerations expecting a different
answer. → reprobe list, low priority.

---

## WISCONSIN PASS (2026-08-05) — 191 dark, one STATEWIDE wire, ALL NINE zero counties lifted

**COVERAGE: WI 20 → 198 of 211 pages (9.5% → 93.8%), dark 191 → 13. The largest single-state gain
of the run. National 5,868 → 6,279.**

**COMPLETENESS: median 140 → 6, p10 1, 27 pages at exactly one record.** Both numbers matter and
they move in OPPOSITE directions — see below.

### Wired

**`wisdot-highway-program-6yr`** — WisDOT's own server (`dotmaps.wi.gov`),
`HIGHWAY_PROGRAM_2_4_6_YEAR` layer 1, the statewide 6-Year Highway Improvement Program. 1,750 rows,
polyline, statewide with no county. Found via **WisDOT's own hub DCAT** — §0u owner check performed
FIRST, before schema.

**1,612 records across 180 ZIPs. 100% point-scope. 0 missing `record_url`, 0 missing coordinates,
0 missing `use_type`, 0 records on any non-WI page.**

### Only layer 1 is wired, and the reason is structural

Layers 0/1/2 have **byte-identical 46-field schemas**, and the table carries its own `LET_2YR` /
`LET_6YR` / `STIP_4YR` membership flags. They are three server-side **views of one table** —
Construction 2-Year **931**, STIP 4-Year **1,221**, Construction 6-Year **1,750**. The flags are
per-row and 931 < 1,221 < 1,750, so the 6-Year view is the superset; wiring more would re-emit the
same `PROJECT_ID` two or three times per page (the ADOT TIP / Houston-plat class).

> **Identical schemas across sibling layers is the signature of a filtered view. Check it before
> wiring a set.**

### ⚠️ `COUNTY` IS RIGHT-PADDED, AND IT PRODUCED A WRONG ZERO ON THE STATE'S BIGGEST TARGET

Values are stored as `'MILWAUKEE'` + 21 spaces. **`COUNTY='MILWAUKEE'` returns 0** — which reads as
*"WisDOT has no Milwaukee projects"* and would have killed the wire for the largest dark county in
the state. `COUNTY LIKE 'MILWAUKEE%'` returns **94**.

The connector trims both sides (Harris County precedent), so this affects **recon, not production**
— but a recon zero from a padded column is **indistinguishable from a real absence**, and it is the
exact `'Box Elder'` vs `'Box Elder County, UT'` wrong-zero class. Re-measured: Milwaukee 94 ·
Brown 56 · Waukesha 40 · Outagamie 33.

### Status — §0l applied to BOTH date fields

`CONTRACT_STATUS` is **single-valued**: `Non-Active` on all 1,750 (confirmed by
`returnDistinctValues`, and a count on that value returns 1,750). Not a vocabulary to map, so
`status_const`.

| | |
|---|---|
| `LET_DATE` future / past | **1,733 / 17** |
| `PROJECT_COMPLETION_DATE <= now` | **0** |

**Nothing in this programme is built** → `proposed` for the whole layer; the other three buckets
deliberately empty.

**Disclosed:** the 17 rows (1.0%) with a past let date could be argued into `approved`. They stay in
`proposed` because none has a past completion date, and **understating a stage is the safe
direction**. This is a *deliberate* difference from `adot-tip-fy2026-2030`, which buckets adopted
TIP entries as `approved`: there the publisher asserts an adopted funding commitment, here the
publisher's own `CONTRACT_STATUS` says the contract is not active. **Both follow the publisher
rather than a house convention.**

### Per-county — every one of the nine zero counties lifted

| county | pages | before | after |
|---|---|---|---|
| Dane | 46 | 20 | 45 |
| **Milwaukee** | 36 | **0** | **36** (100%) |
| Waukesha | 27 | **0** | 25 |
| Outagamie | 21 | **0** | 18 |
| Brown | 17 | **0** | 16 |
| Eau Claire | 15 | **0** | 14 |
| **Racine** | 14 | **0** | **14** (100%) |
| **Washington** | 13 | **0** | **13** (100%) |
| Kenosha | 12 | **0** | 10 |
| Ozaukee | 10 | **0** | 7 |

### 🔑 THE FIRST TIME THE COMPLETENESS DILUTION WAS WATCHED HAPPENING

**Before: 20 lit pages, median 140** — all Dane County/Madison, carried by a deep municipal permit
source. **After: 198 lit pages, median 6.**

The median did not fall because anything got worse. It fell because **178 thin DOT pages joined 20
deep permit pages**, and the median moved to where the mass is. Under a coverage-only scoreboard
this pass is an unambiguous triumph (+178 pages, 9.5% → 93.8%). Under both numbers it is what it
actually is: **Wisconsin went from a one-city state to a broad-and-shallow `DOT_ONLY` state**, and
its next unlock is Milwaukee municipal permits — which would raise the MEDIAN far more than the
page count.

**This is §0s's prediction, observed live rather than inferred from a cross-section.** Stamp:
**`DOT_ONLY`**.

### Vocabulary and geometry

`CONCEPT_DESCRIPTION` has 25 self-describing values (BRIDGE REPLACEMENT/PRESERVATION, PAVEMENT
REPLACEMENT, five RESURFACING bands, RECONDITION, RECONSTRUCTION, SEAL COAT, NEW BRIDGE, BRIDGE
ELIMINATION, MISCELLANEOUS, `To Be Determined`). Measured and recorded, **not** used as `use_type`
— none names a building use → `use_type_const: "Utility"` per the DOT convention. Polyline with no
native lat/lng → `lat: "__lat"`, `lng: "__lng"` (§0n). `return_centroid` deliberately absent
(polyline hard-rejects it — TxDOT). Hub-recorded modified **2026-07-01**, the freshest of WisDOT's
five project datasets.

**13 pages remain dark** — Dane 1, Waukesha 2, Outagamie 3, Brown 1, Eau Claire 1, Kenosha 2,
Ozaukee 3 — rural ZIPs with no programmed highway project inside the 3-mile envelope. Honest empties.

---

## SEVEN-ZERO-STATE PASS (2026-08-06) — AK + HI WIRED, five rejections confirmed

**Scope:** the seven states at exactly **0 lit pages** — NH 247, WV 212, OK 197, ND 155, AK 101,
HI 97, RI 81 = **1,090 pages**. Run as one pass. Four of the seven carried a prior rejection from
the eleven-state pass; per instruction each was **either confirmed in one probe or overturned with
evidence**, never silently re-derived.

### Outcome

| state | pages | prior record | this pass | lit after |
|---|---|---|---|---|
| **HI** | 97 | 🚫 "13 items, 0 project services" | ✅ **OVERTURNED — WIRED** | **85 (87.6%)** |
| **AK** | 101 | 🚫 `NO_TEMPORAL_FIELD` | ✅ **OVERTURNED — WIRED** | **28 (27.7%)** |
| **RI** | 81 | 🚫 `NO_TEMPORAL_FIELD` | 🚫 **HELD, reason replaced** → `NO_LIFECYCLE_VOCABULARY` | 0 |
| **OK** | 197 | 🚫 "no source found" | 🚫 **HELD, receipt upgraded** | 0 |
| **WV** | 212 | 🚫 `candidates_exhausted` | 🚫 **CONFIRMED** | 0 |
| **NH** | 247 | 🚫 no first-party org | 🚫 **CONFIRMED** | 0 |
| **ND** | 155 | 🚫 no first-party org | ✅ **OVERTURNED 2026-08-28** — the org exists | 6 |

**113 pages lit. 977 stay on the EPA facilities floor** — and, importantly, **not because they were
skipped**: every one of the five now has an enumeration receipt, not an inference.

### ✅ ALASKA — `akdot-stip-24-27`

`services.arcgis.com/r4A0V7UzH9fcLVvv/…/STIP_24_27_Final_NewSchema/FeatureServer/0`, owner
`AKDOT_GIS`. **2,282 points.** `Status` sums **exactly** to 2,282 — Approved 1,094 / Draft 591 /
null 316 / Retired 225 / Archived 56 → `proposed:[Draft]`, `approved:[Approved]`,
`exclude:[Retired,Archived]`; the 316 nulls fail closed. No `file_date` (the layer has none), which
is why it was rejected and why that rejection was wrong: **`file_date` is optional and five wired
entries already omit it.**

Deploy-verification probe (99501, the mandated new-host check — a page showing 0 records looks
identical to a legitimately empty page; only the connector report distinguishes *fetched nothing*
from *could not connect*): **fetched 164 → emitted 118**, `quarantined: []`, `no_record_url: 0`,
`geocode_failures: 0`, 20 excluded by status, 26 blank. Go-live: **28 of 101 pages, 909 records,
median 7.**

### ✅ HAWAII — `hdot-active-design-projects`

`services.arcgis.com/HQ0xoN0EzDPBOEci/…/HDOT_Active_Design_Projects_Layer_view/FeatureServer/0`.
**483 polylines** on the `featurePoint()` centroid path. `currentphase` sums **exactly** to 483 —
Design 237 / Construction 212 / Planning 30 / Right of Way 4 → `proposed:[Design,Planning,Right of
Way]`, `approved:[Construction]`. ⚠️ The layer also carries `projectstatus` holding opaque codes
`1`/`2`; it is **deliberately unused** — an opaque-coded value is a hard stop, and a self-describing
alternative existed in the same row.

⚠️ **The prior HI rejection was wrong on the FACT, not the rule** — "13 items, 0 project services"
was an enumeration that missed a live first-party org. Deploy-verification probe (96813):
**fetched 118 → emitted 118**, everything clean. Go-live: **85 of 97 pages, 1,848 records,
median 9.**

### 🚫 RHODE ISLAND — held, reason replaced

Full re-derivation is appended to the RHODE ISLAND section above (§0w). One line: all 15 layers do
carry a status column, 100% populated, summing exactly to every layer count — and every value is
prose restating the funding fiscal year, so there is no lifecycle to map. Also closed this pass:
the `RIDOA` folder enumerated (16 services, Amend26 is the newest STIP) and **`RIDOT/ePermitting`**,
which the prior pass never saw — it is `WRONG_RECORD_CLASS`, the basemap behind a permitting app.

### 🚫 OKLAHOMA — held, but the prior receipt was wrong and is replaced

The record said *"no source found — 2 query shapes → 0 ODOT project services."* **That is not what
is there.** `OKDOT_GIS` is a live first-party org. The rejection stands on what its services
actually contain:

- **`Active_Projects`** — no status column of any kind. Nothing to bucket; fails closed to nothing.
- **`Construction_Updates`** — 120 rows, **every one `YEAR=2022`**. `STALE` by four years.

An upgraded rejection is worth more than a confirmed one: "we found nothing" invites a re-probe
forever, "we found this and it fails on X" is falsifiable.

### 🚫 WEST VIRGINIA / NEW HAMPSHIRE / NORTH DAKOTA — confirmed

- **WV** — `owner:WVDOT_Publisher` re-enumerated: still **64 items, 0 project/STIP services**.
- **NH** — 22 items via `NHGRANIT` (the state's actual GIS clearinghouse, a better query than the
  original `owner:NHDOT` → 0): hub pages, dashboards, story maps, road centerlines. No project
  register.
- **ND** — the project-named hits are owned by **`ulteiginnovation`** (Ulteig, a private
  engineering consultancy) and **`Aleesha`** (an individual account). **§0u: check the `owner`
  before the schema** — a consultancy-owned copy of a public register is not first-party and may
  be a snapshot of any vintage.

### National effect

**6,493 → 6,606 of 12,722 = 51.04% → 51.93%.**

---

## MUNICIPAL TIER — PASS 1 (2026-08-06): ANNE ARUNDEL MD

**Why this pass exists.** The coverage number had reached 51.9%, and the question moved from
*"does a page have anything"* to *"does a page have enough."* Measured across the whole lit
population (1,496 pages under 5 records) the answer is not a discovery problem and not a handful
of thin entries — **it is structural to the source class:**

| dominant source class | lit pages | median records | % under 5 |
|---|---|---|---|
| DOT / transport project register | 3,404 | **8** | 37.9% |
| municipal permit / land-use ledger | 3,202 | **252** | 6.4% |

A **31x median gap**, and **1,290 of the 1,496 thin pages (86%)** are DOT-dominated. A state DOT
publishes a few hundred to a few thousand programmed projects statewide; a city publishes tens of
thousands of permits per year. §0s predicted this shape; this is it measured nationally.

**So the remedy for a thin page is never to improve the DOT entry — it is to add the municipal
tier underneath it.** Anne Arundel is pass 1.

### ⚠️ Correction: MILWAUKEE IS NOT THIN, and was on the work list because of an assumption

Milwaukee was queued as a thin metro. Measured: **36 of 36 pages lit, median 22, 2 pages under 5**
— it is WisDOT's **best**-served county, not its worst. Wisconsin's thin counties are **Dane**
(20 thin, median 5) and **Waukesha** (15 thin, median 3). Do not re-queue Milwaukee as thin.

### 🔧 SCOPED CODE ITEM (not a rejection) — `data.milwaukee.gov` `buildingpermits`

**This source is KNOWN-GOOD and we cannot currently reach it. That is a gap in our connector, not a
defect in the data, and it must not be filed as a rejection** — a rejection means "probed and
unusable," and re-reading it as one would retire the largest known-good source on the board.

| | |
|---|---|
| endpoint | `data.milwaukee.gov` (CKAN), resource `828e9630-d7cb-42e4-960e-964eae916397` |
| rows | **16,685** |
| freshness | dataset modified **2026-08-05** (publisher states monthly cadence) |
| status column | **real** — `Status`, e.g. `Issued`, with a self-describing vocabulary |
| dates | `Date Opened` / `Date Issued`, **ISO** (`2017-02-23 00:00:00`) so they sort lexicographically |
| type column | `Permit Type` (e.g. `Residential Alteration Permit`), plus `Use of Building` |

**The single blocker:** rows carry **only `Address`** (`"2033 S 24TH ST"`) — no ZIP column and no
coordinates — while `sources/ckan.ts::buildWhere` makes the ZIP filter **mandatory**
(`"<zipCol>" = '<zip>'`). There is no configuration that satisfies it.

**Scope of the change:** teach `sources/ckan.ts` the address-only case the arcgis connector already
handles — either the Boulder geocode path (`deps.geocode` + the §GEOCODE_FENCE, which `ckan.ts`
already implements at `normalizeRow`) driven by a `spatial_zip_radius_mi`-style option, or an
address-prefix scope. **`ckan.ts` already has the geocoding half; only the SCOPING half is
missing.** Gated (connector code), so logged rather than attempted.

**Why it is worth doing:** at 16,685 rows it is the largest known-good source we cannot reach, and
it would raise Milwaukee's 36 pages from median 22 into the municipal-tier range — the same shape
as Anne Arundel's 2 → 254.

### ✅ ANNE ARUNDEL — `anne-arundel-commercial-site-plans` + `anne-arundel-subdivision-activity`

The thinnest wired MD county: **27 of 37 pages lit, median 2, 92 records TOTAL**, every one from
the statewide `mdot-sha-project-portal`. Config only, registry **151 → 153**.

Source: the county's OWN ArcGIS Server, `gis.aacounty.org` `OpenData/Planning_OpenData`.
(The `InspectionsPermits` folder on the same host is **token-gated — HTTP 499 "Token Required"** —
and is not used.)

| layer | rows | `STATUS_1`, enumerated live, **sums exactly** | last edited |
|---|---|---|---|
| 4 Commercial Site Plans | 1,395 | Approved 1128 · Active 115 · Inactive 80 · Terminated 72 | 2026-08-04T18:23:55Z |
| 30 Subdivision Activity | 3,201 | Approved 2558 · Inactive 399 · Active 160 · Terminated 78 · null 6 | 2026-08-04T18:57:34Z |

Type vocabularies also sum exactly (1,395 / 3,201). Current filings confirmed present:
`CD-2026-0001`, `-0005`, `-0010`, `-0011`, `-0018`.

**Go-live, measured after deploy + re-cache + materialize:**

| | before | after |
|---|---|---|
| pages lit | 27 / 37 | **37 / 37 (100%)** |
| median records | **2** | **254** |
| pages under 5 | 19 | **0** |
| records | 92 | **10,784** |

**Invariants across all 10,692 Anne Arundel records cache-wide: 0 missing `record_url`,
0 missing coordinates, 0 non-`point` scope.** Bidirectional gate proof with live receipts: the
records ride **MD/Anne Arundel pages ONLY** — 37 ZIPs, and no other county or state anywhere in
the cache. Deploy-verification probe (21401, the mandated new-host check):
`fetched 91 → emitted 86` and `fetched 180 → emitted 149`, **0 quarantined, 0 `no_record_url`,
0 `geocode_failures`, 0 unmapped statuses** on both.

**Five decisions worth not re-deriving:**

1. **Both layers are polygons on the `featurePoint()` path, so `lat`/`lng` map the synthetic
   `__lat`/`__lng`** (§0n). Without it every record returns `scope:"area"` at the report centroid —
   the ADOT defect, where 128 of 129 records were misplaced and the state moved +1 page.
   `return_centroid` is deliberately **NOT** set: this is a classic ArcGIS Server MapServer, which
   silently ignores the param.
2. **The two layers do NOT share a schema** — `PRJ_TYPE` vs `PROJ_TYPE`, `PLN_NAME` vs `SUB_NAME`,
   `PRJ_NUM` vs `SUB_NUM`. Field names were read per layer rather than copied across, which is the
   error the RI pass made in the opposite direction (asserting one schema for 15 layers that had two).
3. **Neither layer is a subset of the other — CHECKED, not assumed** (the Houston plat trap, where
   wiring both would have double-emitted ~25,777 records per page). Their case-number namespaces are
   disjoint: layer 4 is `C1995-0002-00-NC` shaped, layer 30 is `CD-R-2025-0001` shaped.
4. **Subdivision types map to `Development`, NOT `Residential`.** `major`/`minor` are subdivision
   SIZE classes under AA County's rules, not land uses — a major subdivision may be either.
   `Residential` is the intuitive guess and is an assertion the data does not make. `Development` is
   the generic member of the CLOSED six-value `use_type` vocabulary (`lib/map.js::TYPE_EXACT`) and
   renders as the "Other project" circle (Phoenix precedent). The 640 blank + 1 null types are left
   unmapped rather than assigned one.
5. **`FN_APV_DT` maps to `decision_date`, and there is NO `recency_days`.** It is only 832/1,395 and
   1,956/3,201 populated (~60%) because it is the FINAL APPROVAL date — Active and Inactive rows
   legitimately have none. A recency window on it would silently drop **every pending application**,
   which is the record a resident most wants to see. At 4,596 rows total there is no size pressure
   that would justify one. `prelimenary plan` is mapped **verbatim**, publisher's spelling included.

**SETTLED-CONSERVATIVE — founder ruling 2026-08-06. This is NOT an open question; do not
re-raise it as one.** `Inactive` (80 + 399) is bucketed **exclude**, permanently, on the evidence
available. Layer 30's type vocabulary contains `Inactive/Complete Subdivision`, which hints
`Inactive` *might* mean **built** (→ `operating`) — but the county publishes no definition of the
word. **Excluding drops a record; bucketing it `operating` would assert a building exists on a word
we cannot define**, which is precisely what the anti-fabrication directive forbids. A closed
decision with a named trigger, not a loose end: revisit **only** if Anne Arundel County publishes a
definition of the `STATUS_1` vocabulary.

### National effect

**6,606 → 6,667 of 12,722 = 51.93% → 52.41%.**

### Ranked next targets for the municipal tier (measured, not guessed)

| county | pages | lit | thin | median | current source |
|---|---|---|---|---|---|
| Dane WI | 46 | 45 | 20 | 5 | WisDOT only |
| Prince George's MD | 36 | 36 | 17 | 5 | MDOT SHA only |
| Harford MD | 20 | 18 | 16 | 2 | MDOT SHA only |
| Waukesha WI | 27 | 25 | 15 | 3 | WisDOT only |
| Frederick MD | 33 | 15 | 14 | 0 | MDOT SHA only |
| Howard MD | 21 | 16 | 11 | 2 | MDOT SHA only |

---

## MUNICIPAL TIER — PASS 2 (2026-08-06): the six ranked thin counties — 0 of 6 wired

Targets came from the §0s national measurement, not from intuition — the six DOT-only counties with
the most pages under 5 records. **The pass wired NOTHING, and the reason is worth more than a wire
would have been.** Every disposition below carries an enumeration receipt with a positive control.

| county | pages / lit / thin | median | verdict |
|---|---|---|---|
| **Dane WI** | 46 / 45 / 20 | 5 | ⚠️ **ALREADY WIRED** — the premise was wrong; residual thinness is RURAL |
| Prince George's MD | 36 / 36 / 17 | 5 | 🚫 `STALE` — a real 12,231-row ledger that stopped in 2024 |
| Harford MD | 20 / 18 / 16 | 2 | 🚫 `candidates_exhausted` — 203 org items, 0 ledgers |
| Waukesha WI | 27 / 25 / 15 | 3 | 🚫 token-gated server + policy-only hub |
| Frederick MD | 33 / 15 / 14 | 0 | 🚫 `candidates_exhausted` — 207 org items, 0 ledgers |
| Howard MD | 21 / 16 / 11 | 2 | 🚫 `NO_GEOGRAPHY` — 61,857 real permits, no address, no coords |

### ⚠️ DANE WI — I WIRED A DUPLICATE, THE PROBE CAUGHT IT, AND THE REAL FINDING IS UNDERNEATH

**What happened.** I added `madison-current-planning-projects` for the City of Madison's
`Planning/Current_Planning_Projects/MapServer/0`. **`madison-planning-projects` — same URL, same
`{WI, Dane}` coverage — was already in the registry.** The deploy-verification probe on ZIP 53703
returned **two run-reports against the identical `service_url`, each emitting ~228 records**: every
Madison planning case double-counted on every Dane page.

⚠️ **CORRECTION — this section first asserted "nothing reached production", and that was WRONG.**
The claim was made from the fact that no MANUAL re-cache had been run, which is a different
question. **The pg_cron auto-refresh does not stop for a deploy.** It fired during the ~18 minutes
the duplicate was live and contaminated **3 pages**: 53703 (228 orig + 227 dup), 53527 (13 + 13),
53715 (229 + 228). All three were re-cached through the corrected engine and re-materialized;
**cache-wide duplicate records are now 0 across 0 pages**, verified directly.

**A second-order trap worth its own line:** 53715 was contaminated *at the same timestamp as the
fix*. `dev_refresh_collect()` writes whatever is sitting in `net._http_response`, and a response
**fired** during the bad window is still poison when **collected** after it. So: after reverting a
bad registry deploy, **flush the collector, then re-check** — a single pass reports clean while
contaminated responses are still queued behind it. That is how a 2-page blast radius read as
complete when it was really 3.

**Why the guard did not catch it.** The additivity check asserted the new `registry_id` was unique.
That is the wrong key — `registry_id` uniqueness says nothing about what an entry FETCHES, and
engine-v22 exact-identity dedup cannot collapse the copies because they carry different
`source_registry_id` values (the same reason `houston-plat-applications` layer 0 was rejected as a
proven subset of layer 1). Now enforced by **`test/registry-duplicate-service-url.test.mjs`**, which
fails on any two entries sharing a `service_url` without distinct non-empty `extra_where` slices.
The WSDOT `proposed`/`under-construction`/`complete` trio is the legitimate sliced case and is
allowed; the test carries a positive control asserting it still sees that group, so it cannot pass
vacuously. Verified by injecting the exact duplicate: the guard fails, exit 1.

**The finding underneath — and it corrects the premise of the whole pass for this county.** Dane was
never DOT-only. It already carries **2,437 Madison records across 20 ZIPs**. Split by whether a page
is inside Madison's reach:

| Dane pages | count | median records | pages under 5 |
|---|---|---|---|
| carrying Madison records | 20 | **140** | **2** |
| WisDOT only | 26 | **3** | **19** |

**19 of Dane's 20 thin pages are rural ZIPs outside the city ledger's 3-mile envelope.** The
municipal tier already works there, perfectly, everywhere it reaches. Wiring Madison again — which
is exactly what I did — could not have moved a single one of those 19 pages.

**Generalised (§0s corollary): a COUNTY-level thin count conflates two populations that need
different remedies.** Inside the municipality the municipal tier is the answer and may already be in
place; outside it, no city ledger can ever reach, and the remedy is a county-level or township-level
source — or an honest acceptance that rural pages carry the DOT layer and the EPA floor. **Rank
future municipal-tier targets on the thin pages INSIDE a municipality, not on the county total.**

### 🚫 PRINCE GEORGE'S MD — `STALE`, and two traps worth keeping

This is the near-miss of the pass: **a genuinely excellent schema that is 19 months dead.**
`gisdata.pgplanning.org` `Applications/DPIE_Combined_Permits/MapServer/0` "All Permits" — 12,231
points, native `ZIP_CODE_5` **100% populated**, `ESTIMATE_COST`, `WORK_DESCRIPTION`,
`CLASSIFICATION` summing exactly (Commercial 1,221 + Residential 11,010 = 12,231).

**It is `STALE`:** max `APPLICATION_DATE` **2024-12-19**, max `ISSUANCE_DATE` **2024-12-27**, and
`REFERENCE_YEAR` sums to all 12,231 rows with **nothing after 2023** (2023 = 569, 2022 = 1,903,
2021 = 1,745; 2024/2025/2026 = **0**). Fort Lauderdale / Worcester class. → nightly reprobe list.

**Trap 1 — `CASE_STATUS_NAME` IS NOT THE PERMIT STATUS, and it passes every completeness check.**
It sums exactly to 12,231 across 4 legible values (APPLICATION ON HOLD, CORRESPONDENCE SENT 7,574 ·
REFERRED 4,491 · COMPLAINT UNDER INVESTIGATION 141 · APPLICATION INCOMPLETE 25). Mapping it would
have marked ~12,000 **issued and closed** permits as pending. The disproof is a cross-check against
a date field that implies state: **11,857 of 12,231 rows (97%) have an `ISSUANCE_DATE` and 11,027
have a `CLOSE_FINAL_DATE`** — and the crosstab shows those *same* issued rows still reading
"APPLICATION ON HOLD". A permit that was issued and closed is not an application on hold, so the
field describes internal correspondence routing, not the permit. **`CASE_MODE_NAME` is the real
lifecycle** and also sums exactly: CLOSED 10,696 · PERMITTED 918 · ABANDONED 328 · APPLICATION 146 ·
EXPIRED 93 · CANCELED 32 · PENDING 18.
→ **Generalised as §0w's cross-check: when two candidate status fields are both complete, the one
that contradicts a populated decision date is not the lifecycle.**

**Trap 2 — `DPIE_Permits` and `DPIE_Combined_Permits` are the SAME DATA under two service names.**
Both `/0` return exactly **12,231**, and their ordered `PERMIT_NUMBER` samples are byte-identical
(`1-2019-1, 10-2020-1, 10-2023-0, 10002-2018-1, …`). `DPIE_Combined_Permits` layers 1-4 are further
subsets (layer 1 Residential = 11,010, matching `CLASSIFICATION` exactly). The Houston plat trap —
wiring two of these would have double-emitted every permit on every PG page. **Wire layer 0 of one
service only, if it ever refreshes.**

### 🚫 HOWARD MD — `NO_GEOGRAPHY`, and the ledger is otherwise excellent

Found only after three wrong hosts: `gis.howardcountymd.gov` TCP-times-out, the ArcGIS hub domain
404s, and the Socrata search's top hit `s2bd-vjgd` is a **story page** (`viewType: story`), not
data. The real ledger is **`opendata.howardcountymd.gov` `kvz2-j5cj`** — **61,857 rows**, native
`zip`, ISO dates, both vocabularies summing exactly to 61,857 (`category`: RESIDENTIAL 51,100 ·
COMMERCIAL 9,838 · SIGN 918 · MX 1; `type`: ELECTRICAL 22,012 · PLUMBING 15,871 · BUILDING 13,945 ·
HVAC 4,389 · FIRE PROTECTION 4,110 · SIGN 918 · GRADING 612).

**The complete column list is the disqualifier** — `permit_number, category, type, file_date,
permit_type, census_tract, issue_date, city, zip, sewer, water`. **No address column and no
coordinates.** There is nothing to geocode (so the Boulder path is unavailable) and nothing to pin,
so every record would be area-scope and **`app_projects` is point-scope only — the wire would light
zero pages while adding 61,857 unpinnable rows.** Orlando / Somerville class. It also has no status
column (a `status_const` case) and its newest `issue_date` is 2025-11-30, ~8 months stale.
→ reprobe if the county ever publishes an address or point column.

### 🚫 HARFORD · FREDERICK · WAUKESHA — enumerated, with totals as controls

- **Harford MD** — org enumerated by owner, **203 items total**. The only permit-named items are
  **dated 2016 monthly one-offs** ("December 2016 New Construction Permits", …) and a *Subdivision
  Plan Viewer* application; everything else is policy geography (zoning, floodplain, districts,
  subdivision boundaries). No ledger service.
- **Frederick MD** — org `gis_enterprise_fcgmd` enumerated, **207 items total**. All reference
  geography (parcels, centerlines, address points, service areas). The one promising title,
  *Division of Planning and Permitting Public Hearings*, does **not** appear under a
  Feature/Map-Service type filter — it is an app, not a queryable service.
- **Waukesha WI** — the county's own server answers, but **both candidate folders (`LRD`,
  `Services`) return HTTP 499 "Token Required"**, and the public `Hosted` folder carries no
  permit-class service. Its hub DCAT (999 KB, fully parsed) yields only policy layers: County
  Development **Plan**, Plan Amendments, Planned Unit Development polygons.

### The pass in one line

**Five of six counties are thin because no reachable first-party per-record source exists; the
sixth was thin because part of it is rural.** Neither is a weak DOT entry. §0s is confirmed from the
other direction — the municipal tier is the right remedy, it is **supply-limited**, and where supply
exists it is often **already wired**. The next ranked list must be built from thin pages inside
municipalities, and must exclude counties whose municipality already has a source.

---

## WHERE THE WORK ACTUALLY IS — national shape measured 2026-08-06

Measured after the municipal-tier passes, to answer one question: **is coverage near its supply
ceiling, or is there still a lever?** It is not near a ceiling, but the lever is not where the
previous target lists pointed.

### The four bands

| band | pages | share |
|---|---|---|
| **dark** (0 records) | **6,055** | 47.6% |
| deep (25+) | 3,923 | 30.8% |
| thin (1-4) | 1,484 | 11.7% |
| shallow (5-24) | 1,260 | 9.9% |

### Dark splits in two, and only one half is actionable

| | dark pages | counties |
|---|---|---|
| **A. county has NO lit page — no source reaches it** | **3,815 (63%)** | 243 |
| B. county HAS lit pages — this ZIP is an empty envelope | 2,240 (37%) | 225 |

Class B is the Dane pattern at national scale: a source covers the county and no record falls
inside this ZIP's 3-mile circle. **No additional wiring of that source can change a class-B page.**

### Thin splits the same way — and the thin lever IS near its ceiling

| | thin pages |
|---|---|
| county has NO municipal source — potentially wireable | **1,009** |
| county HAS a municipal source — empty envelope, unfixable | **475** |

**475 of 1,484 thin pages (32%) cannot be improved by any wire.** That is the Dane finding
generalised, and it is why "completeness on already-lit pages" is a smaller lever than its headline
number suggests.

### Both levers collapse into ONE task

Class-A dark and wireable-thin are the same job: **find a per-record municipal or county source for
a county that has none.**

> **394 counties have no municipal source. They hold 5,777 pages — 4,768 dark + 1,009 thin —
> which is 45% of the entire national page count.**

**This is the re-derived target list, and it replaces every county ranking above it.** It is built
on "county has no municipal source", never on a county thin-count, because a county thin-count
conflates *not yet wired* with *no ledger will ever reach here* and only the first is actionable.

| state | county | dark | thin | addressable | prior probing |
|---|---|---|---|---|---|
| NY | Suffolk | 107 | 0 | **107** | heavy (deferred: needs ten town wires) |
| NY | Westchester | 74 | 0 | **74** | heavy |
| PA | Lancaster | 56 | 0 | **56** | heavy (hub 404) |
| AL | Jefferson | 32 | 24 | **56** | light |
| NY | Monroe (Rochester) | 52 | 0 | **52** | rejected `NO_TEMPORAL_FIELD` |
| **OK** | **Oklahoma (OKC)** | 52 | 0 | **52** | **city never probed** |
| CA | Alameda (Oakland) | 51 | 0 | **51** | light |
| NJ | Morris | 18 | 33 | **51** | light |
| PA | Bucks | 50 | 0 | **50** | heavy (hub 404) |
| **KS** | **Sedgwick (Wichita)** | 50 | 0 | **50** | **never probed** |
| NY | Albany | 47 | 0 | **47** | rejected (no portal) |
| **WV** | **Kanawha (Charleston)** | 47 | 0 | **47** | **city never probed** |
| **WV** | **Raleigh** | 45 | 0 | **45** | **city never probed** |
| ME | Penobscot | 23 | 22 | **45** | light |
| CA | Contra Costa | 43 | 0 | **43** | light |
| **RI** | **Providence** | 42 | 0 | **42** | **city never probed** |
| NJ | Monmouth / Bergen | 33 | 51 | **84** | light |
| **IN** | **Marion (Indianapolis)** | 40 | 0 | **40** | **city never probed** |
| CA | Sonoma | 40 | 0 | **40** | rejected (no ZIP/coords) |
| **OK** | **Tulsa** | 39 | 0 | **39** | **never probed** |
| OH | Montgomery (Dayton) | 39 | 0 | **39** | heavy — reprobed twice, negative |
| **OR** | **Lane (Eugene)** | 37 | 0 | **37** | **never probed** |
| **NE** | **Douglas (Omaha)** | 35 | 0 | **35** | **never probed** |

### ⚠️ THE GAP IN OUR OWN RECORD — five states closed at the DOT tier only

**NH 247 · WV 212 · OK 197 · ND 155 · IN 196 = 1,007 pages, every one dark, and NOT ONE CITY IN
THEM HAS EVER BEEN PROBED.** The seven-zero-state pass (2026-08-06) tested `OKDOT_GIS`,
`WVDOT_Publisher`, `NHGRANIT` and North Dakota's DOT-adjacent orgs, and Indiana was closed
`NO_DOT_PROJECT_REGISTER`. Every one of those verdicts is correct **about the state DOT** — and
each was then carried in the record as though the state were closed.

It is not. Oklahoma City, Tulsa, Charleston, Indianapolis, Manchester, Concord and Fargo are
untested. **A `NO_DOT_PROJECT_REGISTER` or `candidates_exhausted` verdict scoped to a DOT closes
the STATEWIDE tier and says nothing about the municipal tier.** Mark such states
`DOT_TIER_CLOSED_ONLY` rather than closed.

### The recommendation, stated plainly

**Coverage is NOT near its supply ceiling — 45% of pages sit in counties with no municipal source.
Completeness on already-lit pages is the smaller lever and is partly at its ceiling (475 thin pages
are structurally unfixable).** Highest-value work, in order:

1. **The five DOT-tier-only states (1,007 pages).** Highest confidence, because the search space is
   genuinely unexplored rather than exhausted — and it is our own recording error to correct.
2. **The never-probed metros** in the table above (Wichita, Omaha, Eugene, Providence, Tulsa,
   Indianapolis, Charleston) — 0-3 prior mentions each in this document.
3. **Deprioritise the heavily-probed heads** (Suffolk, Westchester, Lancaster, Bucks, Dayton,
   Rochester, Albany, Sonoma) — all carry documented rejections; re-probing has low expected yield
   and Dayton has already been reprobed twice, negative.

---

## 🔁 RETROACTIVE AUDIT — `DOT_TIER_CLOSED_ONLY` applies to TWELVE states, not five

**The verdict was scoped wrong, not the probe.** Testing `OKDOT_GIS` and recording "Oklahoma
closed" is a scope error in the conclusion: the probe answered *"does the state DOT publish a
project register?"* and the verdict was written as *"does Oklahoma publish anything?"* Oklahoma
City and Tulsa had never been contacted. Same shape as scoping a session to a row range and
reporting on the table.

**Audited by measurement, not by reading past notes** — a state qualifies when **no municipal
(non-DOT) source lands a single record on any of its pages**:

| state | pages | pages with ANY source | pages with a MUNICIPAL source | prior verdict rested on |
|---|---|---|---|---|
| NJ | 359 | 267 | **0** | NJDOT STIP wired; municipal recon rejected at *county/state* level |
| ME | 273 | 171 | **0** | MaineDOT wired |
| **NH** | **247** | **0** | **0** | `NHGRANIT` / `owner:NHDOT` only |
| IA | 225 | 60 | **0** | IowaDOT wired |
| VT | 212 | 120 | **0** | VTrans wired |
| **WV** | **212** | **0** | **0** | `owner:WVDOT_Publisher` only |
| **OK** | **197** | **0** | **0** | `OKDOT_GIS` only |
| **ND** | **155** | **0** | **0** | DOT-adjacent orgs only |
| AK | 101 | 28 | **0** | AKDOT STIP wired |
| HI | 97 | 85 | **0** | HDOT wired |
| **RI** | **81** | **0** | **0** | RIDOA STIP + RIDOT folder only |
| **IN** | **198** | 2 | 2 ⚠️ | INDOT `NO_DOT_PROJECT_REGISTER` |

**Total: 12 states, 2,357 pages** — more than double the five originally identified.

⚠️ **Indiana is on the list despite showing 2 municipal pages.** Those 2 are
`chicago-building-permits` bleeding across the state line into 46394/46327. **No Indiana
municipality has ever been probed.** The lesson: *"has a municipal source"* must be read as
*"has a municipal source **of its own**"* — a neighbouring metro's 3-mile envelope crossing a
border is not municipal coverage of that state.

**The stamp's meaning:** `DOT_TIER_CLOSED_ONLY` closes the **statewide** tier and asserts nothing
about the municipal tier. It is NOT a rejection of the state. Six of the twelve (NJ, ME, IA, VT,
AK, HI) additionally carry a working DOT wire and were already stamped `DOT_ONLY` — that stamp
described *composition*; this one describes **what was actually tested**.

---

## MUNICIPAL TIER — PASS 3 (2026-08-06): the DOT_TIER_CLOSED_ONLY states + the never-probed metro heads

**0 of 9 targets wireable.** Every one is closed below with an enumeration receipt, so the next
session inherits a closed question rather than a gap. The forecast held: municipal supply in
mid-size metros is thinner than page counts imply.

**Scope:** the five states closed on a DOT rejection alone (NH 247 · WV 212 · IN 196 · OK 197 ·
ND 155 = 1,007 pages) plus the never-probed metro heads (Charleston 47 · Wichita 50 ·
Providence 42 · Indianapolis 40 · Tulsa 39 · Eugene 37 · Omaha 35).

### Verdicts

| target | verdict | receipt |
|---|---|---|
| **Indianapolis** (Marion IN) | 🚫 `candidates_exhausted` | `data.indy.gov` DCAT parsed in full — **651 datasets, 0 permit ledgers** |
| **Providence** (RI) | 🚫 `STALE` | `data.providenceri.gov` Socrata, 200 views — only permits asset is `ufmm-rbej` **"…Permits 2009-2018"** |
| **Omaha** (Douglas NE) | 🚫 `WRONG_RECORD_CLASS` | DOGIS `Accela_Dynamic` is inspector/fee **AREAS** + parcels + zoning, not permits |
| **Oklahoma City** | 🚫 `EDGE_EGRESS_BLOCKED` | `data.okc.gov` **403**, `gis.okc.gov` serves an **Incapsula** JS challenge |
| **Tulsa** | 🚫 no machine catalog found | `opendata.cityoftulsa.org` + `maps.cityoftulsa.org` DNS-fail/404 |
| **Wichita** (Sedgwick KS) | 🚫 no machine catalog found | `opendata.wichita.gov` serves HTML (not a Hub DCAT); `gis.wichita.gov` is an HTML SPA |
| **Charleston** (Kanawha WV) | 🚫 no first-party org | `owner:CityofCharlestonWV` / `owner:CharlestonWV` → **total 0** |
| **WV statewide (2nd try)** | 🚫 `WRONG_RECORD_CLASS` | `services.wvgis.wvu.edu` `Applications` = DNR fishing/hunting/trails |
| **Fargo / Bismarck (ND)** | 🚫 unreachable | `gis.fargond.gov` **SSL peer certificate failure** |
| **Manchester NH** | 🚫 unreachable | `gis.manchesternh.gov` DNS-fail |

### ⚠️ The discovery instrument failed loudly, and that is worth recording

**Unscoped `sharing/rest/search` degenerated to `total: 10000` and returned CALGARY's
`Building_Permits` as the top hit for BOTH "Manchester NH / Nashua NH building permits" AND
"Bismarck / Fargo building permits".** That is the documented cross-org lookalike trap firing
twice in one batch — and the `total: 10000` is the tell: the query matched essentially the whole
public corpus, so the ranking is meaningless.

The same batch returned Goddard/Maize **suburbs** for "Wichita permits", medical-marijuana
**dispensary** maps for "Tulsa permits", and a personal account (`Nataliya1`) for "Omaha permits".

**Standing answer, reinforced: an unscoped AGO keyword search is a LEAD GENERATOR, never
evidence.** A rejection may only be written from (a) an `owner:`/`orgid:`-scoped enumeration with
its total as a control, or (b) a machine catalog (DCAT / Socrata `views.json` / CKAN
`package_search`) parsed in full. Every rejection in the table above rests on one of those two;
none rests on a keyword search.

### What this pass actually establishes

**These are not "unexplored" any more, and that was the point of running it.** The bet was that
unexplored ≠ exhausted; the result is that seven of these markets are now exhausted at the
city tier, and three are blocked by infrastructure (WAF, SSL, DNS) rather than by absence — those
three go to the **nightly reprobe list**, because a WAF rule or an expired certificate is exactly
the kind of thing that changes.

**The five `DOT_TIER_CLOSED_ONLY` states remain dark (1,007 pages) — but the stamp is now
earned rather than assumed.** Their capitals and largest cities have been contacted and
enumerated. The residual candidates are second-tier cities (Huntington WV, Fort Wayne IN,
Evansville IN, Nashua NH, Concord NH, Norman OK, Grand Forks ND), which on this pass's evidence
are less likely to publish than the capitals that already failed.

---

## MUNICIPAL TIER — PASS 4 (2026-08-06): the six DOT_TIER_CLOSED_ONLY states WITH a metro

**1 of 7 wireable — Burlington VT.** The other six are closed below with receipts. Scope was the
1,267 pages in NJ · ME · IA · VT · AK · HI, chosen over the 892 in states with nothing on the
reasoning that a metro in a state where only the DOT tier was tried beats a second-tier city in a
state whose capital already failed.

| target | verdict | receipt |
|---|---|---|
| **Burlington VT** | ✅ **WIRED ×2** | OpenGov Building 141,701 + Zoning 35,668, fresh 2026-04-27 |
| **Honolulu** | 🚫 `STALE` **by the publisher's own statement** | see below |
| **Anchorage** | 🚫 no machine catalog | `data.muni.org` = SharePoint HTML; `gis.muni.org` 404 |
| **Des Moines** | 🚫 unreachable | `maps.dsm.city` = city website HTML; `gis.dsm.city` DNS-fail |
| **Portland ME** | 🚫 blocked | `gis.portlandmaine.gov` **403**; `data.portlandmaine.gov` no DCAT |
| **Newark** | 🚫 wrong platform | `data.newarknj.gov` answers with a **Tableau** `tsResponse`, not a data API |
| **Jersey City** | 🚫 no portal | `data.jerseycitynj.gov` 404 ("Huwise" shell) |

### ✅ BURLINGTON VT — `burlington-vt-building-permits` + `burlington-vt-zoning-permits`

Full evidence in the entries' `_receipts`. The three things worth surfacing:

1. **Found by parsing the Hub DCAT in full — 123 datasets as the control.** No keyword search was
   used anywhere in this pass (§0x).
2. **§0l-b was run BEFORE mapping, and it CONFIRMED the field rather than refuting it** — the
   opposite outcome to Prince George's, which is what makes the check worth running both ways.
   `DateCompleted IS NOT NULL` → **Closed 124,826 + Stopped 2,632 and ZERO "Open."** Status and
   date agree; every completed record is Closed/Stopped and no Open record carries a completion
   date.
3. **`Open` → `proposed`, not `approved`** — deliberately conservative. The layers are titled
   *"Applications AND Permits"* and mix pre-decision applications with issued permits, so "Open"
   does not assert a permit was granted.

`PermitStatus` sums exactly on both layers (141,701 and 35,668). `PublicUrl` is a real per-record
OpenGov URL (`burlingtonvt.portal.opengov.com/records/336809`) → record precision, verified not
templated. Latitude **and** PublicUrl non-null on **141,701 / 141,701 = 100%**. The sibling
`OpenGov_Fire_Marshal` layer is deliberately **not** wired — fire-marshal inspections are the
trades/inspection noise class dropped at source in the WA/MN/IL passes.

### 🚫 HONOLULU — the cleanest rejection this project has recorded

`data.honolulu.gov` Socrata, 400 views enumerated. The permit ledger exists and is substantial —
`4vab-c87q` **"Building Permits - January 1, 2005 through June 30, 2025"**, with real
`issuedate`, `occupancygroupassessed`, contractor and valuation columns.

**It disqualifies itself in its own description, verbatim:**

> *"This file is a **static view** of Building Permit data. This snapshot of data is an extract
> from the source database as of the moment of the snapshot's creation. **A snapshot does not
> reflect changes that occur in the live data source.**"*

The publisher states it never updates. Combined with the title's June-30-2025 bound (~13 months
stale at probe time) this is `STALE` by construction, not by neglect — and it is the engine-v14
"a tracker is worthless if it's a frozen snapshot" principle refusing a source rather than
producing one. Honolulu's catalog carries only periodic snapshots of this shape (2010-2016,
2016, 2005-2017, 2005-2025). → nightly reprobe list, in case a live view is ever published.

### The three infrastructure blocks stay OPEN, not closed

Portland ME (**403**), Des Moines (**DNS**) and — from pass 3 — Oklahoma City (**Incapsula WAF**),
Fargo (**SSL**), Manchester NH (**DNS**), Tulsa (**DNS**) are **not** rejections of the data.
A firewall rule, an expired certificate or a moved hostname changes without announcement, which is
exactly what the nightly reprobe list is for. Distinguish these from Honolulu/Indianapolis/
Providence, where the publisher was reached and the answer was no.

### BURLINGTON GO-LIVE — measured, and the sizing took three probes to get right

**The wire is a COMPLETENESS win, not a coverage win. It lit 0 new pages.** Chittenden's lit count
is unchanged at 14 of 18; what changed is depth, and the split is the Dane pattern reproduced
exactly:

| Chittenden pages | count | median records | thin |
|---|---|---|---|
| carrying Burlington records | **6** | **2,983** | **0** |
| VTrans only | 12 | **1** | 12 |

17,256 Burlington records across 6 ZIPs. **0 missing `record_url`, 0 missing coordinates,
0 non-`point` scope.** The 12 VTrans-only pages are outside the city ledger's 3-mile reach and no
Burlington wiring can move them — §0s corollary, second confirmation.

⚠️ **National went 6,667 → 6,697 in this window, and that +30 is NOT attributable to this pass.**
The pg_cron auto-refresh runs continuously and touched other states meanwhile. Burlington's
contribution is **0 pages lit, 6 pages deepened**. Stating it any other way would credit this wire
with work it did not do.

#### The sizing is the transferable lesson: THREE probes, each one correcting the last

| `recency_days` | result |
|---|---|
| *(absent)* | **TIMEOUT at 150 s** — unbounded fetch of ~141k wide rows |
| 1095 | HTTP 200, but **`max_rows` cap hit on BOTH layers** (`fetched=20000`, `quarantined=1` each) and a **32.75 MB** row — ~6× the worst known page |
| **365** | `fetched` 3,131 + 896, **cap not hit, 0 quarantined**, 3,944 records, **3.29 MB** ✅ |

**A small city is a DENSITY problem, not a volume problem, and that is counter-intuitive.** In a
45k-population city the 3-mile envelope encloses essentially the entire municipality, so *every*
record in a 20-year ledger lands on *every* city page. Dense-metro sources are usually safer here,
because a 3-mile circle is a small fraction of the city.

**Two things a future session must not repeat:**
1. **A 200 is not a pass.** The 1095 probe returned 200 and looked healthy; the defect was visible
   only in `quarantined: 1` (the `max_rows` note) and the response size. **Read `quarantined` and
   the byte size on every new-host probe, not just the status code.**
2. **`max_rows` truncation is silent in the records and loud in the report.** 20,000 of ~40,000
   matching rows were emitted with no error — the connector's own truncation note is the only
   signal, which is exactly why it exists.

---

## THE THREE REMAINING LEVERS — measured 2026-08-06, before choosing

Coverage is supply-limited (§0y). These are what is left, sized against each other rather than
argued.

### Lever 1 — COMPLETENESS on lit pages

2,765 pages sit at 1-24 records. **They split on whether their county already has a publisher:**

| | thin (1-4) | shallow (5-24) | total |
|---|---|---|---|
| county HAS a municipal source | 470 | 602 | **1,072** |
| county has NONE | 1,017 | 676 | **1,693** |

**Only the 1,072 are meaningfully actionable, and even they need a SECOND municipality wired inside
an already-served county** — the same supply problem §0y just closed, one notch easier because the
county demonstrably has publishers. The 1,693 need the municipal source that does not exist.

### Lever 2 — THE REPROBE LIST

**Sized honestly by splitting BARRIERS from ABSENCES**, because only one of them can lift:

| | pages | dark | thin/shallow |
|---|---|---|---|
| **true barrier** (WAF · SSL · DNS · 403 · stalled feed) | **791** | 224 | 236 |
| genuine absence (no org, wrong record class, static snapshot) | 300 | 225 | 53 |

Biggest single barrier: **El Paso TX, 145 pages** behind a WAF that 403s the edge runtime while
answering pg_net with a 200. Then Worcester MA 99 (stalled), Miami-Dade 80, Hillsborough FL 58,
Jackson MO 57, Broward 55, Oklahoma OK 52.

⚠️ **The yield is real but NOT IN OUR CONTROL.** A WAF rule relaxing, a certificate being renewed
or a stalled feed resuming are things that happen *to* us. The correct posture is what is already
in place — cheap nightly reprobes — not a pass.

### Lever 3 — QUALITY on what is already live

**2,827,392 live development records.** Defect rates:

| defect | records | share |
|---|---|---|
| `use_type = 'unclassified'` | **385,527** | **13.6%** |
| no `submitted_at` | 86,692 | 3.1% |
| no coordinates (area scope) | 58,494 | 2.1% |

`unclassified` is a **literal stored value**, verified distinct from the deliberate generic bucket
`Development` (721,101 records) — the two are not confused in this measurement.

**It is extremely concentrated. FOUR registry entries carry 79.1% of it:**

| entry | records | unclassified | % of entry | share of all |
|---|---|---|---|---|
| `dekalb-county-building-permits` | 290,137 | 125,184 | 43.1% | **32.5%** |
| `overland-park-building-permits` | 158,698 | 78,590 | 49.5% | **20.4%** |
| `arlington-issued-permits` | 73,232 | 62,323 | 85.1% | **16.2%** |
| `missoula-addresses-with-permits` | 71,835 | 38,809 | 54.0% | **10.1%** |

138 pages carry the top-4 defect; 1,322 pages carry some unclassified record. **`use_type` drives
the pin SHAPE on all three map views**, so an unclassified record renders as a generic circle
instead of its real category — a visible, resident-facing defect on pages that are *already live*.

⚠️ **Two of my own entries are 100% unclassified by choice** — `burlington-vt-building-permits`
(13,327) and `burlington-vt-zoning-permits` (3,929), 4.5% of the total. Their `_receipts` record
the reason (no bounded vocabulary; free prose), so they are honest rather than defective — but they
belong in this table for completeness, not hidden from it.

### Recommendation

**Lever 3.** It is the only one of the three that needs **no discovery, no new source, and nothing
outside our control**, and it is the only one whose fix is bounded and known in advance: add a
`type_map` to four registry entries after enumerating each vocabulary live. It also acts on records
already rendering to residents, rather than on pages that may never exist.

Lever 1 is a smaller, harder version of the problem §0y just closed. Lever 2 is already handled
correctly by the nightly reprobe and cannot be accelerated by effort.

**Minor hygiene found while measuring:** `type` carries near-duplicate casings — `Roads &
infrastructure` 8,978 vs `Roads & Infrastructure` 483; `Civic/Public` 68,890 vs `Civic` 861; and
lowercase singletons (`commercial` 2, `industrial` 1, `research` 1). ⚠️ **CORRECTED 2026-08-06 — my
claim that "these likely miss `TYPE_EXACT` and fall through to keyword guessing" was WRONG.**
`normType(s)` is `String(s||'').trim().toLowerCase()` (`lib/map.js:441`) and every `TYPE_EXACT` key
is lowercase, so BOTH casings of each pair resolve identically. There is no defect here and no
change was made. Recorded rather than deleted, because "likely" was doing the work of a check that
took one file read — **read the normalizer before calling a casing difference a defect.**


---

## LEVER 3 EXECUTED — two wrong-column defects and one genuine widen (2026-08-06)

Scope: the four entries carrying 79.1% of all `unclassified` records. **Config only — no connector,
engine or schema change.** Protocol followed exactly: read the top unmapped values **with example
titles** BEFORE deciding, then report the drop-vs-widen split, then enforce.

**Split: 0 dropped · 3 fixed · 1 confirmed settled and left alone.** Two of the three were not
mapping gaps at all — they were the **wrong COLUMN**, the Columbus class.

### `arlington-issued-permits` — CONFIRMED SETTLED, NOT RE-DERIVED

Its 85% is the `MainUse` **null rate**, not a mapping gap (Rule 6 — data absence, not mapping
deficiency). One probe to confirm it still holds, per instruction:

| | null/empty | of | rate |
|---|---|---|---|
| recorded previously | 16,198 | 18,897 | 85.7% |
| probed 2026-08-06 | **16,176** | **18,904** | **85.6%** |

Materially unchanged. No change made. Cache-side figure for the same entry: 62,374 unclassified of
73,279 = 85.1%.

### `dekalb-county-building-permits` — WRONG COLUMN (Columbus class)

`type_source` was `WorkTypeDescription`. The value that exposed it: a row reading
`WorkTypeDescription='Fire Marshal Special Work type'` while the SAME row carries
`occupancyType='D-RETL'`, `applicationName='Marc Allen Jewelers'`, and comments describing a
storefront refit. `WorkTypeDescription` is the **review step**, not the project's use.

Switched to `OccupancyTypeDescription` — 39 distinct values summing **exactly to 91,357** (the layer
count), populated **91,321 / 91,357 = 99.96%**. `type_map` replaced with **37 keys** summing
**exactly to 91,321** (39 distinct minus null and empty). Enforcing the old column's narrow
whitelist instead would have been the Columbus mistake.

### `overland-park-building-permits` — WRONG COLUMN (same class)

`PermitType` carries **three** values (Building (Mech/Elec/Plumb) 6,136 / Building (Residential)
5,697 / Building (Commercial) 1,255) — 46.9% of the layer was unmappable **by construction**, not
by omission. `WorkClass` on the same rows carries **38** self-describing values summing **exactly
to 13,088 with ZERO nulls**. Sampled proof that PermitType is a department bucket while WorkClass is
the work: `PermitType='Building (Mech/Elec/Plumb)'` with `WorkClass='Electrical Service'` /
`Description='New panel and meter'`. Switched; all 38 mapped.

### `missoula-addresses-with-permits` — GENUINE WIDEN (checked, not assumed)

Checked for a better column FIRST, because two of three siblings turned out to have one. The layer
publishes **exactly three fields** — `B1_PER_TYPE`, `Address`, `RecordStatus`. There is no better
column, so this one really is a narrow whitelist.

The 8 unmapped values are trades: **Mechanical 23,830 · Electrical 21,702 · Plumbing 15,388**,
sampled at residential addresses. **Widened to `Utility`, not dropped** — dropping removes records
residents can already see, and the entry ALREADY maps its own siblings (Utility Excavation,
Right-of-Way) to `Utility`, so dropping would have been internally inconsistent as well as lossy.
Fence/ADA/Roofing/Revision/Board Review → `Development`. 10 → **18 keys**, summing **exactly to
121,854**.

**Density checked and does NOT apply.** 71,835 records over 10 ZIPs is ~7,000/page — the Burlington
shape — so it was measured rather than assumed: heaviest page **59812 at 1.59 MB / 16,528 sites**,
under the working ceiling. No `recency_days` change.

### Baseline pinned before deploy (cache-side, `use_type='unclassified'` literal)

| entry | records | unclassified | rate | ZIP pages |
|---|---|---|---|---|
| `dekalb-county-building-permits` | 289,971 | 125,148 | 43.16% | 61 |
| `overland-park-building-permits` | 165,688 | 84,061 | 50.73% | 38 |
| `missoula-addresses-with-permits` | 71,835 | 38,809 | 54.03% | 10 |
| **total (re-cache set)** | **527,494** | **248,018** | **47.02%** | **109** |

`arlington-issued-permits` is excluded from the re-cache set — settled, unchanged.

⚠️ **The measurement metric is the literal stored string `use_type = 'unclassified'`, NOT an empty
value.** A first attempt measured `coalesce(use_type,'') = ''` and returned **0 across all three
entries** — a clean-looking zero from the wrong predicate, exactly the §0s class. The positive
control that caught it was grouping `use_type` and reading the actual distribution, where
`unclassified` appears as a stored value alongside `Development` / `Residential` / `Utility`.

### Verification before commit

- `registry_id` order unchanged; no unintended field touched (**programmatic assert**, not an
  eyeballed diff — `registry_id` uniqueness alone is the wrong key, per the Madison guard)
- every emitted `use_type` value hits `TYPE_EXACT` — no fallthrough to keyword guessing
- duplicate-`service_url` guard green
- full unit suite green (87 files)


---

## WRONG-COLUMN REGISTRY AUDIT (2026-08-06) — the first result is one of my own entries

Ran after Lever 3, over all **156** registry entries, on the question Lever 3 raised: *how many other
entries point `type_source` at the wrong column, or at no column at all?*

**Structural audit (offline, reads the shipped registry):**

| class | entries | meaning |
|---|---|---|
| A — no `type_source` AND no `type_map` | **44** | emits 100% `unclassified` by construction |
| B — `type_source` set, no `type_map` | **1** | `houston-plat-applications` (`AppCode`) — map can never fire |
| C — `type_map` set, no `type_source` | **0** | no dead maps |

Only **12** class-A/B entries actually produce records today; the rest are DOT project registers with
no surface yet. Each of the 12 was probed live (`?f=json` field list via pg_net) to ask the one
question that matters: **does a usable type column exist that was never wired?**

### FOUND — `burlington-vt-building-permits` + `burlington-vt-zoning-permits` (17,256 records, 100% unclassified)

**These are my own entries, and their `_receipts` claimed "no bounded vocabulary; free prose."
That was wrong.** The layer publishes **`PrimaryLUC`** — a **27-value self-describing** assessor
vocabulary (`R1 - Single Fam`, `C - Commercial`, `I - Industrial`, `RA - Apartments`, `UE - Utility
Elec` …), populated on ~97% of rows. I recorded an absence I had not checked for.

20 values that STATE A USE are mapped → Residential / Commercial / Industrial / Utility.
Unwindowed-scope coverage (Rule 13 — the probe was `where=1=1`, wider than the entries' 365-day
window, so these are **not** a prediction of the post-deploy rate): building **121,255 / 141,701**,
zoning **31,499 / 35,668**; both unmapped remainders reconcile to the layer total exactly.

**Failing closed on purpose:** `E - Exempt`, `EL - Exmpt Land`, `TE - Partl Exempt` state a **tax
status, not a use** — a partial exemption can sit on an ordinary house, so Civic/Public would be an
inference. `F - Farm` / `FL - Farmland` state agriculture, for which `TYPE_EXACT` has no member.
**Mapping those to `Development` would buy nothing real** — `development` and `unclassified` are BOTH
in `GENERIC_EXACT` (`lib/map.js:334`) and render identically, so it would look like coverage while
changing no pin on any map view.

### REJECTED WITH RECEIPTS — the other ten

- **`clv-planning-cases`** (7,653) — **two** candidate columns, both rejected. `USETYPE` is the
  Arlington class: **260,008 of 275,595 rows blank (94.3%)** — data absence, not a mapping gap.
  `TYPE` is fully populated (26 values, sums exactly to 275,595) but is **opaque codes** — `TMP`,
  `SDR`, `VAC`, `ZON`, `EOT`, `WVR`, `ROC` — which the autonomy grant bars, and they describe the
  *application* (variance, vacation, general-plan amendment), not the use.
- **`detroit-demolition-permits`** (789) — no type column; `work_description` is free prose. The
  whole layer IS one use, so a `type_const` would fix it — but that is a **connector change**, gated.
- **`irving-development-permits`** (824) — layer publishes only `Permit`, `Project`, `Status`.
- **`madison-planning-projects`** (2,433) / **`clark-county-active-projects`** (909) /
  **`provo-planning-applications`** (195) — free-prose description fields only.
- **`butler-county-ks-permits`** (1,204) — no single type column; type is spread across separate
  boolean-ish flags (`buildingpermit`, `solarpermit`, `buildingsiteonlypermit`). Deriving one is a
  connector change, gated.
- **`fort-worth-zoning-cases`** (54) — has `ZONING_TO` / `FUTURE_LAN`; below any useful threshold.
- **`houston-plat-applications`** / **`harris-county-plats`** — real class-B/A defects but **zero
  surface** (Harris has one modeled ZIP, in Conroe). Logged, not fixed.

**Standing answer this produced: an entry's own `_receipts` claim of "no usable column" is a LEAD,
not a fact — re-probe the field list before trusting it, including when you wrote it.** The
structural audit (`type_source` present? `type_map` present?) is cheap, runs offline against the
shipped registry, and is what surfaced this; run it whenever a new entry is added.


---

## READ-ONLY PASS during the 2026-08-06 GitHub Actions incident (no runs available)

Four investigations that need no CI. **Nothing here is fixed — this is a staged queue.**

### 1. BARRIER REPROBE SWEEP — 0 of 16 recovered, and a rule about the instrument

Positive control passed (Fort Worth's live layer answered 200), so the sweep provably ran.
Every stalled feed matches its recorded date **to the exact day** — that agreement is the
control proving the right field was read, not a coincidence:

| target | recorded | re-probed 2026-08-06 | verdict |
|---|---|---|---|
| St. Paul | 2025-06-30 | **2025-06-30** | stalled 13 mo |
| Worcester | 2025-09-09 | **9/9/2025** | stalled 11 mo |
| Syracuse | 2025-08-16 | **2025-08-16** | stalled 12 mo |
| McKinney | Sep 2023 | **2023-09-26** | stalled 2.8 yr |
| KCMO `ntw8-aacc` | 2025-05-09 | **2025-05-09** (`applieddate`) | stalled 15 mo |

Also: Aurora still DNS-dead · Douglas CO still 500 CONT_0001 · Frisco alt host still TLS-timeout ·
El Paso Accela now **404 (service gone)** · **Fort Lauderdale is now WORSE than stalled — the
MapServer itself 500s "Service OpenData/Permits/MapServer not found"** (was: stalled 2021-01-05).
Denton's layer is alive but rejects `max(IssueDate)` (HTTP 400) — freshness unresolved this pass,
recorded as unverified rather than guessed.

⚠️ **NEW STANDING ANSWER — THE REPROBE LIST CANNOT SETTLE THE EDGE-EGRESS CLASS, AND MUST STOP
PRETENDING TO.** The three largest barriers by page count — **El Paso TX (145 pages),
Miami-Dade (80), Hillsborough/Tampa (58) = 283 pages** — were each diagnosed as blocked
*specifically because pg_net gets 200 while the Supabase edge runtime gets 403 or times out*.
The sandbox's only egress IS pg_net. So probing them from here **answers a different question**
(Rule 13) and a 200 is not evidence of recovery — it is the expected reading in both the broken
and the fixed state. **Those 283 pages are gated behind a deployed-engine smoke test, not behind
a probe**, and no amount of sweeping will resolve them. Only re-probe them from CI.

### 2. THIN PAGES RANKED BY MUNICIPAL ENVELOPE (not county total)

County totals conflate "the city ledger is not wired" with "no city ledger will ever reach here."
Ranked instead on the **place** parsed from each ZIP page's own name (`"<place> (<ZIP>)"`),
0 unparseable of 12,722.

**2a. Entirely dark municipalities — each needs THAT CITY's own permit ledger. Nothing else will do:**

| pages | municipality | county |
|---|---|---|
| 38 | **Oklahoma City** | Oklahoma OK |
| 36 | **Indianapolis** | Marion IN |
| 30 | **Omaha** | Douglas NE |
| 28 | **Tulsa** | Tulsa OK |
| 27 | **Wichita** | Sedgwick KS |
| 26 | **Dayton** | Montgomery OH |
| 25 | **Rochester** | Monroe NY |
| 16 | Fort Wayne IN · 15 Toledo OH · 14 Oakland CA · 14 Rockford IL · 13 Jackson MS |
| 12 | Shreveport LA · Albany NY · Charleston WV · Columbia SC |
| ≤11 | Boise ID · Irvine CA · Harrisburg PA · Berkeley CA · Providence RI · Springfield MO |

**2b. Partially-lit municipalities — and the attribution that splits them in two.** Being
"partly lit" does NOT mean the city's own source works. Checking WHICH source lights the healthy
pages separates two different problems that look identical in the totals:

*CONFIG / GEOMETRY — the city's OWN source works, yet its own pages are dark. This is the real
completeness queue:*

| municipality | dark | thin | lit by | best page |
|---|---|---|---|---|
| **New York (Manhattan)** | 23 | 9 | `nyc-dobnow` 75 pages + `nyc-dob-permit-issuance` 66 | 1,278 |
| **Minneapolis** | 14 | 0 | `minneapolis-ccs-permits` 28 pages / 44,431 rec | 3,008 |
| **Cincinnati** | 14 | 2 | `cincinnati-building-permits` 30 pages | 442 |
| **Buffalo** | 12 | 0 | `buffalo-building-permits` 17 pages | 90 |
| Atlanta 7 · Brooklyn 6 · Pittsburgh 3+6 · Tucson 3+6 · Grand Rapids 0+9 | | | | |

*SUPPLY — "lit" is only SPILLOVER from a neighbouring source; the city itself has nothing:*

| municipality | dark | what actually lights it | what it needs |
|---|---|---|---|
| **Baltimore city** | 12 | `baltimore-county-permits` (7 pp) + `mdot-sha` (12) + **Anne Arundel** (2) | Baltimore CITY ledger (the open DECISION NEEDED) |
| **Saint Paul** | 11 | **`minneapolis-ccs-permits`** 6 pp — Minneapolis's 3-mi circles spilling over | St Paul's own (confirmed stalled 2025-06-30) |
| **Orlando** | 8 | `fdot-active-construction-projects` only — DOT tier | Orlando's own (rejected: ungeolocatable) |
| **Tampa** | 1+7 | DOT/county only | Tampa's own (WAF-blocked to edge) |

**Minneapolis lighting six SAINT PAUL pages is the sharpest single result here** — it is the
`spatial_zip_radius_mi` circle reaching across a city line, and it is exactly why a county-level
or even a place-level count overstates coverage unless you attribute the source.

✅ Incidental confirmation: **`nyc-dob-permit-issuance` now contributes 2,897 records across 66
pages.** The `recency_expr` fix for its MM/DD/YYYY text dates (2026-08-02) worked — it had
previously placed ZERO records ever.

### 3. WRONG-COLUMN AUDIT, CONTINUED — one confirmed, the rest classified

Same shape as DeKalb / Overland Park / Burlington: a PROCESS field wired while a LAND-USE field
sits unused on the same layer. **Reported, not fixed.**

**CONFIRMED WRONG COLUMN — `virginia-beach-building-permits`, 9,934 unclassified (65.5%):**
`PermitType` (current `type_source`, 4 mapped keys) carries **12 trade/department values** —
Building 21,628 · Electrical 18,404 · Mechanical 15,669 · Plumbing 12,036 · Moving and Hauling
11,619 · Utility 7,000 · Gas 6,005. That is the department, not the use.
**`ConstructionType` sits UNUSED with 6 self-describing values summing EXACTLY to 103,672** —
Residential 59,397 · Commercial 17,737 · Roof and or Siding 1,161 · Construction 1,082 ·
Asbestos 55 · blank 24,240 (**76.6% populated**). This is the Overland Park case again.
(`WorkType` was also checked and REJECTED — 83,260 of 103,672 blank, 80%.)

**BETTER COLUMN AVAILABLE, weaker case — `columbia-mo-permits`, 4,487 (44.4%):** current
`PERMIT_TYPE` has 38 distinct, 20 mapped. **`TYP_DESC` (55 values) is more use-explicit** — "NEW
COMMERCIAL CHURCHES AND OTHER RELIGIOUS", "NEW COMMERCIAL PARKING GARAGES", "NEW COMMERCIAL STORES
AND CUSTOMER SERVICES". Either widen PERMIT_TYPE or switch. **`Prim_Zoning` REJECTED** — 23
values but OPAQUE zoning codes (`M-OF`, `ROW`, `R-1`, `C2`, `IG`, `Pd`), which the autonomy grant
bars, and zoning is not project use. *(Its groupBy returns 0 features — the Henderson case;
`returnDistinctValues` was required.)*

**NOT wrong-column — narrow whitelist only (widen candidates):**
- `charleston-county-permits` 8,886 (23.4%) — `WORKCLASS` is correct. `CASETYPE` was checked and
  is **worse**: 156 values dominated by INSPECTION MILESTONES (Stormwater Site Inspection 32,931,
  Trade Final 27,346, Building Final 19,407, Framing, Electrical Rough).
- `kent-county-de-building-permits` 1,788 (43.7%) — `StructureType` 72 values, 29 mapped.
  `StructureDesc` is **2,000+ distinct free text**, not a bounded vocabulary.
- `sheridan-county-building-permits` 3,046 (46.5%) — the layer publishes only FOUR string fields
  (`Permit_Num`, `Address`, `Type_of_Bu`, `ADDFULL`). No better column exists. Missoula class.

**No action:** `brunswick-county-permits` (0.5% unclassified; `ProjectCategory` is process, not
use) · `bozeman` / `anne-arundel-subdivision-activity` / `scottsdale` (no land-use field, small
counts).

### 4. THE COMPLETENESS QUEUE, ENUMERATED

| band | pages | inside a county with a live source | county has none |
|---|---|---|---|
| 0 records | 6,012 | 2,197 | 3,815 |
| 1–4 | 1,486 | 1,486 | 0 |
| 5–19 | 1,121 | 1,121 | 0 |
| 20+ | 4,103 | 4,103 | 0 |

The honest read, from §2b's attribution: **most of the 2,197 is a single city's layer under a
county-wide coverage declaration** (Orange County CA: one source lighting 7 of 92 pages), which is
the supply limit §0y already established, seen from the page side. The genuinely
config-or-geometry subset is the §2b CONFIG table — roughly **60-70 pages across Manhattan,
Minneapolis, Cincinnati and Buffalo** where the city's own source demonstrably works. That is the
queue worth working; the rest is supply and should not be re-counted as actionable.


---

## clv-planning-cases RESOLVED + the unclassified distribution (2026-08-06)

### `clv-planning-cases` — the three-way call is **GENUINELY TYPELESS**, and the prize is smaller than it looks

⚠️ **Rule 13 correction to my own earlier probe.** The first pass measured `USETYPE` UNWINDOWED and
found it 94.3% blank. The entry carries **`recency_days: 1825`**, so that answered a different
question. Re-probed inside the connector's own window (`MTG_DATE >= DATE '2021-08-07'`):

- **The whole layer has 2,383 rows in-window**, not 275,595.
- **`USETYPE` and `TYPE` return BYTE-IDENTICAL distributions in-window** — 21 values, both summing
  to exactly 2,383. Attribute keys confirmed distinct (`USETYPE` vs `TYPE`), so this is not a
  server substitution: in the live window `USETYPE` simply carries the same case codes.
- Both are **opaque**: `VAR` 1,545 · `GPA` 169 · `SCD` 132 · `EOT` 91 · `SDR` 90 · `TMP` 87 ·
  `ZON` 67 · `SUP` 64 · `VAC` 58 · `RQR` 30 · `MSP` · `MOD` · `DVN` · `ARC` · `CUV` · `DIR` ·
  `WVR` · `ANX` · `ROC` · `SNC`.
- **Neither field publishes a coded-value domain** (`"domain": null` on both), so there is no
  authoritative decode — mapping them would be guessing, which the autonomy grant bars.
- And decoding would not help anyway: these are **APPLICATION types** (variance, general-plan
  amendment, extension of time, site development review, tentative map, zoning, special use
  permit, vacation), not land uses. They have no image in `TYPE_EXACT`'s closed vocabulary.

**Verdict: typeless — not a missing map, not a wrong column.** No fix available without a
publisher change.

**Two facts worth carrying:**
1. The descriptive land-use strings visible unwindowed (`PRIVATE STREETS` 2,530, `TAVERNS` 867,
   `ELECTRIC UTILITY SUBSTATIONS` 735, `MIXED USE` 326, `SCHOOLS` 174) sit ENTIRELY OUTSIDE the
   5-year window. `USETYPE` was a real land-use field historically and stopped being one.
   Widening recency would surface them — but that changes what residents see and is a separate
   decision, not a type fix.
2. **The 7,653 cached records are at most 2,383 distinct cases.** The 3-mi spatial circles overlap,
   so one case rides several ZIP pages (the documented Chicago behaviour). Ranking by cached
   record count overstates this entry ~3.2x.

### Where the line falls — the full unclassified distribution

Grand total **≈392,400** unclassified records. Cumulative share, ranked:

| rank | entry | records | unclassified | % | cume % |
|---|---|---|---|---|---|
| 1 | dekalb-county-building-permits | 290,064 | 125,178 | 43.2 | 31.9 |
| 2 | overland-park-building-permits | 165,936 | 84,202 | 50.7 | 53.4 |
| 3 | arlington-issued-permits | 73,279 | 62,374 | 85.1 | 69.3 |
| 4 | missoula-addresses-with-permits | 71,869 | 38,819 | 54.0 | 79.2 |
| 5 | burlington-vt-building-permits | 13,327 | 13,327 | 100 | 82.6 |
| 6 | **virginia-beach-building-permits** | 15,161 | 9,934 | 65.5 | 85.1 |
| 7 | **charleston-county-permits** | 37,912 | 8,886 | 23.4 | 87.4 |
| 8 | clv-planning-cases | 7,653 | 7,653 | 100 | 89.4 |
| 9 | **austin-site-plan-cases** | 11,725 | 7,029 | 59.9 | 91.2 |
| 10 | **columbia-mo-permits** | 10,107 | 4,487 | 44.4 | 92.3 |
| 11 | burlington-vt-zoning-permits | 3,929 | 3,929 | 100 | 93.3 |
| 12 | massdot-highway-projects | 92,315 | 3,142 | 3.4 | 94.1 |
| 13 | **sheridan-county-building-permits** | 6,551 | 3,046 | 46.5 | 94.9 |
| 14 | madison-planning-projects | 2,427 | 2,427 | 100 | 95.5 |
| 15-24 | (bentonville · kent-de · austin-subdiv · san-jose · butler-ks · anne-arundel · txdot · clark · irving · brunswick) | | ≤1,831 each | | 98.8 |

**Ranks 1-5 are already fixed on #642 or settled (arlington, Rule 6) — 82.6% of all unclassified.**

**RECOMMENDED CUTOFF: rank 10.** Ranks 6, 7, 9, 10, 13 are the addressable remainder
(~33,400 records, ~8.5%). Below rank 14 every entry is <1,900 unclassified, and the tail is
dominated by two non-yielding shapes: **typeless** entries (clv, madison, butler, clark, irving —
no fix exists) and **long-tail percentages on huge denominators** (massdot 3.4%, bentonville 5.8%,
san-jose 2.3%, brunswick 0.5% — already near-complete). A live-probe pass per entry stops paying
there.

### The remaining candidates, classified

- **`virginia-beach-building-permits`** — CONFIRMED wrong column (see the audit section above).
- **`austin-site-plan-cases`** (socrata) — `proposed_land_use` is the right KIND of field but the
  data is dirty: top value is the sentinel **`999` (5,135)**, then blank 4,638, then a mix of
  self-describing (`Commercial` 2,932, `Single Family` 419, `Office` 271, `Industrial` 132,
  `Public/Civic` 145, `Mixed Use` 116), abbreviations (`OFC` 488, `MF` 428, `RET` 308, `CS` 114,
  `ROW` 158) and **compound multi-valued strings** (`999, 999` 537; `999, 999, 999`). Widen the
  self-describing subset only; `999` and the compounds must fail closed.
- **`buffalo-building-permits`** (socrata) — `aptype`, 27 values, 3 mapped. All trade/process:
  REPAIR 85,922 · ELECTRICAL 76,704 · PLUMBING 42,266 · HEATING 22,182 · DEMOLITION 10,822 ·
  GC 8,659 · FENDRIVE 6,075. Missoula class — widen to Utility, do not drop.
- `charleston-county` · `columbia-mo` · `sheridan` · `kent-de` — widen candidates, classified in
  the audit section above.

### ⚠️ DEFECT IN MY OWN AUDIT — it covered 156 of 183 entries

The structural audit reported "all 156 registry entries." **The registry has 183.** The traversal
required BOTH `registry_id` AND `service_url`, and **socrata/ckan/csv/carto entries do not have a
`service_url`** — they address their source with `domain` + `dataset_id`. So **27 entries (15%)
were never examined**, including three of the high-unclassified ones (`austin-site-plan-cases`,
`buffalo-building-permits`, `prince-georges-county-permits`).

Re-run over the missing 27: **all carry a `type_source`**, so the class-A finding (44 entries with
no type config) stands as an arcgis-only result and no new class-A entries exist.

**The same blind spot was shipped in `test/registry-duplicate-service-url.test.mjs`** — its
"proved it ran" control was `entries.length > 100`, which passes happily at 156 while 27 entries
go unchecked. That is precisely the failure the repo's own rule warns about: an instrument must
prove it ran over what you think it ran over. **Fixed:** the guard now collects every entry with a
`registry_id` and keys on `service_url` OR `domain|dataset_id`, so a duplicate Socrata dataset —
the Madison double-emit hazard on a non-arcgis platform — is now caught. Controls added: the
count assertion is `>= 180`, plus a platform-coverage control asserting ≥20 non-arcgis entries are
seen. Proven to FAIL against an injected socrata duplicate before being trusted.

## BURLINGTON VT — the shipped defect, the fix, and the residual (2026-08-07)

**The defect was mine, and only the post-deploy measurement caught it.** #642 wired
`type_source: "PrimaryLUC"` plus a 20-key `type_map` onto both `burlington-vt-*` entries.
After deploy + re-cache of all 115 pages, both entries measured **100% unclassified —
completely unchanged**, while the other three Lever 3 entries went to exactly 0.

Cause: both entries carry an `out_fields` projection (an optional column whitelist that bounds
row size). `PrimaryLUC` was not in it. The connector never requested the column, read `null` on
every row, and emitted `unclassified` behind a map that was correct, byte-verified against the
live layer, and **completely unreachable**. Nothing errored; CI was green.

**Standing answer, so no session re-derives it: `out_fields` is a SILENT column filter. Any
column named in `column_map` must also appear in `out_fields` when the entry has one.** A
verified vocabulary proves the *values* are right; it says nothing about whether the connector
ever *fetches* the field they live in. Those are two separate failures with one symptom.

Fixed in #643 (append-only), guarded by a second invariant in
`test/registry-type-path-coherence.test.mjs` — every `type_source` column must survive the
entry's own `out_fields` projection. The pre-existing orphan-map invariant could not see this:
the map HAS a source and the source IS a real field name.

### Measured after #643 deploy (`0b2c3c6`) + re-cache of all 6 Burlington pages

The Burlington surface is **6 ZIP pages, not 12** — 05401, 05403, 05404, 05408, 05439, 05446.
Verified as complete: their per-page record counts summed to exactly 13,307 + 3,913 = 17,220,
the two entries' full cache-wide totals.

| entry | records | unclassified | before | after |
|---|---:|---:|---:|---:|
| burlington-vt-building-permits | 13,280 | 1,841 | 100% | **13.86%** |
| burlington-vt-zoning-permits | 3,888 | 333 | 100% | **8.56%** |

### The residual is explained, and is NOT a config error to fix blind

Probed in the connector's own scope per Rule 13 — the same 365-day window on the same
`ApplicationDate` field the entry filters on, no `extra_where` (the entry has none). Live
`groupBy` over `PrimaryLUC` returned **23 groups summing to 3,278**, of which the map's 20 keys
miss five:

| PrimaryLUC | in-window rows | why unmapped |
|---|---:|---|
| `E - Exempt` | 231 | not in the map |
| *(null)* | 160 | honest absence — never guessable |
| `TE - Partl Exempt` | 10 | not in the map |
| `F - Farm` | 2 | not in the map |
| `EL - Exmpt Land` | 1 | not in the map |
| **total** | **404** | |

404 unmapped of 3,278 in-window rows = 12.3%, which reconciles with the measured page rates
(the six ZIP circles overlap at 3 mi, so each source row is cached on several pages).

`S1 - Seasonal ` is **not** in that list despite arriving with a trailing space — the connector
trims both sides, the Harris-County-plats behaviour.

**Left unmapped deliberately.** `Exempt`, `Partly Exempt` and `Exempt Land` are **tax status,
not land use** — the Vermont grand-list codes for municipal, religious and non-profit
property. Mapping them into the closed six-value `use_type` vocabulary would be an inference
from a tax classification, which fails the "every value self-describing" bar. `F - Farm` (2
rows) has no member of that closed vocabulary that fits without a judgment call either. Per
the drafted-mapping-is-a-hypothesis rule, these are recorded as an open question rather than
guessed into production.


## BARRIER + COMPLETENESS PASS (2026-08-07) — two recorded findings corrected

### 1. The barrier reprobe sweep is AUTOMATED and ran today — do not hand-roll a duplicate

`.github/workflows/source-monitor.yml` + `scripts/source-monitor-targets.json` re-probe **18
rejected sources** and walk **44 first-party catalogs** nightly at 07:00 UTC, auto-wiring anything
that recovers AND passes the fail-closed gate *(2026-10-22: proposing it instead; the run fails
until it is wired by PR, and the report is in the run's summary and artifact, not committed)*. Run `2026-08-07T08:13:08Z`: 18 re-probed, 44
discovery targets walked, **195 candidates evaluated, auto-wired: none**, 141 flagged for connector
work, dev-backed ZIP snapshot 471 (Δ +0).

Still blocked, each with its failure mode unchanged: Denton (stale 2023-06-09) · McKinney (stale
2023-09-26) · Frisco ×2 (`UND_ERR_CONNECT_TIMEOUT`) · El Paso Accela (**404, service gone**) ·
Dallas ×6 (stale 2018-2021) · Denton city portal (catalog 404) · St. Paul (stale 2025-06-30) ·
Syracuse (fresh but no status column) · El Paso + Arlington DCAT (`ENOTFOUND`) · Aurora (DNS).

**The 283-page edge-egress class (El Paso 145 · Miami-Dade 80 · Tampa 58) is still unsettleable
from here** — the sandbox's only egress is pg_net, and those were diagnosed *specifically* because
pg_net gets 200 while the edge runtime does not. A 200 from the sandbox or from a CI runner is the
expected reading in BOTH the broken and the fixed state (Rule 13).

### 2. ⚠️ EL PASO IS NOT A WAF PROBLEM — IT IS STATUS-DEAD SINCE 2019. Reclassify BARRIER → SUPPLY.

El Paso was carried as "the largest TX prize at 145 pages, blocked by a WAF." The monitor flagged
a **different, live, fresh** El Paso layer, so it was probed properly:
`gis.elpasotexas.gov/arcgis/rest/services/Planning/NewCommercial/MapServer/0`.

It looks wireable on every structural check — point geometry, **`StreetZIP` 100% populated
(11,322/11,322)**, `ISSUEDATE` a real `esriFieldTypeDate` **100% populated**, newest 2026-06-30,
and BOTH vocabularies complete and exact: `B1_APPL_ST` 17 values summing to **exactly 11,322**,
`Record_Typ` 5 values summing to **exactly 11,322**.

**It emits zero anyway, and the arithmetic is unambiguous:**

| probe | count |
|---|---:|
| total rows | 11,322 |
| `ISSUEDATE >= DATE '2021-08-07'` (the 1825-day default window) | 2,749 |
| `B1_APPL_ST <> ''` | 7,157 |
| **both** | **0** |
| `ISSUEDATE >= '2021-08-07' AND B1_APPL_ST = ''` | **2,749** |
| **max `ISSUEDATE` among rows that HAVE a status** | **2019-10-31** |

**100% of in-window rows carry a blank status.** The publisher stopped populating `B1_APPL_ST`
on 2019-10-31; blank-status rows run 2011-01-01 → 2026-06-30. The fail-closed status rule
(correctly) drops every one, so the entry yields **0 records at any sane window** — the WAF is
irrelevant to the outcome. Reaching statused rows would mean a window back past 2019, i.e.
publishing 6-to-11-year-old permits as "development around your home." Not wired.

**This does not contradict the WAF finding — it refines it.** The WAF result was about the *Accela*
endpoint (now 404 anyway). The new fact is that even a fully-open El Paso would light 0 pages from
this layer. **The same shape as `clv-planning-cases`: a field that was real historically and
stopped.** Check whether a status field is still being populated *inside the connector's own
window*, not merely whether it exists.

### 3. ⚠️ CORRECTION TO MY OWN §2b TABLE — the "CONFIG / GEOMETRY" queue is smaller than recorded

§2b listed **Minneapolis: 14 dark, 0 thin, lit by `minneapolis-ccs-permits` (28 pages)** as the
cleanest case of *"the city's own source works, yet its own pages are dark"* — i.e. a fixable
radius/geometry problem. **That classification was wrong.** The 14 dark pages are not Minneapolis:

| page | actual municipality | dev |
|---|---|---:|
| Minneapolis (55401) · (55404) | Minneapolis proper | **2,409 · 2,811** |
| Minneapolis (55446) · (55441) | **Plymouth** (55446 centroid is 10.6 mi from downtown) | 0 |
| Minneapolis (55431) · (55420) · (55425) | **Bloomington / Richfield** | 0 |
| Minneapolis (55443) | **Brooklyn Park** | 0 |
| Minneapolis (55427) | **Golden Valley / New Hope** | 0 |

The municipal ranking parsed the place from the page name `"<place> (<ZIP>)"`, and that name is the
**USPS postal label**, which covers suburbs that are separate municipalities. Minneapolis's own
source works correctly and its 3-mile circles reach exactly as far as they should; a Plymouth
permit was never in scope. **This is SUPPLY (each suburb needs its own ledger), not config**, and
those pages must not be counted as an actionable completeness queue.

**Standing answer: a USPS place label is not a municipality.** Any ranking keyed on the parsed
place name conflates a city with every suburb sharing its postal name — which is the same
attribution error, one level down, that §2b was created to fix at the county level. The remaining
CONFIG-class candidates (Manhattan, Cincinnati, Buffalo) carry the same risk and must be
re-attributed the same way before being worked.

### 4. NEGATIVE RESULT — the 891-page `app_projects` gap is BY DESIGN, not a materialization defect

Measured 2026-08-07: `development_reports` holds **12,722** rows, `app_projects` holds **11,831**
distinct ZIPs. The 891-page difference looks like unmaterialized pages, and 76 of them carry a
non-zero `counts.development`, which looks like real content that never reached the app table.

**Both readings are wrong, and the test that disproves them was run.** `app_refresh_zip` was
invoked on 80 of those pages: **80/80 returned `quality=pass` and created ZERO `app_projects`
rows.** The re-count afterwards was unchanged at 76.

The cause: `counts.development` in the cache includes **area-scope civic items** (planning notices
and meetings from the ingest side), which materialize as `notices`, not as
`record_kind='development'`. Those 80 pages materialize as e.g.
`84017: development=0/0 facilities=0/0 notices=34 news=9 quality=pass`. **`app_projects` holds
development + facility records only**, so a notices-only page correctly has no row. Of the 891,
**815 are 0-development-and-0-facilities honest empties** and the remaining 76 are notices-only.

**Standing answer: `counts.development` and `record_kind='development'` are DIFFERENT POPULATIONS.**
`counts.development` includes area-scope civic notices; `record_kind='development'` does not.
Comparing a page count derived from one against a page count derived from the other manufactures a
gap that does not exist. This is the same family as the already-recorded
`registry_id <> 'epa-frs'` error — measure the population you mean, by `record_kind`.

## 🚫 CARB (California Air Resources Board) — REJECTED 2026-08-07: `candidates_exhausted`

Evaluated for the **FACILITIES** layer (same record class as EPA FRS, same page slot). **Not wired.**
The deciding question could not even be reached, and that is the finding.

### Answer 1 — is there a per-facility machine-readable dataset? **NO.** Three enumerations, all empty.

| # | tier enumerated | denominator | result |
|---|---|---|---|
| 1 | `data.ca.gov` statewide portal | CARB org = **1** package; facility-term search = **29** datasets | The single CARB dataset is **"Vehicle Fuel Economy"**. Of the 29, every other hit belongs to the Water Board, CalFire, OEHHA, Energy Commission or Corrections. **0 CARB per-facility datasets.** |
| 2 | CARB ArcGIS presence | 3 endpoints | `carb.maps.arcgis.com` is **NOT an org** — see the control below. `carb.maps.arcgis.com/api/feed/dcat-us/1.1.json` → **404**. `gis.arb.ca.gov` → DNS does not resolve (that one was my URL guess and is marked as such). |
| 3 | CARB's own facility tool | 47,656 bytes | `ww2.arb.ca.gov/applications/facility-search-engine` returns **200 HTML** with **0 `arcgis` mentions and no API/REST/JSON endpoint in the markup** — a server-rendered web application, not a feed. |

**The control that makes enumeration 2 evidence rather than a guess.** A deliberately bogus
subdomain — `zzzznotarealorg9137.maps.arcgis.com/sharing/rest/portals/self` — returns **HTTP 200
with a 12,477-byte generic portal and `id: null`**, against CARB's 12,551 bytes and `id: null`.
Identical shape. So the CARB subdomain answering 200 is **not** evidence an org exists, and with a
null `id` there is no `orgid:` to scope a search with — which is precisely the condition the
documented cross-org lookalike trap needs. Recorded per §0k: **three enumerated tiers, non-zero
denominators, all empty → stop. CARB publishes at a tier we do not reach.**

### Answer 2 — is there a date field? **NOT ASSESSABLE, and that is not the same as `NO_TEMPORAL_FIELD`.**

`NO_TEMPORAL_FIELD` is a verdict about a schema that was read. No CARB dataset was reached, so no
schema was read. Recording it as `NO_TEMPORAL_FIELD` would assert a fact about a field list nobody
has seen. The honest stamp is `candidates_exhausted`.

### Answer 3 — the overlap percentage: **CANNOT BE MEASURED, and no number should be quoted.**

Measuring overlap needs the CARB facility list. There is no machine-readable CARB facility list.
**The deciding question is unanswerable because its prerequisite does not exist** — so CARB does not
ship, not because overlap is high, but because there is nothing to compare or wire.

Two related facts that WERE measured, so a future session does not redo them:

- **The California FRS baseline:** 523 modeled CA ZIP pages, **496 carry facilities**, 7,034 facility
  rows, **5,696 distinct FRS facilities** (rows exceed distinct because the 3-mile circles overlap).
- ⚠️ **Whether FRS already aggregates CARB is UNVERIFIED, and our endpoint cannot answer it.**
  `frs_rest_services.get_facilities` — the call the engine actually makes — returns identity and
  location only (`RegistryId, FacilityName, LocationAddress, City, County, State, Zip, FIPS,
  Latitude83, Longitude83`) and **no program-provenance field**. Live receipt: LA at 0.5 mi → 200,
  113,443 bytes, no program acronym on any record. The "FRS aggregates state programs so CARB is
  probably duplicate" premise is plausible and **was not confirmed here**; confirming it needs a
  different FRS service, not this one.
- **FRS returns `LocationAddress` but the engine discards it** — cached facilities carry
  `address: null`, coordinates only. So an address-based overlap match is not possible today
  without an engine change. Coordinate and name matching are.

### ⚠️ The architectural finding, which outlives CARB

**The facilities layer is NOT registry-driven, so adding any source to it is an ENGINE CODE CHANGE,
not config.** `frsFacilities()` in `index.ts` is a hardcoded EPA FRS fetch, and every
`jurisdiction-registry.json` connector (arcgis / socrata / ckan / carto / csv / opendatasoft) feeds
`counts.development` — the engine says so itself: *"TABS records are development filings →
counts.development, never counts.facilities."*

So the premise that a facilities source "fits where EPA already sits, same page slot, no new record
class, therefore no separate approval" **does not hold as the code stands**: there is no second
facilities slot to fit into. A CARB-style wire would need a new engine source alongside `frsFacilities()`,
which is gated. This did not block the CARB evaluation — CARB fails at question 1 regardless — but it
is the binding constraint on the next facilities proposal.

---

### ⚖️ SETTLED (founder, 2026-08-07) — a second regulator that only re-badges is DEPTH, not coverage

**The decision, which stands independently of CARB:** when a second regulator's facilities are
already visible through the incumbent source, merging it adds a *badge* to records residents can
already see. That is **depth, not coverage**. It does not justify a national schema migration
across 11,563 pages. A second regulator earns a wire on the facilities it adds that the incumbent
never registered — typically sources at state permitting thresholds below the federal ones — not on
the ones it duplicates.

**Apply this before proposing any state environmental agency.** The first question is not "does the
agency publish?" but "how many of its facilities are absent from FRS?" — and that question needs a
measurement, not an estimate.

### ✅ AND THE SCHEMA ALREADY CARRIES TWO REGULATORS — measured, so nobody builds a migration that is not needed

It was proposed that a future merge would cost *"a `regulatory_sources` array on `app_projects`
plus a matcher."* **The array is not needed. One facility with two regulators is already in
production, end to end.**

| `app_projects` where `record_kind='facility'` | count |
|---|---:|
| facility rows | **217,798** |
| carrying `facility_env` | **109,013** |
| carrying `facility_env.epa` (federal) | **108,891** |
| carrying `facility_env.tceq` (**a STATE regulator**) | **238** |

The engine stamps `s.env = { link_type: "geo_matched", epa?, tceq? }` (v19) and the materializer
lands it in `app_projects.facility_env`. TCEQ — a state agency — is already merged onto the FRS
facility, rendering **once** with both attributions and both links. Core identity stays singular and
FRS keeps it (one `registry_id`, one `src`, one `record_url`, `index.ts:301`), which is correct:
FRS's `RegistryId` is the join key ECHO compliance and NPDES permit status already hang off, so
displacing it would break two live enrichments.

**So the real cost of a future state-agency merge is an ENGINE module, not a migration:** a
`sources/<agency>.ts` + an `enrich<Agency>()` stamping `env.<agency>`, exactly as TCEQ does. That is
gated (engine changes are), but it is a day of work against a known pattern with 238 production rows
proving the path — not a schema project.

**The matching rule is settled by the same precedent and should not be re-invented:** `siteKey`
(house number + street word + ZIP) **AND** a shared name token — precision over recall, verified
against real 78617 data (28 confident industrial matches; same-address false positives such as
AutoZone↔parkade correctly rejected). ⚠️ Cached facilities carry `address: null` — FRS returns
`LocationAddress` but the engine discards it — so the TCEQ path reads ECHO-verified street/ZIP into
`f._fstreet` / `f._fzip` during enrichment. Any future matcher must do the same, or match on
coordinates + name alone.

### 🚫 THE CARB↔FRS OVERLAP IS **UNMEASURED**. No figure is recorded here, deliberately.

There is no reachable CARB per-facility dataset, so the overlap has never been computed. **Any
percentage attached to CARB in a future instruction, summary or conversation is not a measurement**
— see `docs/maps-go-live-governance.md` Rule 15, whose fabrication worked-case is this one. An
unmeasured number in this registry is worse than no number, because the next reader finds it and
trusts it.

**CARB remains `candidates_exhausted`** on the three enumerations above (statewide portal → one
CARB dataset, *Vehicle Fuel Economy* · ArcGIS tier → not an org, control-proven · facility tool →
server-rendered HTML, no API). **It reopens only on a founder-supplied endpoint**, at which point
the first deliverable is the measured overlap, not a wire.

## SETTLED — sources that publish no usable date (founder ruling, 2026-08-08)

> 🛑 **READ THIS BEFORE TREATING ANY NULL DATE COUNT AS A BACKLOG.** These entries' records render
> undated **because that is correct**, not because a refresh is pending. **59,895 records — 69% of
> every undated development record in production — are in this class.** A null count here is a
> finished state. It sent two separate investigations down a dead end before it was written down;
> the whole point of the positive wording below is that a future session finds a DECISION, not a
> gap. If you are about to re-probe one of these, don't: read its receipt and move on.

**These are decisions, not open questions. Do not re-investigate; do not "fix" them.** Each was
probed live via `pg_net` against the layer's own `?f=json` field list on 2026-08-08, and the
verdict is stated positively so a future session finds an answer rather than a gap. Full working:
`docs/accuracy-audit-2026-08.md` §H3.

| entry | records | pages | what the layer publishes (live `?f=json` + real rows, 2026-08-08) | verdict — POSITIVE |
|---|---:|---:|---|---|
| `loudoun-county-residential-permits` | 45,618 | 18 | `YEAR_ISSUED` = `"2011"` and `MONTH_ISSUED` = `"JUNE"` — both String, **no day** | **The source publishes year and month only; undated is correct.** Composing the two would require inventing a day. Re-cached through the deployed post-fix engine 2026-08-08 13:44:39Z: ZIP 20129 → 49 sites, ZIP 20130 → 6 sites, **0 with a `file_date` on either**. |
| `delaware-county-pa-subdivisions-land-developments` | 5,243 | 40 | `Year` (Integer) | **The source publishes a year only; undated is correct.** A year is not a date and must not be rendered as one. |
| `colorado-springs-planning-applications` | 3,702 | 29 | **no date-like field of any kind** | **The source publishes no date; undated is correct.** |
| `nvdot-project-boundaries` | 2,928 | 139 | only `Data_Collection_Date` — when the GIS layer was collected, not a project milestone | **The source publishes no project date; undated is correct.** 2 pages refreshed through the fixed engine: null count unchanged at 2,928. |
| `akdot-stip-24-27` | 909 | 28 | `STIP_Year` (SmallInteger), `Year_24`…`Year_27` | **The source publishes a programme year only; undated is correct.** |
| `fort-collins-building-permits` | 810 | 5 | no date field (only `B1_APPL_STATUS`) | **The source publishes no date; undated is correct.** |
| `adot-tip-fy2026-2030` | 685 | 181 | `TOTAL_YEAR` (Integer) | **The source publishes a programme year only; undated is correct.** 7 pages refreshed through the fixed engine: null count unchanged at 685. |
| **total** | **59,895** | | | |


**Not on this list, and why:**
- **`hdot-active-design-projects` (1,848 records, 85 pages) — POSITIVE receipt: the source
  publishes dates, but only PROGRAMME MILESTONES; its records are undated pending date-semantics
  classification, NOT pending a refresh.** The layer carries **21** date fields (`awarddate`,
  `bid_open_date`, `ntpdate`, `actual_advertise_date`, `construction_date`, `nepaapprovaldate`, …),
  all `esriFieldTypeString`. It is a `file_date_kind: "scheduled"` case for piece (b). Wiring any of
  them into today's unlabelled date slot would relocate the ambiguity, not fix it — so do not "fix"
  this by mapping one. **Do not re-probe it as a gap.**
- The ~22 entries with a *minority* of undated rows (`topeka` 4,668 of 84,077, `savannah` 741 of
  3,550, `little-rock` 420 of 48,951, …) have a **working** mapping; those individual source rows
  carry no value. Nothing in config or code can recover a value the publisher did not publish.

## DEFECT (FIXED 2026-08-08): isoDay() could not read year-first slash dates

`sources/arcgis.ts` and `sources/socrata.ts` each carry their own `isoDay()`. Both accepted
`YYYY-MM-DD`, `M/D/YYYY`, epoch milliseconds and 13-digit epoch strings — and **silently returned
`null` for `YYYY/MM/DD`**, which two live sources publish as String columns:

```
virginia-beach-building-permits  IssueDate            "2023/01/03"   14,109 records /  9 pages
anaheim-land-use-cases           Application_Received "2008/08/19"      796 records /  7 pages
```

Both entries declared the correct column, so nothing looked wrong in config, in CI, or in the run
report — the records simply rendered undated. Found by the config-vs-table divergence pass
(`docs/accuracy-audit-2026-08.md` §G2), not by any config-only check.

Fix: one added regex per file, **disjoint from the existing patterns** (a 4-digit leading group can
never match `M/D/YYYY`), so it can only turn a null into a date. Pinned by
`test/iso-day-year-first-slash.test.mjs`, which drives the shipped source, asserts every prior form
is byte-identical, and is proven to fail when the branch is removed.

**`ckan` / `csv` / `carto` were checked and are NOT affected** — their `isoDay` delegates to
`new Date()`, which already accepts the form.

---

## 🎯 THE GEOMETRY-SIBLING SWEEP — one question, asked of all 48 statewide entries (2026-08-23)

**The finding that generalises: a statewide DOT usually publishes its project family across
SEVERAL geometry layers, and wiring only the POINT layer is the single biggest cause of dark
pages in a state that already has a working statewide source.** A polyline intersects many ZIP
radii; a point sits in exactly one. This is the same lever behind the earlier reach study
(statewide-entry states 17.3% dark vs county-scoped-only 58.2%) — the difference tracks
**geometry, not presence**.

**The sweep is cheap and should be re-run whenever a statewide entry is added:** enumerate every
statewide entry, `GET` its service root (`?f=json`) and its parent FOLDER, and look for a sibling
whose name differs only by geometry type. It cost ~10 probes and found four wires.

### What it found

| State | Wired | Unwired sibling | Rows | Outcome |
|---|---|---|---|---|
| **UT** | `All_Projects/FeatureServer/0` points | `/1` lines | 19,951 | wired #879 — **UT 109 → 274 lit, 201 → 36 dark** |
| **IA** | `..._Bid_Point_View` | `..._Bid_Line_View` | 129 | wired #881 |
| **OH** | `Current_Projects_Points` | `Current_Projects_Lines` | 1,827 | wired #882 |
| **ME** | `MaineDOT_OpenData/MapServer/4` | `MapServer/5` | 1,138 | wired #882 |
| **VT** | `AMP/FeatureServer/10` points | `/9` Project Segment Locations | 518 | wired #882 |
| **AZ** | `lyrTIPAdoptions…/0` | — | — | already polyline, **no lever** |
| **NJ** | `…STIP_Project_Locations/0` | — | — | already polyline, **no lever** |
| **AK** | `STIP_24_27_Final_NewSchema/0` | — | — | **single layer, point-only — no lever exists** |

**AK's 73 dark pages therefore have no geometry remedy** — do not re-open it looking for one.
Iowa also publishes `..._Bid_Multipoint_View` (4 rows) and `..._Bid_Polygon_View` (44); both are
deliberately unwired because `yields_to` is a single string and a three-way yield chain is
unproven. **NY** carries six layers (3 Project Points + 3 Project Polygons) with duplicate names —
unresolved, needs its own pass before anything is wired.

### ⚠️ THE RATIO IS NOT THE POINT — three traps this sweep hit

1. **"Fewer line rows" is not an argument against wiring.** Iowa's Line view holds 129 rows
   against the Point view's 362 — the opposite of UDOT's 19,951-vs-2,148. The pool is the same
   size either way; what a polyline buys is **reach**, and reach is what a dark page lacks.
2. **A sibling layer can carry a WIDER vocabulary than the layer you already wired, and an
   unmapped value is silently unclassified.** Ohio's lines layer publishes **35**
   `PRIMARY_WORK_CATEGORY` values; **13 never occur on the points layer** and were therefore
   absent from its `type_map` — Traffic Control (Safety) 215, Pedestrian Facilities 126,
   Guardrail / Roadside Maintenance 24, Lighting (Safety) 22, Vegetative Maintenance 22 … all
   1,827 rows would have landed unclassified, and `use_type` drives the pin SHAPE. Vermont's
   lines layer carries **`COMPLETE`**, which does not occur on its points layer at all.
   **Always re-enumerate the vocabulary on the SIBLING; never assume the pair shares one.**
   Each of Ohio's 13 was resolved against a precedent already inside that entry's own map, never
   invented.
3. **Overlap must be MEASURED, and where it cannot be, the yield is declared anyway.** Ohio's
   overlap is proven — 3 `PID_NBR` values from the lines layer match **9 rows** on the points
   layer. Maine (6 `pin`s) and Vermont (4 `ProjectNumber`s) matched **0**, which is evidence of
   low overlap and **not proof of none**. `yields_to` was declared on all of them, because the
   yields hook leaves a points record with no matching line untouched: a yield on a disjoint pair
   is a **structural no-op**, while its absence on an overlapping pair is a **silent doubling**.
   Fail-safe in the correct direction.

### Method notes (each cost a probe, so don't repeat them)

- **`dev_refresh_collect()` prunes `net._http_response`.** A probe fired before a collect is
  swept away, and its receipts then read as `0` / `null` — indistinguishable from a real zero.
  **Always pair a probe read with `select count(*) … where id between …` as the positive
  control**; two rounds of Iowa receipts were lost to this before the control caught it.
- **`returnDistinctValues` fails on some classic MapServers** (OH returned HTTP 200 carrying
  `{"error":{"code":400}}`) and on the VTrans FeatureServer. Fall back to a plain `outFields`
  read with `resultRecordCount`.
- **VTrans publishes `ProjectNumber` with leading spaces** (`" STP BP24(14)"`). The yields hook
  matches on **trimmed** string equality, so the padding cannot defeat it — but any hand-written
  `IN (…)` probe against it will silently miss those rows.

### Utah rollout receipts (the proof the lever works)

`udot-active-projects-lines` merged 2026-08-23. Rolled out in four batches through
`net.http_post` → `dev_refresh_collect()` → `app_refresh_zip`:

**UT 310 pages: 109 lit / 201 dark → 274 lit / 36 dark.** Control that the yield fired: 84123's
point records went **55 → 48**. 176 line records resolved to **127 distinct pins** (1.4 rows per
project). 0 missing `record_url`, 0 missing coordinates, 0 unclassified. Of the residual 36,
**27 were re-run and came back dark** — rural ZIPs with no UDOT project inside the 3-mile radius,
which is an honest terminal state, not a defect.

### 📊 MEASURED YIELD OF THE SWEEP — and why a smoke test is mandatory before rollout

All four wires shipped, deployed and rolled out 2026-08-23. The yields differ by more than an
order of magnitude, and **nothing about the layer metadata predicted which was which**:

| State | before | after | gain | line rows |
|---|---|---|---|---|
| **UT** | 109 lit / 201 dark | **282 / 28** | **+173** | 19,951 |
| **ME** | 171 / 102 | **201 / 72** | **+30** | 1,138 |
| **OH** | 249 / 86 | **275 / 60** | **+26** | 1,827 |
| **VT** | 121 / 91 | **145 / 67** | **+24** | 518 |
| **IA** | 60 / 165 | **70 / 155** | **+10** | 129 |

**+263 pages from five registry entries, no engine change.**

⚠️ **IOWA IS THE CAUTIONARY CASE, and the earlier framing of it was wrong.** It was pitched as a
165-dark-page reach fix. The truth, measured before the rollout was spent: Iowa DOT publishes only
**112 awarded corridors statewide**, and an envelope probe around five dark ZIP centroids at the
connector's own 3-mile radius returned **0 lines on all five** — with a positive control (the same
envelope over a statewide box) returning exactly **112**, which is what proved the query shape
right and the zeros real. Actual yield: **+10**. **Smoke 3 dark ZIPs through the DEPLOYED function
before firing a rollout** — it costs 3 invocations and it is the only thing that distinguishes a
Utah-shaped lever from an Iowa-shaped one.

⚠️ **A SMOKE TEST CAN ALSO UNDER-READ — do not reject on a small sample.** Vermont smoked **0 of 2**
(plus one 503 cold start) and was rolled out anyway as unproven-not-failed. It delivered **+24**.
Three ZIPs is enough to confirm a lever works; it is NOT enough to conclude one does not.

### ⚠️ `dev_refresh_collect()` CAPS AT 120 ROWS PER CALL — call it in a LOOP

It returns the number collected, so a return of exactly **120** means "there is probably more",
never "done". Measured cost of getting this wrong on the OH/ME/VT rollout: the first two single
calls left the states at ME 190 / VT 135 / OH 266 and the flat second reading was misread as
"the tail is genuinely dark". Draining in a loop moved them to **ME 201 / VT 145 / OH 275** —
roughly **a third of the entire gain** was sitting uncollected behind the cap.

```sql
do $$ declare n int; begin
  loop select dev_refresh_collect() into n; exit when n = 0; end loop;
end $$;
```

Same instrument class as the pruning trap above: a call that returns a plausible number while
leaving work undone.

⚠️ **The pg_net worker drains in BURSTS, and `http_request_queue` reads race it.** A queue sitting
at its full fired count with `max(_http_response.id)` unmoved is **not** a stalled worker — 279
requests sat apparently frozen for ~90 s and then cleared 200 at once. A repeated identical count
across several reads is usually a stale read, not a backlog: one read of "82 queued" three times
running was actually a queue of **3**. Do not restart the worker on this evidence.

## 🗽 NEW YORK — the six-layer service resolved, and the sweep's rule INVERTED (2026-08-23)

`CapitalProgramProjects` was held out of the geometry-sibling sweep because its six layers
carry **duplicate display names** — three "Project Points" (one with a trailing space) and
three "Project Polygons" — so it could not be resolved by name. Resolved with its own pass.

**It is THREE programs × TWO geometries, paired by exact row count:**

| point layer | rows | polygon twin | rows |
|---|---|---|---|
| 0 | 2,459 | 3 | 2,459 |
| 1 | 1,724 | 4 | 1,724 |
| 2 |   872 | 5 |   872 |

Only layer 0 was wired, so production read **2,459 of 5,055 point projects (49%)**.
Wired layers 1 and 2 (`nysdot-capital-program-projects-2` / `-3`), PR #884.

**Measured after rollout: NY 764 pages, 671 lit / 93 dark → 692 lit / 72 dark. +21.**

### ⚠️ THE RULE FROM THE LINE-LAYER WIRES INVERTS HERE — `yields_to` WOULD HAVE DROPPED DATA

On UT / IA / OH / ME / VT the point and line layers describe the **same** projects, so
omitting `yields_to` **doubles** them. New York's three point layers are **DISJOINT by PIN**,
so declaring a yield would have **silently dropped** real projects instead. Same mechanism,
**opposite correct answer**, and only measurement distinguishes them:

- layer 0 holds **0** rows for layer 2's PIN `881485`
- layer 2 holds **0** for layer 0's PIN `581606`
- layer 1 holds **0** for either
- **CONTROLS PASS** — the same query shape returns **4** rows for layer 0's own PIN and **15**
  for layer 2's own, which is what makes those zeros real rather than a broken query.

**Never copy a `yields_to` decision from a sibling state. Measure the key overlap, with a
control, every time.**

### The polygon twins are deliberately NOT wired

They mirror the points by exact count and would double every project. Unlike a line layer, a
polygon twin adds **no project the points lack**, so there is nothing to yield *to* — the
correct action is to leave them alone, not to wire-and-yield.

### Vocabulary needed no extension, and the NULL is left unmapped

Each layer's live `WORK_CATEGORY` groupBy returned **12 values summing exactly to that layer's
row count** (2,459 / 1,724 / 872) — complete, not sampled. The **11 non-null values are
identical across all three layers** and were already in layer 0's shipped `type_map`. The 12th
is a genuine **NULL** (1 / 7 / 7 rows), deliberately unmapped: a value the source leaves empty
must never be invented into a type.

### Status is INHERITED, not invented — and the open question is recorded

The source publishes **no status column**. The siblings keep layer 0's
`status_const: "Capital Program"` → proposed. The layers may well be lifecycle tranches —
layer 0's sample carries no `ContractNumber` and a **2030** completion date, layer 2's carries
contract `D265141` and a **2025** date — but bucketing them differently would assert a
lifecycle the data does not state. Revisit only if NYSDOT documents the split.

---

## ✅ SAN DIEGO COUNTY — `EDGE_EGRESS_BLOCKED` **CONFIRMED** on a clean instrument (2026-08-23)

The California pass could not settle *why* `san-diego-county-discretionary-permits` fails,
because the only egress available from the sandbox — pg_net — had just been disqualified as an
instrument for header questions. It named the fix: a **GitHub-runner probe**, which has neither
pg_net's header handling nor the edge runtime's egress. Run: `recon-fetch` 32672000339,
targets `scripts/recon/sandiego-edge-egress.json`.

| target | status | bytes | ms |
|---|---|---|---|
| **CONTROL** Esri-hosted FeatureServer (UDOT lines) | 200 | `{"count":19951}` | 321 |
| **CONTROL** classic ArcGIS Server (Ohio TIMS) | 200 | `{"count":1827}` | 617 |
| SD service root | 200 | 9,045 | 328 |
| SD bare count | 200 | `{"count":50306}` | 173 |
| **SD connector query shape — Fallbrook 92028** | **200** | **93,050** | **345** |
| **SD connector query shape — Ramona 92065** | **200** | **97,379** | **286** |
| SD + `out_fields` projection | 200 carrying a **400** | 72 | 117 |
| SD + `page_size` 25 | 200 | 13,052 | 299 |

**Both controls are green, so the instrument is valid and the SD results mean what they say.**

### What is now SETTLED

**`gis-public.sandiegocounty.gov` is fully reachable, and the connector's own query shape works.**
Two real dark ZIPs each returned ~95 KB of genuine features — `PER_TYPE_DESC`, `PER_STAT`,
`PER_OPEN_DATE`, per-parcel `geometry` in wkid 4326 — in under 350 ms. So the 20-of-20 timeouts
through the deployed engine are **not** a dead host, **not** a too-heavy query, and **not** a
request-signature rule that a runner would also trip. Three egress paths, three different
outcomes: **Postgres 200 · GitHub runner 200 · Supabase edge runtime timeout.** The
`EDGE_EGRESS_BLOCKED` disposition is **confirmed rather than suspected** — the Tampa / El Paso
class, and the layer's own metadata is unchanged and healthy (count still exactly **50,306**;
the service root still describes the 11-value `PER_STAT` renderer).

### ⚠️ THE PARKED CONTINGENCY WAS WRONG — `out_fields` IS NOT THE FIX

The obvious remedy for a slow/heavy ArcGIS layer is the additive `out_fields` projection, and it
is recorded as a lever throughout these notes (Miami, Columbus). **On this layer it returns
`{"error":{"code":400,"message":"Failed to execute query."}}` in 117 ms** — the projection itself
is rejected, so wiring the entry with `out_fields` would have failed *differently* and been read
as confirmation of the original fault. **Probe the contingency, not just the fault.** `page_size`
does work (13 KB), but a page-size fix is irrelevant when the transport never connects.

### Disposition: STILL NOT WIREABLE — 53 pages stay dark, and that is now a KNOWN cost

Nothing in the registry changes. The engine cannot fetch this layer, so wiring it would spend a
30-second timeout per refresh on all 115 San Diego County pages and emit nothing — the same
trade the California pass already refused, now refused on evidence instead of inference.

**The two paths that would actually unblock it are both GATED and deliberately NOT taken here:**
(a) Supabase edge egress changing, which is not ours to change; or (b) an architecture where a
runner or pg_net fetches the layer and feeds the engine — a new scheduled job plus an engine
change, i.e. a §12 stop. **Do not build (b) without the founder.** What this run bought is that
the question is closed: the next session does not have to re-probe, and the entry can be re-wired
in one commit the day the edge runtime can reach the host.

---

## ✅ VIRGINIA WIRED — VDOT SYIP, and a CORRECTION to the `dev_refresh_collect()` rule (2026-08-23)

**VA 184 pages: 92 lit / 92 dark → 154 lit / 30 dark. +62.** `vdot-syip-approved-projects`
(+ `-lines`), PR #887, deployed `1f1c916`.

**Discovery matters as much as the wire: VDOT had NEVER been probed.** Every prior `VDOT`
string in this file is really **nv**dot (Nevada) — a substring collision that made the state
look covered. The same check cleared **GA, ID and WY** as genuinely unprobed. Found through
the `virginiaroads.org` ArcGIS Hub DCAT feed (991,455 bytes, 200): the Six-Year Improvement
Program, 2,853 points + 2,682 lines, modified 2026-07-08.

Go-live invariants across all cached VDOT records: **417 records on 35 pages, 0 missing
`record_url`, 0 missing coordinates, 0 missing `use_type`**, both entries contributing,
coordinates spanning lat 36.876–39.014 / lng −78.808 to −76.001 (Virginia).

### ⛔ CORRECTION — the three `dev_refresh_collect()` claims recorded earlier today are WRONG

They were inferred from return values instead of from the function, which is the exact
mistake this file keeps warning about. `pg_get_functiondef` settles it: **no `LIMIT` anywhere,
no `DELETE` anywhere**, the response scan is `where created > now() - interval '20 minutes'`
with `distinct on (zip) … order by zip, id desc`, and the return is `get diagnostics
row_count` from the `UPDATE`.

| recorded earlier | actually |
|---|---|
| "caps at 120 rows per call" | **No cap exists.** The repeated 120s were simply how many distinct ZIPs had a response inside the 20-minute window at that moment. |
| "call it in a loop until it returns 0" | **Harmful.** It is IDEMPOTENT within the window — it re-updates the same rows, so repeated calls return the same number (173, 173 measured) and never reach 0 until the window ages out. A loop-until-zero ran 30 iterations and timed out a statement. |
| "it prunes `net._http_response`, so a pre-collect probe reads as a false zero" | **It deletes nothing.** Probe rows did disappear, but this function is not the cause and I have NOT established what is. Recorded as unexplained rather than replaced with a second guess. |

**Also wrong was the CAUSAL claim** that draining in a loop recovered "about a third of the
OH/ME/VT gain". The gain came from responses **arriving between the calls**. Waiting is the
mechanism; looping did nothing.

### THE REAL RULE, and it is a sharper hazard than the one it replaces

**`dev_refresh_collect()` only sees responses newer than 20 MINUTES.** So the failure mode on a
large rollout is not under-collecting — it is **losing** early responses that age out before
any collect runs. Fire a batch, let the queue drain, and collect **within the window**; on a
rollout that takes longer than 20 minutes to drain, collect periodically as it goes rather
than once at the end. `distinct on (zip)` means a second collect inside the window is
harmless, just redundant.

### ⚠️ The 20-minute window cost 27 pages ON THIS VERY ROLLOUT — measured, not hypothetical

The correction above was written before its own hazard had been paid for. The first VA pass
reported **+35**. A follow-up query then showed **52 of the 57 remaining dark ZIPs had a
`refreshed_at` OLDER than the rollout** — i.e. their responses were never applied at all,
having aged out of collect's 20-minute window while the 92-ZIP batch drained. Re-firing those
52 recovered **27 more pages**: the true figure is **+62, not +35**.

**A rollout is not finished when the queue empties. It is finished when every fired ZIP has a
`refreshed_at` newer than the fire.** Check that explicitly — the page counts alone will look
plausible and be short.

### 🔒 A PAGE WITH CACHED FACILITIES CANNOT GAIN DEVELOPMENT RECORDS WHILE FRS RETURNS 0 FOR IT

The 25 VA pages still dark are NOT a wiring defect and must not be forced. Each one has real
VDOT content waiting — new `development` of 19, 57, 51, 54, 31, 20, 18, 16, 6, 2 … — but its
response also carries `facilities: 0` against a cached facilities count above zero, so
`dev_refresh_collect()`'s third guard refuses the whole row:

```
and not ( (not epa_ok or d.refreshed_at >= now() - interval '7 days')
          and new facilities = 0 and cached facilities > 0 )
```

Measured while this was happening: `epa_ok` was **true** globally, so the refusal is driven by
the `refreshed_at >= now() - 7 days` half — the row is fresh, and FRS is returning 0 for these
particular ZIPs while the probe targets stay healthy. That is the **density-dependent FRS
failure** the function's own comment describes, working as intended.

**The structural consequence, which applies to every future rollout and not just Virginia: the
facilities and development dimensions share ONE row update, so a transient FRS zero on a page
that already has cached facilities also blocks any new development records for that page.**
The guard is correct — blanking real EPA facility counts would be worse — and it self-reverts
the moment FRS returns a real count for those ZIPs. **Do not work around it**; changing the
guard is an engine/DB change and a §12 stop.

---

## 🟢 IDAHO — ITIP WIRED, statewide points+lines pair (2026-08-24)

Idaho carried **96 dark pages of 111** (15 lit, 0 uncached — measured against `communities`
`level='zip'` joined to `development_reports`) and had no statewide entry. ITD had never been
probed: every prior `ITD` hit in this file is a substring of a column name (`AppSubmitDate`,
`permitdate`), not the agency — the same substring-collision that had hidden VDOT behind
`nvdot`.

**`ITIP_2025`** — the Idaho Transportation Investment Program, Idaho's STIP equivalent:
`https://services1.arcgis.com/Qqv4dYPC8Vv8e3c3/arcgis/rest/services/ITIP_2025/FeatureServer`

| layer | name | geometry | rows | distinct `KeyNo` | wired |
|---|---|---|---|---|---|
| 0 | ITIP_Lines_Regional | polyline | 507 | 464 | ✅ `itd-itip-projects-lines` |
| 1 | ITIP_Lines_State | polyline | 237 | 229 | ❌ subset of L0 |
| 2 | ITIP_Points_Regional | point | 785 | 742 | ❌ subset of L3 |
| 3 | ITIP_Points_State | point | 1,055 | 977 | ✅ `itd-itip-projects` |

⚠️ **The DCAT catalogue MISSES it.** Searching 804 KB of `data-iplan.opendata.arcgis.com`
DCAT for `project|stip|construction|improvement|program` returns only two HPMS road-inventory
attribute layers (Year Last Improvement / Year Last Construction — road segments carrying a
year, the Caltrans `WRONG_RECORD_CLASS` shape). **The programme acronym is state-specific:
Idaho says ITIP, not STIP, and the item is titled `ITIP_Hosted_Copy`.** It surfaced only from
an org-scoped AGO search (`owner:ITDGISdata`, 62 hits of 495 items). **Search the acronym, not
the word.**

### The four-layer topology — and the sampling artifact that first hid it

Each layer's distinct `KeyNo` set was pulled COMPLETE (`returnDistinctValues=true`), and each
set was **proven** complete by re-querying at `resultOffset == count` and getting 0 features
back. Full pairwise intersections over those sets:

`L1 ⊂ L0` (229 shared, 0 L1-only) · `L2 ⊂ L3` (742 shared, 0 L2-only) · `L0 ∩ L2 = 0` ·
`L1 ∩ L3 = 0` · `L0 ∩ L3 = 235`

That is three disjoint blocks, and the arithmetic closes exactly:

| block | keys | where |
|---|---|---|
| **A** | 229 | lines only (L0 + L1) |
| **B** | 235 | published as **both** a line and a point (L0 + L3) |
| **C** | 742 | points only (L2 + L3) |

`L0 = A+B = 464` · `L1 = A = 229` · `L2 = C = 742` · `L3 = B+C = 977` ·
`A+B+C = 1,206 = |L0 ∪ L3| = |all four unioned|`.

Block B's identity is proven, not assumed: `(L0\L1) EXCEPT (L3\L2) = 0`, and since `L1∩L3 = 0`
and `L0∩L2 = 0`, the cardinalities force `L0\L1 = L3\L2 = L0∩L3`.

🛑 **RETRACTION — an earlier pass in this same session recorded ITIP as "measured, deliberately
NOT wired" because "no single containment model fits".** That verdict was a **sampling
artifact**, not a property of the data. It rested on 2 `KeyNo` sampled from L0 and 8 each from
L1/L2 — and both L0 samples happened to land in block **B** (which reaches L3) while all eight
L1 samples lay in block **A** (which does not), producing an apparent contradiction. **A sample
that is too small does not report itself as too small; it reports a contradiction.** The rule
this earns: *when an overlap matrix fails to resolve, enumerate the full sets before concluding
the source is unwireable* — `returnDistinctValues` made it four cheap queries.

### Why only two layers are wired

L1 and L2 add **zero** keys and carry the same geometry type as their supersets, so wiring them
would duplicate 229 + 742 = 971 projects for no additional reach. L0 + L3 alone cover all 1,206.
The points entry declares **`yields_to: itd-itip-projects-lines`**, so a project published as
both a corridor and a point emits once (the line). Blocks A and C are untouched by the yield →
**464 line + 742 point = 1,206 records, one per distinct project.**

This is the OH/ME/VT/UT/IA/VA case, **not** the NY case: here omitting the yield **doubles** 235
projects, whereas on NY's disjoint layer set declaring one would have **dropped** records. The
decision inverts per source and is measured every time, never inherited.

### Config notes worth not re-deriving

- **No status column exists anywhere in the service** → `status_const`, the MT/ADOT STIP shape.
  Bucketed `proposed`, and that is *provable*: `ProgramYear` is a complete 8-value vocabulary on
  both layers (summing exactly to 507 and 1,055) and every value is **2027–2033 or
  "Preliminary"**. Today is 2026-08-24, so nothing in this programme is built or under way.
- **No date field exists either.** `ProgramYear` is a String holding a bare fiscal year, and the
  `P2027_CN`…`P2033_RW` columns are **dollar amounts**, not dates. So `file_date`,
  `file_date_kind` and `recency_days` are all **absent** — the established shape for a
  programmed-work list, shared with **33** other wired entries (`adot-tip-fy2026-2030`,
  `akdot-stip-24-27`, `mt-mdt-stip-lines`, the seven `sd-stip-*`, `nysdot-capital-program-*`, …).
  A bare year is never interpolated into a day.
- **Type vocabulary complete on both layers.** L3 = 14 values summing exactly to 1,055; L0 = 12
  summing exactly to 507, of which 11 are non-null and a strict **subset** of L3's — so one
  shared `type_map` serves both, and the 12th (a genuine NULL on 2 rows) is deliberately left
  unmapped. **0 unclassified on either layer.**
- **`use_type` calls:** roadway/bridge/rail/transit/freight/EV → `Utility` (MT + ADOT DOT
  precedent); **Airport Projects, New Airport Facilities and Rest Areas are public FACILITIES →
  `Civic/Public`**; Corridor Studies / Early Development / Support are pre-construction stages
  with no built asset → **`Development`**, the closed vocabulary's generic member (Phoenix
  precedent), never the off-vocabulary string `"Other"`.
- ⚠️ **`StateOrLocal` is the real state/local discriminator** (LHS 175 + SHS 332 = 507 on L0 —
  Local vs State Highway System). It is **not** what the layer names split on, which is why
  `Lines_Regional` pairs with `Points_STATE`: "Regional"/"State" in the layer titles labels the
  **map view**, not the programme.
- **Projection: wkid 102605 / latestWkid 8826 (Idaho Transverse Mercator), NOT WGS84.** The
  connector sets `outSR=4326` by default so the server reprojects — no special handling.
- `record_url_precision: "dataset"` (no per-record URL column exists), `spatial_zip_radius_mi: 3`
  (no ZIP column), `out_fields` projected to the 7 mapped columns — the service carries 24
  `P20NN_*` money columns and a 2,000-char `PublicDescription`.

Pinned by `test/idaho-itip-pair.test.mjs` (61 assertions), which was **proven to fail on 9
separate mutations**: dropping the yield, wiring the redundant L1, adding `recency_days`, mapping
`ProgramYear` as a date, using `"Other"`, dropping a live type, calling an airport a Utility,
shrinking `out_fields` past a mapped column, and claiming the programme is under construction.

---

## 🟢 WYOMING — WYDOT STIP WIRED, statewide points+lines pair (2026-08-24)

Wyoming carried **91 dark pages of 103** and only one entry (`sheridan-county-building-permits`).
WYDOT had never been probed — **0 occurrences of `WYDOT`** in this file before the wire.

🛑 **RETRACTION.** A prior session note recorded WY's STIP as existing only as an Oracle APEX
document link (`webapp.dot.state.wy.us/ao/f?p=951:1`), *not* as a feature service. **That is
wrong.** Org-scoped AGO search surfaced five STIP feature services.

**`ITSM_STIP_Data_Layers`**, owner `jalynda.mckay`, modified **2025-09-16**:
`https://services2.arcgis.com/WI04Bd6haCzitbuQ/arcgis/rest/services/ITSM_STIP_Data_Layers/FeatureServer`

| layer | name | geometry | rows | distinct `project_id` | wired |
|---|---|---|---|---|---|
| 0 | ITSM STIP Point | point | 1,065 | 433 | ✅ `wydot-stip-projects` |
| 1 | ITSM STIP Line | polyline | 706 | 356 | ✅ `wydot-stip-projects-lines` |
| 2 | ITSM STIP ALL | point | 1,751 | 776 | ❌ see below |

⚠️ **FIRST-PARTY IS THE DISCRIMINATOR HERE, NOT FRESHNESS ALONE.** The four *other* STIP
services (`WYDOT_STIP_AGOL`, `WYDOT_STIPCombined_AGOL`, `WYDOT_STIPProjects_2021`) are owned by
`Bridget.Wagner@hdrinc.com_HDR` — an **HDR consultant account** on org `04HiymDgLlsbhaV4` — and
were last modified 2020-07-10, 2020-07-31 and 2021-07-15. Stale *and* third-party. The wired org
was verified first-party via `/sharing/rest/portals/WI04Bd6haCzitbuQ` → **`name: "WYDOT"`,
`urlKey: "WYDOT"`**. A title containing the agency acronym is not evidence of agency ownership.

### Layer 2 "ALL" is not an independent layer

Measured on **complete** distinct-`project_id` sets, each proven complete by a
`resultOffset == count` re-query returning 0 features:

`L1\L2 = 0` · `L2\(L0 ∪ L1) = 0` · `L0\L2 = 5` · `L0 ∩ L1 = 8` · `|L0 ∪ L1| = 781 = |all three unioned|`

So **L2 = L0 ∪ L1 minus 5 point-only keys.** It contributes nothing, and wiring it alongside
L0/L1 would multi-count almost every project. ⚠️ The row-count arithmetic
(`1,065 + 706 = 1,771` vs `1,751`) only *hinted* at this — it is off by 20 and is consistent with
several topologies. **The key sets are what established it.**

Points declare `yields_to` lines (8 shared keys on the full sets, **6** on the wired forward
subset). Same class as ID/OH/ME/VT/UT/IA/VA; NY remains the counter-case where declaring a yield
would have dropped records.

### ⚖️ THE FORWARD WINDOW — a deliberate under-claim, not a recency filter

`extra_where: drft_year >= 2026` on both entries.

`drft_year` is an Integer fiscal year with a complete vocabulary on both layers (L0 11 values
summing exactly to 1,065, range **2020–2032**; L1 11 values summing exactly to 706, range
2021–2032) — and **it includes past years: 559 of L0's 1,065 rows are 2020–2025.**

This is where Wyoming **differs from Idaho's ITIP**, and the difference is load-bearing. Idaho's
every `ProgramYear` was 2027+, so bucketing the whole layer `proposed` was *provable*. Here a
2020-programmed project may well be built, and **the service carries no status column and no
evidence either way**. Bucketing those `proposed` would assert not-yet-built without evidence;
bucketing them `operating` would fabricate completion. They are therefore **excluded rather than
guessed.**

**The cost of that choice, stated plainly: 544 distinct projects wired of 781 total** (L0 256 +
L1 294 forward keys, overlap 6). Roughly 30% of the programme is deliberately left out.

🔭 **Annual maintenance:** the `2026` literal is fixed, so the window widens by a year every
January. Revisit annually — or drop the restriction entirely if WYDOT ever publishes a real
status column.

### Config notes

- **No status column on either layer** (schemas identical apart from `Shape__Length` on the
  polyline) → `status_const`, the MT/ADOT STIP shape, bucketed `proposed`.
- **No date field.** `drft_year` is a bare fiscal year; `ce11`/`con1` are **cost estimate
  doubles** (sampled: `ce11 160163.24`, `con1 2912058.76`). So `file_date`, `file_date_kind` and
  `recency_days` are absent — the shape 33 other wired programmed-work entries already use.
- **Type vocabulary complete on both layers** — L0 46 values summing exactly to 1,065 (45
  non-null + a genuine NULL on 1 row, left unmapped), L1 20 summing exactly to 706. The union of
  **52** non-null values is mapped → **0 unclassified** on either layer.
- **`use_type` calls:** roadway/structure/rail/ITS → `Utility`; airports, buildings, parking and
  **transit rolling stock** (the many `PURCHASE …BUS/MINI-VAN` values) → `Civic/Public`; planning,
  studies, administration and land acquisition → `Development`, the generic member — never
  `"Other"`.
- `project_id` encodes the year (`B25`4009 → 2025, `B30`5017 → 2030).
- `record_url_precision: "dataset"`, `spatial_zip_radius_mi: 3`, `out_fields` projected to the 10
  mapped columns.

Pinned by `test/wydot-stip-pair.test.mjs`, **proven to fail on 12 mutations** — including
dropping the yield, wiring layer 2, pointing at the HDR consultant org, dropping *or inverting*
the forward window, mapping `drft_year` or a cost estimate as a date, and claiming the programme
is built.

---

## 🚫 NORTH DAKOTA — NDDOT's OWN ORGS ENUMERATED, NO PROJECT REGISTER (2026-08-24)

**ND: 155 ZIP pages · 3 lit · 152 dark.** No registry entry covers ND.

### ⚠️ What question this stamp answers — and what the OLD one didn't

The prior ND row in the seven-zero-state table reads *"no first-party source — hits are City of
Minot (`maps.minotnd.org`) and a consultant, not NDDOT."* That answered **"are there
third-party candidates?"** It never enumerated **NDDOT's own accounts**, so it could not answer
*"does NDDOT publish a project register?"* — and that table has already been wrong twice (its AK
and HI rows were both later WIRED). WY's rejection in this same file was also wrong, disproved
earlier the same day.

**This stamp answers: NDDOT's own ArcGIS orgs were enumerated in full on 2026-08-24, and no
project/STIP register exists in them.** Scope of what was checked is below, so the next session
knows what NOT to redo — and what is still open.

### NDDOT's own orgs — enumerated complete, not sampled

| owner | items | of which services | project-register candidates |
|---|---|---|---|
| `NDDOT-GIS` | 75 (**total=75, complete**) | 26 | **0** |
| `NDGISHDP-DOT` | 11 (**total=11, complete**) | 11 | **0** |
| `NDGISHub` (state hub, not NDDOT) | 320 total | 47 sampled + 19 keyword-scoped | **0** |

⚠️ The `NDGISHub` listing **was truncated** (100 returned of 320) and was therefore closed with a
keyword-scoped query rather than left as an unchecked 220-item tail.

**A statewide control: `q=STIP AND "North Dakota"` returns `total = 0`** — no STIP item exists
anywhere on ArcGIS Online for this state. That is the query the Idaho lesson demands (search the
programme acronym), and here it genuinely returns nothing, unlike Idaho where ITIP was hiding.

### What NDDOT DOES publish (so nobody re-derives it)

- **Bridge inventory, 7 layers** — State Owned / Non-State-Owned / Poor Condition / Posted and
  Closed / Pre-1940 / Historic. This is **asset condition of existing structures**, the Idaho
  HPMS `WRONG_RECORD_CLASS` shape: an inventory of what exists, never programmed work.
- **Real-time road conditions** (Conditions-NE, Conditions-SW) and **RWIS** weather stations.
- **Basemaps** (~8), **Material Sources / Materials Geotechnical**, **Right-of-Way and Corner
  Recordation**, **Utilities District Viewer**.
- `NDGISHDP-DOT` is pure reference geography: city boundaries, county roads, highway number
  points, railroads, mile markers, state and federal roads, NDDOT districts.

### The one real candidate — probed and REJECTED on record class

**`planning_grant_applications`** (`utility.arcgis.com/usrsvcs/servers/12b63f03…/ext_ssl/`),
HTTP 200, 2 layers: `Grant Application Locations (Pts)` multipoint **32 rows** + polyline
**21 rows** = **53 rows**. Newest `last_edited_date` **2025-08-19**, so it is NOT stale.

Rejected anyway, on three independent grounds:

1. ⛔ **WRONG RECORD CLASS — decisive.** `Application_Status` is **Applied 25 · Awarded 6 ·
   NULL 1** of 32. **78% are unfunded funding requests.** These are grant *applications*
   (`Grant_Program` = RAISE, AID Demo; `Amount_Requested` / `Amount_Awarded` /
   `Total_Project_Cost`), not construction filings — one sampled row is an equipment purchase,
   "NDDOT Oversize Vehicle Measuring System". Rendering a speculative funding request as a
   development record on a resident's map is precisely what the anti-fabrication prime directive
   forbids.
2. **Volume is negligible** — 53 rows across 155 ZIP pages, the Montana `STIP Points` shape
   (5 rows) that was likewise not wired. It could not move 152 dark pages.
3. **Data quality** — `State_Biennium` contains a literal `YYYY-YY` placeholder and a `2023-20`
   typo among its 8 values.

### Still open (NOT checked — do not read this stamp as broader than it is)

- **Non-ArcGIS publication.** Only ArcGIS Online and NDDOT's own ArcGIS servers were enumerated.
  NDDOT's STIP may exist as a **PDF or a non-Esri web application**, which this pass did not look
  for and which would not be wireable by the existing connectors anyway.
- **Edge reachability of `utility.arcgis.com/usrsvcs/…` was NEVER tested**, because the candidate
  failed on record class first. That proxied path is the kind that commonly refuses the edge
  runtime (the Tampa/El Paso WAF shape), so any future attempt must run the 3× edge preflight
  before claiming it is reachable.
- **Cross-border control not run.** If a ND source is ever wired, the control is **Moorhead MN
  56560**, across the Red River from Fargo — the Council Bluffs shape, proving ND records do not
  leak onto MN pages.

---

## 🔧 SOUTH DAKOTA — a live double-emit fixed, and 12 unwired layers characterised (2026-08-24)

**SD: 126 ZIP pages · 95 lit · 31 dark** — already the healthiest state measured. Seven
`sd-stip-*` entries run off ONE service,
`https://dotgis.sd.gov/spearfishformation/rest/services/STIP/DOT_STIP_Approved/MapServer`.

### ⚠️ The service has 19 layers, not 10

Wired: **0,1,2,3,4,6,9**. The rest were never characterised until now:

| layer | name | geom | rows | distinct PCN | verdict |
|---|---|---|---|---|---|
| 5 | ADA | line | 11 | 6 | disjoint — wireable, negligible |
| 7 | Developmental STIP 2030-2033 | point | 197 | 151 | disjoint from all wired; **7 keys shared with L8** |
| 8 | Developmental STIP 2030-2033 | line | 184 | 117 | as above — a pair, would need a yield |
| 12 | Shared Use Paths | line | **0** | — | empty |
| 13/14/15 | Local Roads / State Highways | line | — | — | **road reference geography, not projects** |
| 16 | **Do Not Map** | point | — | — | ⛔ **publisher instruction, never wire** |
| 18 | Shoulder Improvement | line | **0** | — | empty |
| 19 | Local Structure Projects | point | 53 | 53 | ⛔ **48 of 53 keys already in wired L0** |
| 20 | Local Road Projects | line | 2 | 2 | disjoint — wireable, negligible |
| 21 | Developmental Local STIP | point | **0** | — | empty |

### ✅ THE FIX — one real double-emit, live since the SD wire

Layers **1 and 6 are both named "Safety"** — the same work category in two geometries, both
wired, neither yielding. **They share 2 `ProjectCtrlNbr`**, so those 2 projects were emitted
TWICE on any page within 3 mi of both geometries. `sd-stip-safety-points` now declares
`yields_to: sd-stip-safety-lines`.

**The measurement that matters is that this is the ONLY overlap.** Across all **21 pairs** of the
7 wired layers, every other pair shares **ZERO** keys — which is why the remaining five entries
correctly declare no yield, and why blanket-adding yields here would DROP records (the NY case).
Complete `ProjectCtrlNbr` sets per layer, each groupBy summing exactly to its own row count:
L0 216/330 · L1 74/104 · L2 105/140 · L3 108/199 · L4 59/430 · L6 31/153 · L9 42/44.

### ⚠️ THIS MAPSERVER REJECTS `returnDistinctValues` — with a 200

`?returnDistinctValues=true` returns **HTTP 200** carrying
`{"error":{"code":400,"message":"Failed to execute query."}}`. The first overlap pass read those
as empty key sets and would have reported **every pair as disjoint**, i.e. "no duplicates
anywhere" — a clean-looking false negative that would have left the double-emit in place.
**Measure overlap here with `groupByFieldsForStatistics`**, which this server does support. Same
200-wrapping-an-error shape as TxDOT's `returnCentroid` rejection.

### Not wired, deliberately

- **L19** would add 5 new projects and duplicate 48. Only wireable behind a `yields_to` on L0.
- **L16 "Do Not Map"** is an instruction from the publisher. It is not a dataset.
- **L7/L8 "Developmental STIP 2030-2033"** are the only material volume (381 rows). They are a
  points+lines PAIR sharing 7 keys, so they must be wired together with points yielding to lines
  — never one alone. **Record class is unresolved**: "Developmental" inside a service named
  `DOT_STIP_*Approved*` is a contradiction this pass did not settle, and it is the ND
  `planning_grant_applications` question in a new form. Schema was requested but not read before
  the fix shipped. **Do not wire on volume alone.**

Pinned by `test/sd-stip-layer-set.test.mjs`, proven to fail on **8 mutations** — reverting the
yield, reversing its direction, adding a yield to a disjoint pair, wiring L19, wiring L16, wiring
road geography, depending on `returnDistinctValues`, and moving the match key off
`ProjectCtrlNbr`.

---

## 🟢 NEBRASKA — the Program Book POINTS sibling wired (2026-08-24)

**NE: 174 ZIP pages · 138 lit · 36 dark** before this wire.
`https://gis.ne.gov/dot/rest/services/ProgramBookDOT/FeatureServer` has **exactly two layers**:

| layer | name | geometry | rows | distinct `ProjectNo` | state |
|---|---|---|---|---|---|
| 0 | Program Book Points | point | 337 | 130 | ✅ **wired now** — `ndot-program-book-points` |
| 1 | Program Book Segments | polyline | 558 | 437 | already wired |

Only layer 1 had ever been wired. This is the **same geometry-sibling gap as Montana's MDT
service** — and the reason the two states got opposite answers is volume: **MT's unwired layer 0
holds 5 rows, NE's holds 337.** Check the count before assuming a sibling is worth wiring, and
before assuming it is not.

### The overlap, on complete sets

Measured with `groupByFieldsForStatistics`, each groupBy summing **exactly** to its layer's row
count (337 and 558) — complete, not sampled:

`L0 130 distinct · L1 437 · shared 28 · L0-only 102 · union 539`

So layer 0 contributes **102 projects that exist nowhere else**, and would **double-emit 28**
without a yield. Points therefore declare `yields_to: ndot-program-book-segments` — the
ID/WY/OH/ME/VT/UT/IA/VA/SD case, not the NY counter-case.

⚠️ **`ProjectNo` is right-padded upstream** (`"STP-283-2(108)             "`). The yield hook
compares on **trimmed** string equality, which is what lets the match survive the padding — do
not "fix" the padding in config.

### Status is provably `proposed` — no forward window needed

`ProgramYear` is a complete **2-value** vocabulary summing exactly to 337: **`"2027"` (76)** and
**`"2028-2032"` (261)**. Both are future as of 2026-08-24, so `status_const: "Programmed"` →
`proposed` asserts nothing unevidenced. **This is the Idaho ITIP situation, NOT the Wyoming one**
where `drft_year` spanned 2020–2032 and forced an `extra_where` forward window that cost ~30% of
the programme.

`ProgramYear` also holds a **RANGE**, so it is not a date and is not mapped as one — no
`file_date` / `file_date_kind` / `recency_days`.

### `use_type` deliberately matches the sibling

`use_type_const: "Utility"`, same as layer 1. `TypeImprovement` was enumerated complete (**47
values summing exactly to 337**) and deliberately **not** mapped: it is free text carrying
publisher typos and near-duplicates — `Br` vs `Br.`, `Resurf, Br` vs `Resurf. Br`,
`Mill, Rusurf.` vs `Mill, Resurf.`. Mapping it on ONE layer while the sibling uses a flat const
would make **the same project render as a different use_type depending on which geometry
published it**.

Pinned by `test/ne-program-book-pair.test.mjs`, proven to fail on **9 mutations** — dropping or
reversing the yield, moving the match key, mapping `ProgramYear` as a date, adding
`recency_days`, diverging `use_type` from the sibling, using an off-vocabulary type, claiming the
programme is built, and stripping the NEBRASKA disambiguation.

---

## 🚫 NEW MEXICO — NMDOT's CATALOGUE ENUMERATED COMPLETE, NO CURRENT PROJECT REGISTER (2026-08-24)

**NM: 158 ZIP pages · 24 lit · 134 dark.** One entry covers NM, none statewide. NMDOT had
**never been probed** — `NMDOT` appeared **0 times** in this file beforehand.

### What this stamp answers, and its scope

**Question: does NMDOT publish a CURRENT project register?** Answer: no — and unlike the old ND
row, this is measured against the **complete catalogue**, not a keyword search.

**`orgid:hOpd7wfnKm16p9D9` paginated to exhaustion: `total=587`, 587 rows returned across 6
pages, 587 distinct item ids — no truncation, no duplicates.** Org confirmed first-party by NAME:
`/sharing/rest/portals/hOpd7wfnKm16p9D9` → **`name: "NMDOT ArcGIS Online"`, `urlKey: "NMDOT"`**.

Of 587 items, **237 are services**, and exactly **6** are project candidates. All six are
characterised below — none was left unexamined.

### The six candidates, every one closed

| item | rows | verdict |
|---|---|---|
| `NMDOT ESTIP Project Locations by Year` (`nmdot`, 2023-09-21) | 3 year-layers, **104 distinct** `CONTROLNUM` | ⛔ every FFY is PAST |
| `Roadway Projects` (`alma.pacheco_NMDOT`, 2025-05-14) | layer **4**, **30** | ⛔ completed awards |
| `Other Projects` (same, 2025-05-14) | layer 0, **8** | ⛔ completed awards, malformed keys |
| `Bicycle and Pedestrian Projects` (same, 2023-08-10) | layer **1**, **13** | ⛔ completed awards |
| `I40 Project Corridor (May 2022)` | — | single corridor, not a register (title-evident; rows not probed) |
| `NM_302370_SCurve_Project_Features` | — | single project, not a register (title-evident; rows not probed) |

**Maximum plausible volume across everything NMDOT publishes: ~155 records**, against 134 dark
pages in a state of New Mexico's size. Wyoming needed 544 projects to light 55 pages.

### ⚠️ Two findings that nearly produced a WRONG reject

1. **ESTIP is a decoy, and a four-state acronym collision.** New Mexico calls its programme
   **ESTIP**, not STIP — the control `STIP AND "New Mexico"` returns `total=2` with **zero**
   candidates, exactly the Idaho ITIP trap. But searching `ESTIP` surfaces **Arizona**
   (`lmurray@azdot.gov_adot`, `SPerfect@azdot.gov_adot`), **Rhode Island** (`RIDOA`,
   `risegis.ri.gov`) and **Tennessee** alongside New Mexico. Only org confirmation separates
   them. A first pass fixated on the ESTIP acronym and was about to stamp the reject on ESTIP's
   staleness alone — while `Roadway Projects` and `Other Projects`, **two years fresher and
   sitting in the same org**, were already visible in the same result set. **Read the whole
   candidate list; do not stop at the acronym match.**
2. **A recent `modified` date does NOT mean recent data.** `Roadway Projects` and `Other
   Projects` are stamped **2025-05-14**, but their `DateAwarded` values are **2018, 2019, 2022**
   — completed awards, not programmed work. The item was touched; the content was not. This is
   the Worcester lesson in reverse: check the DATA's own dates in BOTH directions, because item
   metadata can be misleadingly fresh as well as misleadingly stale.

### What NMDOT publishes instead (so it is not re-derived)

`National Highway System HPMS 2024 / 2025 / 2026`, `NMDOT State Owned Roads`, `Local Roads` —
**road inventory**, the `WRONG_RECORD_CLASS` shape already recorded for Idaho's HPMS layers and
North Dakota's bridge inventory: an inventory of what exists, never programmed work.

### Still open — do not read this stamp as broader than it is

- **Only ArcGIS Online was enumerated.** NMDOT's STIP may exist as a **PDF or non-Esri web
  application**, which this pass did not look for and which no current connector could ingest.
- **Two single-project items were rejected on their titles, not on row counts** (`I40 Project
  Corridor`, `NM_302370_SCurve`). Neither could plausibly be a statewide register, but neither
  was row-probed.
- **Edge reachability was never tested** for any NM host — every candidate failed on class or
  volume first. Any future attempt owes the 3× edge preflight.
- **Cross-border control not run.** If an NM source is ever wired, the control is **El Paso TX
  79821/79835** against Doña Ana County — the Council Bluffs shape.

---

## 🚫 OREGON · LOUISIANA · MISSISSIPPI — three DOT rejects, three different reasons (2026-08-24)

**378 dark pages across three states with no wireable statewide DOT source.** All three were
genuinely unprobed: **`Oregon`, `Louisiana` and `Mississippi` had 0 DOT entries** in the registry
(city permits only), and none appeared in this file. Each was rejected on a **different** ground,
so none of the three tells you anything about the other two.

### ⛔ OREGON — a real, current programme that is an INTERNAL WORKSHEET

**OR: 200 pages · 53 lit · 147 dark.** ODOT's own account `OregonDOTGIS` exists and publishes a
**2024–2027 STIP** — a programme window we are *inside* right now, unlike New Mexico's all-past
ESTIP. Org: `uUvqNMGPm7axC2dD` = **"Oregon ArcGIS Online"** (urlKey `geo`) — the STATE enterprise
org, first-party via the ODOT-owned account, the NDGISHub shape.

| service | geometry | rows |
|---|---|---|
| `2024_2027_STIP_Project_Points_ATNI_redone` (title: *…Project_Lines*) | polyline | **109** |
| `2024_2027point_projects_pedbike_scored` | point | **118** |
| `2024_2027_STIP_Project_Lines_ATNIC` | polyline | 2021 variant |

**Rejected on record class.** The 72-column schema is ODOT's internal prioritisation process, and
the field CONTENTS say so outright:
- `OTMeetingN`: *"Scoped for 21-24 in 2018 but **not selected**. These are a higher priority than
  I-205: OR213"*
- `OTActionIt`: *"What we need to add to the Business Case is to request the scoping team to
  provide a cost per tower… We also need to ensure to invite Duc (Electrical Team)…"*
- `ListStatus` is inconsistent across rows — `"Scoping - Update Prior scoping/estimate"`, `"150"`,
  `"High"` — alongside `Readytosco`, `Submitforp`, `PRIORITZAT: 76.279…`, and `AMReviewUR`
  pointing at a **Smartsheet review form**.

These are **candidate projects under consideration, explicitly including ones NOT selected**, with
staff deliberation in the fields. Rendering that as proposed development would present ODOT's
internal scoping notes as planned public work — the ND `planning_grant_applications` failure in a
sharper form (those were at least applications; these are meeting notes about what to maybe apply
for). Also `CostEstima` is a **Double on the line layer and the string `"Phase"` on the point
layer** — same field, different type per layer — plus shapefile-mangled duplicates
(`OBJECTID`/`OBJECTID_1`, `TARGET_FID`/`TARGET_F_1`, `Join_Count`/`Join_Cou_1`).

⚠️ **Title and service name disagree here**: the item titled `2024_2027_STIP_Project_Lines` lives
at a URL ending `..._STIP_Project_Points_ATNI_redone`. It IS a polyline — verified by probing
`geometryType`, not by reading either name. **Probe the geometry; never infer it from a name.**

### 🚫 LOUISIANA — agency org enumerated complete, no register

**LA: 177 pages · 50 lit · 127 dark.** `LADOTDOpenData` **enumerated to exhaustion: `total=336`,
336 rows across 4 pages** (200 in an earlier pass — 0 candidates; 136 in the final pass). 65
services in the tail. Staff accounts `LDOTD19A7`/`LDOTD2698` hold 20 items between them.

**No statewide project register exists.** The only title matches in the whole catalogue are
**`Last Construction`** and **`Last Improvement`** (2026-07) — road-inventory *year* attributes,
the same `WRONG_RECORD_CLASS` shape as Idaho's HPMS layers and North Dakota's bridge inventory.

⚠️ **The two fresh-looking candidates are an MPO, not the state.**
`Transportation Improvement Projects 2019–2022 (RPC)` and
`Obligated Project Locations FFY19–FFY24 (RPC 2025)` (both 2026-05) belong to the **New Orleans
Regional Planning Commission** — a metropolitan planning organisation covering ~8 parishes, not
DOTD and not statewide. Wiring an MPO under a `{state: LA}` coverage claim would assert statewide
coverage from regional data. *(An RPC entry scoped to its actual parishes is a separate question
this pass did not evaluate.)*

### 🚫 MISSISSIPPI — no agency presence found at all

**MS: 114 pages · 10 lit · 104 dark — 9% lit, the darkest state measured after ND.**

⚠️ **MDOT is a three-way collision and Mississippi is the one that owns nothing here:**
`mdot-stip-projects` is **Michigan**, `mdot-sha-project-portal` is **Maryland**. Mississippi's
MDOT is unwired *and* unfindable.

- `"Mississippi Department of Transportation"` → **`total=7`** across all of ArcGIS Online, **0
  agency-owned accounts**, 0 candidates. (Oregon returned 466, Louisiana 232.)
- `MDOT AND Mississippi` → 61 items, one candidate: a **consultant's** public-comment map
  (`SPWray@GarverUSA.com_Garver`).
- `Mississippi AND (highway OR transportation) AND type:"Feature Service"` → 448 items, **100
  services, 0 project candidates**.
- `mdot.ms.gov OR "MDOT Mississippi" OR MississippiDOT` → 12 items, 0 candidates.

Four query shapes, no agency org. This is a stronger absence than ND's (where NDDOT's orgs existed
and simply held no register).

### ⚠️ `STIP` IS A POOR NATIONAL SEARCH TERM — it collides with lease *stipulations*

The 3-state control `STIP AND (Oregon OR Louisiana OR Mississippi)` returned 34 items dominated by
**BOEM offshore lease stipulations** (`stip_7_259_below_seabed_poly`, `STIPULATION 10 SALE 256`,
`Stipulation10_Sale254` …) and **BLM mineral stipulations**. Combined with Idaho (ITIP) and New
Mexico (ESTIP), the rule is: **search the agency by NAME and enumerate its org; use the programme
acronym only as a supplement, and only where the state actually brands it that way.**

### Still open — scope limits of these three stamps

- **Only ArcGIS Online was enumerated** for all three. A PDF or non-Esri STIP would not have been
  found and could not be ingested by any current connector anyway.
- **Oregon's rejection is on record class, not availability** — if ODOT ever publishes an *adopted*
  STIP (as opposed to the scoping list), it would be wireable: the org, the geometry pair and the
  forward window are all already there.
- **Louisiana's RPC/MPO data was not evaluated as a region-scoped entry** — only rejected as a
  statewide claim.
- **No edge preflight was run** for any of the three; every candidate failed on class, ownership
  or absence first.

---

## 🟡 ALASKA — wire is CORRECT and current; 3 duplicate-traps recorded (2026-08-25)

**AK: 101 pages · 28 lit · 73 dark**, with **909 records** already placed by the wired
`akdot-stip-24-27`. Re-probed because 73 dark looked like a coverage gap. It is not one — but the
pass turned up one measurement worth keeping and three traps worth naming.

### The existing wire was verified, not assumed

`AKDOT_GIS` **enumerated to exhaustion: `total=662`, 662 returned, 662 distinct — no truncation.**
248 services, 28 project candidates, all triaged. `STIP 24 27 Approved Final` resolves to
`STIP_24_27_Final_NewSchema` — **exactly the service the registry entry points at.** The service
has a single point layer and 0 tables, so there is **no lines sibling** (unlike NE/MT/UT).

### ⚠️ 316 ROWS (14%) FAIL CLOSED ON A NULL STATUS — measured, previously unrecorded

Live groupBy on the wired layer, summing **exactly** to 2,282:

`Approved 1094 · Draft 591 · **NULL 316** · Retired 225 · Archived 56`

The entry's `status_to_bucket` maps Draft→proposed, Approved→approved, Retired/Archived→exclude.
**`NULL` is unmapped**, so those 316 rows fail closed and never publish. That is the correct
default — an unmapped status must never guess a bucket — but it had never been measured, and
14% of a layer being silently withheld should be a **deliberate** decision rather than an
accident. Recorded here so it is one. Do NOT map NULL to a bucket without evidence of what those
rows are.

### ⛔ THREE DUPLICATE-TRAPS IN THIS ORG — do not wire any of them

1. **Six hosted views of the layer we already wire** — `STIP 24 27 Approved Final view`, and
   `… Final 3/4/5/6/7 view` (all 2025-02). They are views of the SAME data. A future pass seeing
   six "new" STIP services in AKDOT's org would duplicate **2,282 rows apiece**.
2. **`STIP_24_27_Amendment_6`** (2026-07, the newest-looking item in the org) is a **DELTA, not a
   replacement**: **57 rows** (Approved 28 · Draft 13 · NULL 10 · Retired 6) versus the Final's
   2,282. It is the projects *changed* in amendment round 6. ⚠️ Its layer 0 is even **named
   `STIP_24_27_Final_NewSchema`**, identical to the wired layer's name — so name-matching alone
   would read it as the same source. **The Approved Final is NOT superseded by it.**
3. **`STIP_Service`** carries three layers including a polyline — but they are
   `Point_STIP_2020_2023` / `LRSE_STIP_2020_2023`, the **2020–2023** programme. Superseded.

### `Emergency Relief Projects on Highway Assets` — rejected on record class

445 polyline rows, genuinely good schema (`Project_Name`, `Project_Scope`, `Route_Name`,
mileposts) and a real 2025-12 item date. **Rejected**: these are **completed disaster-repair
expenditures**, not programmed work — sampled `NABESNA ROAD EARTHQUAKE PERMANENT REPAIRS` with
`From_Date` **2018-10-23**, `Fed_Expenditure` / `Total_Expenditures` populated, `To_Date` null
throughout. Same class as New Mexico's completed awards.

### The 73 dark pages are sparsity, not a source gap

**Only 20 of 73 carry ANY EPA facility** — 53 have zero on both dimensions. Those are remote
Alaskan ZIPs with no regulated facility and no highway project within 3 mi. The collect guard is
not implicated (it only fires when *cached* facilities > 0). Alaska is sparse, not under-sourced.

---

## 🟡 KENTUCKY — the KYTC SIX-YEAR HIGHWAY PLAN found and fully measured; wire is FOUNDER-GATED on 3 calls (2026-08-25)

**KY: 126 ZIP pages · 75 lit · 51 dark**, and **48 of the 51 dark pages carry EPA facilities** —
populated, reachable places lacking only a project source. `KYTC` / `Kentucky` appeared **0 times**
in this file beforehand; KY's 4 registry entries are all city/county, none statewide.

⚠️ **Kentucky's agency is the Transportation CABINET (KYTC), not a "DOT".** `KDOT` is **Kansas**.
Searching the DOT acronym finds the wrong state.

### The source: `SYPQuery` — Kentucky's enacted Six-Year Highway Plan, with geometry

`https://maps.kytc.ky.gov/arcgis/rest/services/Apps/ActiveHighwayPlanQuery_Ext_Prd/MapServer/0`
— polyline, **43,361 rows**, `where=1=1` answers `{"count":43361}`. It is
`Project_Locations_Line` ⋈ `TED_CHIPS_ACTIVEPLAN`, and it carries a real register's schema:
`SYP_RPT_DESC` (4000 char), `SYP_RPT_TYPEWORK`, `DIST_ITEM`, `COUNTYNAME`, `BMP`/`EMP` mileposts,
and **five phase blocks** (Plan / Design / Right-of-Way / Utility / Construction), each with
funding code, cost, fiscal year, stage, authorized amount and authorized date. Fresh —
`EXTRACT_DATE` max **2026-08-23**.

### ⚠️ A JOINED MapServer layer exposes FULLY-QUALIFIED field names — and the short names FAIL AS A 200

The first four enumeration queries returned `{"error":{"code":400,…}}` **inside an HTTP 200**, which
reads exactly like a hostile server. It was the instrument: on the joined layer every field is
`KYTCDynamic_Highways.DBO.TED_CHIPS_ACTIVEPLAN.<COL>`, so `outFields=DIST_ITEM`,
`groupByFieldsForStatistics=SYP_RPT_PRECONFLAG`, `returnDistinctValues` and `orderByFields` all
matched nothing. Re-run qualified, **every one works** — including the connector's own envelope +
`outSR=4326` + `resultRecordCount` shape. Same 200-carrying-an-error class as South Dakota.
- **Dotted keys are SAFE in `column_map`**: `sources/arcgis.ts::readCol` does plain `row[ref]` with
  no dot-path traversal (that feature is Socrata's). Verified in code before relying on it.
- Statistics on the join are unavailable regardless, so **vocabulary completeness was proved on the
  un-joined `ACTIVEPLAN` table** (`ActiveHighwayPlan_Ext_Prd/FeatureServer/3`, 18,683 rows).

### ⛔ THE VINTAGE TRAP: the layer holds EVERY Highway Plan back to 1996

`PLANYEAR` × `CUR_PLANYEAR_IND` enumerated complete — 16 groups summing **exactly to 18,683**
(1996 673 · 1998 933 · 2000 1,095 · 2002 856 · 2004 875 · 2006 1,030 · 2008 802 · 2010 913 ·
2012 1,009 · 2014 1,155 · 2016 1,105 · 2018 1,429 · 2020 1,269 · 2022 1,822 · 2024 1,932 ·
**2026 1,785**). Only `CUR_PLANYEAR_IND='Y'` is current, and it is **the publisher's own flag** —
a cleaner filter than Wyoming's `drft_year >= 2026`, because it costs nothing that is current.
**Wiring unfiltered would publish 1996 programme rows as live development.** Same superseded-vintage
class as Alaska's `STIP_Service`.

Filtered: **1,779 geometry rows · 1,785 plan rows · 1,578 distinct `DIST_ITEM`** — near one-to-one,
so there is no fan-out problem and **no `yields_to` question**.

### Both vocabularies complete, each summing EXACTLY to 1,785 on the current plan

`SYP_RPT_PRECONFLAG` (alias "Active or Inactive"): `A` 1693 · `I` 57 · `TentativeLetting` 28 ·
`Awarded` 4 · `Rejected` 2 · `Withdrawn` 1. (`InPreviousPlan` — 1,336 across all vintages — is
**absent** from the current plan, as it should be.)

`SYP_RPT_TYPEWORK`: **55 values**, self-describing (`BRIDGE REPLACEMENT(P)`, `MAJOR WIDENING(O)`,
`NEW ROUTE(O)`, `SAFETY(P)` …), including a literal **`UNKNOWN` (4 rows)** → the generic
`Development` bucket, never a guess (Phoenix rule). ⚠️ The vocabulary carries **suffixed and
un-suffixed duplicates** of the same work type (`MAJOR WIDENING` 24 vs `MAJOR WIDENING(O)` 46;
`RECONSTRUCTION` 43 vs `RECONSTRUCTION(O)` 136) — both spellings must be mapped or rows fall to
`unclassified`.

### The payoff, measured per page — not estimated

All **126** KY ZIP centroids probed with the connector's own 3-mile envelope against the
current-plan filter: **126/126 answered, all clean `{"count":N}`, 119 return ≥1 project.**

| | pages | would carry SYP | rows | avg | max |
|---|---|---|---|---|---|
| dark | 51 | **46** | 337 | 7 | 50 |
| already lit | 75 | 73 | 1,454 | 19 | 65 |

**KY 75 → 121 lit of 126 (96%)**, 5 remaining dark: 40461, 41007, 42206, 42356, 42378.
Max 65 rows on any page — no row-size concern anywhere.

### ✅ EDGE-REACHABLE, 3/3 spaced — and the probe's own payload shape corrected

`maps.kytc.ky.gov` from the deployed edge runtime: **16:52:23 → 200 / 3,239 ms · 16:52:56 → 200 /
3,085 ms · 16:56:16 → 200 / 3,432 ms**, `{"count":43361}` byte-identical in all three and identical
to pg_net. The current-plan filter: **200 / 302 ms, `{"count":1779}`**. No intermittency, no WAF.
- ⚠️ **The first edge-probe call returned 502 and was nearly recorded as a KYTC finding.**
  `edge-probe`'s body is **`{"targets":[{id,url},…]}`**, not `{"urls":[…]}`. A malformed payload
  produces a gateway error indistinguishable from an unreachable host. **Send one target you know
  answers, in the same call, every time.**

### 🔴 `pmtoolbox.kytc.ky.gov` IS SERVING AN EXPIRED TLS CERTIFICATE (measured 2026-08-25)

`PRECON_INFO_LINK` ("Additional Data (PM Toolbox)") is populated on **18,683 of 18,683** rows with a
genuine per-record URL — `https://pmtoolbox.kytc.ky.gov/SYPmapsPreconReport.asp?COMB=5-10016.00` —
which would be **record** precision. But that host fails TLS, and **two independent clients agree**:
pg_net `SSL peer certificate or SSH remote key was not OK`; Deno `client error (Connect): invalid
peer certificate: Expired`. Shipping it would hand every Kentucky resident a browser certificate
interstitial.
- ⚠️ It also ships with a **leading space** in the value. `extractUrl` trims, so no config
  workaround is needed — but do not "fix" it in the column.
- Omitting `record_url` from `column_map` makes the connector fall through to `dataset_url`
  (`sources/arcgis.ts:398`), which is the intended dataset-precision path.
- **Re-probe before assuming this is permanent** — a renewed certificate upgrades this to record
  precision in one line.

### `dataset_url` candidates — VERIFIED, after four guessed URLs 404'd

Guessing publisher page URLs failed four times here (`maps.kytc.ky.gov/highwayplan/` 404 ·
`/syp/` 404 · host root 406 · `transportation.ky.gov/Program-Management/Pages/Highway-Plan.aspx`
404 SharePoint PageNotFound). The two that actually answer:
- `https://transportation.ky.gov/Program-Management/Pages/default.aspx` — **200 / 370 ms**, the
  KYTC Division of Program Management landing page (the division that owns the Highway Plan).
- `https://maps.kytc.ky.gov/arcgis/rest/services/Apps/ActiveHighwayPlanQuery_Ext_Prd/MapServer` —
  **200 / 83 ms**, `"Highway Plan Projects service"`, `copyrightText: "KYTC"` (machine endpoint,
  Boulder/Philadelphia precedent).

### ⛔ Three KYTC candidates REJECTED, with receipts

1. **`Apps/ProjectControl/MapServer` — SURVEY MONUMENTS, not projects.** Its own
   `serviceDescription`: *"Displays the location of Kentucky Transportation Cabinet's **Right-of-Way
   monuments and Project Control**."* "Project Control" is the surveying term for geodetic control
   points. Its two layers are one layer at two scale ranges, not two datasets.
2. **`Apps/ProjectArchives/MapServer` — as-builts.** *"Archive of scanned KYTC project plans from
   **1909 to the present**."* Completed construction plans. `WRONG_RECORD_CLASS`.
3. **`SHIFT_2026_Statewide_Projects` — 40 rows.** SHIFT is KYTC's *prioritisation* formula, and the
   layer's own description says it "displays the 2026 local projects **prioritized through**" it.
   Candidate rankings, and 40 rows could not move 51 dark pages regardless.

### ⛔ The `ActiveHighwayPlan_Ext_Prd` FeatureServer's OWN layers cannot be wired

Layers 0/1/2 (`Awarded Current` / `Current` / `Previous Highway Plan Projects`) are **dynamic LRS
layers that reject `where=1=1` in every form tried** — `1=1`, `OBJECTID>0`, with and without
`returnCountOnly`. Per the NDOT standing answer, **`extra_where` can never rescue a `1=1` failure**
(`buildWhere()` always prefixes the spatial clause `1=1` and ANDs after it). `SYPQuery` on the
companion `…Query_Ext_Prd` MapServer is the queryable equivalent and is the one to wire.

### 🛑 `SYP_RPT_PRECONFLAG` IS **PRECON**-SCOPED — `I` MEANS PRECONSTRUCTION FINISHED, NOT PROJECT DEAD

**An earlier draft of this section proposed `I` → exclude. That was WRONG and would have dropped
43 AWARDED construction contracts.** The founder's precondition — *"confirm from KYTC's own
documentation or a pmtoolbox report what the code means; an unverified single-letter code is the
`999`/`On file` class"* — is what caught it. Recorded so the inversion is never re-derived.

`SYP_RPT_PRECONFLAG` × `SYP_RPT_STAGEC`, current plan, complete two-way crosstab summing **exactly
to 1,785**:

| PRECONFLAG | AWARDED | AUTHORIZED | SENTTOFHWA | ESTIMATED | REEST. | NON-SIXYEAR/UNK/NOTREQ. | null |
|---|---|---|---|---|---|---|---|
| `A` (1693) | 1 | 30 | 16 | 1566 | 2 | 6 | **72** |
| **`I` (57)** | **43** | — | 1 | 11 | — | 2 | — |
| `TentativeLetting` (28) | — | — | — | 27 | 1 | — | — |
| `Awarded` (4) | 3 | 1 | — | — | — | — | — |
| `Rejected` (2) | — | — | — | 2 | — | — | — |
| `Withdrawn` (1) | — | — | — | 1 | — | — | — |

**43 of 57 `I` rows are at construction stage `AWARDED`** — the contract is let. All 57 carry a
non-null construction authorized date; their max construction fiscal year is **2031**. The explicit
`Awarded` flag value holds only **4** rows, so `I` is where awarded projects actually live.

Named `I` samples, read directly:
- `6-1086.00` **REPLACE 4TH STREET BRIDGE OVER THE LICKING RIVER BETWEEN COVINGTON AND NEWPORT**,
  AWARDED, construction authorized **2026-03-16**
- `6-10036.00` I-471 bridge **at the Ohio River** (Campbell County), AWARDED, authorized 2024-01-05
- `5-22098.00` I-71 pavement, AWARDED · `10-178.00` KY 7 landslide repair, AWARDED, FY2026

The field is **`PRECON`**-scoped and its alias is *"Active or Inactive"*: it flags whether the
**preconstruction phase** is still open. `I` = preconstruction **finished**. Excluding it would have
removed the Covington 4th Street Bridge replacement from Kenton County's pages.

⚠️ **No written KYTC definition exists to settle this on paper** — every field carries
`"domain": null`, and **both** documentation hosts are unreachable (below). The evidence is
behavioural, and it is specific and sufficient; do not weaken it to "the alias says so".

### 🔴 THE EXPIRED CERTIFICATE IS KYTC-WIDE, NOT ONE STALE ENDPOINT

`datamart.kytc.ky.gov` (KYTC's own "Detailed Six Year Plan Project Information", `SYP20detail.asp`)
fails with the **same** `invalid peer certificate: Expired` as `pmtoolbox.kytc.ky.gov`, from both
clients. **Two independent KYTC hosts, same failure** — an agency-wide certificate problem, not a
single dead URL, and the reason this wire takes `dataset` precision despite `PRECON_INFO_LINK`
being 100% populated and genuinely record-precision.
- First-party ownership independently confirmed on Hub item `b55ba45fa1b6449d989351d683d6034b`:
  `owner: KYTCGIS`, `orgId: CcI36Pduqd0OR4W9` — the same org that hosts SHIFT. **No field
  dictionary** on the item.
- Edge reachability of the *data* host is now **4/4** (latest 200 / 3,952 ms, `{"count":43361}`).

### ✅ WIRED — `kytc-syp-highway-plan` (all three founder calls settled 2026-08-25)

**`record_url` → dataset precision**, omitted from `column_map` so the ladder falls through
(`sources/arcgis.ts:398`). **`dataset_url` → `https://transportation.ky.gov/Program-Management/Pages/default.aspx`**
(human page, owning division, verified 200 / 370 ms).

**Status buckets on a COMPOSITE `status_raw: [SYP_RPT_STAGEC, SYP_RPT_PRECONFLAG]`, because
NEITHER COLUMN ALONE IS CORRECT** — PRECONFLAG alone mis-files **47** approved rows as proposed;
STAGEC alone fails **72** rows closed on a null stage. `readCol` joins a column array skipping
empties, so a null STAGEC yields the bare `"A"` key — which is exactly why that key exists.
All **18** enumerated combinations are mapped, so a new one fails closed and is *named* in
`unmapped_statuses`:

- **proposed** — `ESTIMATED A` · `A` · `ESTIMATED TentativeLetting` · `ESTIMATED I` ·
  `REESTIMATED A` · `REESTIMATED TentativeLetting`
- **approved** — `AWARDED I` · `AUTHORIZED A` · `SENTTOFHWA A` · `AWARDED Awarded` ·
  `AUTHORIZED Awarded` · `SENTTOFHWA I` · `AWARDED A`
- **exclude** — `NON-SIXYEAR A` · `ESTIMATED Rejected` · `UNK A` · `NOTREQUIRED I` ·
  `ESTIMATED Withdrawn`

`Rejected`/`Withdrawn` are excluded **in the map, not via `extra_where`**, so they show up in
`excluded_by_status` instead of vanishing at source. Nothing is claimed `operating` — a
programmed plan never asserts built.

**The connector query shape was PROVEN LIVE before wiring**, not assumed: `where=1=1 AND (…)`
+ spatial envelope + qualified `outFields` projection + `outSR=4326` + `resultOffset` →
Louisville offset 0 returned **50** features, offset 2 returned **48** with the first
`DIST_ITEM` shifted (`5-10016.00` → `5-10064.00`), geometry `paths` present for
`featurePoint()` centroiding.

**Pinned by `test/kytc-syp-connector.test.mjs` (47 assertions), proven to fail on 19 mutations**
— including moving `AWARDED I` to exclude, dropping the bare `"A"` key, deleting or inverting the
vintage gate, un-qualifying a field name, collapsing the composite to one column, adding a
`record_url` on the expired-cert host, mapping `UNKNOWN` to an off-vocabulary `"Other"`, dropping
either duplicate spelling or the publisher typo, widening coverage to Ohio, and re-pointing
`service_url` at the unqueryable dynamic LRS FeatureServer. The connector is driven over a REAL
captured page (`fixtures/kytc-syp/louisville-current-plan.json`, pg_net request 33424), so the
`AWARDED I → approved` guard is end-to-end, not a config assertion.

⚠️ **A UI leak caught at generation time, worth the standing answer: the
`lib/generated/county-sources.json` LABEL IS USER-VISIBLE** on the development coverage card,
and `gen-county-sources.mjs` truncates `jurisdiction` **at the first EM-DASH**. The first draft
used a plain hyphen, so the internal *"KDOT is KANSAS"* note would have rendered to a Kentucky
resident. Caught by reading the generated diff rather than assuming it. **Use an em-dash before
any internal note in `jurisdiction`** — and the test now pins the truncated label.

**Cross-border control: Cincinnati OH 45202** — chosen over Evansville IN 47708 because it sits
~1 mi from the Kentucky line, so its 3-mi radius genuinely overlaps KY geography and a coverage
bug there would NOT present as an empty result. It emits nothing **and never fetches**.

⚠️ **Scratch table `public.ky_syp_probe`** (126 rows, zip → pg_net request id) holds the envelope
receipts above. Drop it once the wire is verified.

### Environment note — pg_net stalled repeatedly through this recon

The queue froze with `max_id` unmoved at least four times (queued 54 @31551, 58 @31847, 60 @32033,
61 @32095). `net.worker_restart()` clears it, but **not always immediately** — one stall persisted
through three restarts and ~4 minutes before draining. Not a source signal; do not read a stalled
queue as an unreachable host.

### 🚀 DEPLOYED + ROLLED OUT 2026-08-26 — KY 75 → 101 lit, and 20 pages held by the FRS guard

Deploy: `deploy-edge-functions.yml` run **32973534921**, all steps green including the fail-loud
`registry_incomplete_entries` gate. ⚠️ It ran on **`2c9199a`, not the merge commit `db1d232`** —
`main` had advanced by two automated commits (`47df40c` sitemap regen, `2c9199a` nightly
source-monitor) touching only `sitemap.xml` and `docs/source-monitor-report.md`. Delta reconciled
before trusting the deploy: neither touches the registry, and the entry + both `kytc-syp` files
are present on `origin/main`. **Rule #0a in practice — `main` moved and I did not move it.**

**Live production result: 126 pages · 75 → 101 lit · 51 → 25 dark · 27 pages carry KYTC ·
173 KYTC records stored.**

Anti-fabrication invariants over all 173 stored records — **0 missing `record_url` · 0 missing
coordinates · 0 unclassified · 0 outside the proposed/approved buckets · 0 pins outside Kentucky**
(lat 36.783–38.984, lng −87.321 to −84.186) · **1 distinct `record_url`**, confirming dataset
precision landed as designed. Both buckets and three `use_type`s are present, so the composite
status and the type_map both resolve in production, not just in the test.

### ⚠️ FIRING 51 AT ONCE BROKE THE FUNCTION — the edge runtime rate-limits at 12 req/min

The first rollout attempt produced **25 × HTTP 503 `{"code":"BOOT_ERROR","message":"Function failed
to start"}`** and **2 × HTTP 429 `"exceeded the rate limits (12 requests per minute) for this
service"`**. That reads exactly like a deploy that broke production. **It was not**: a single
request immediately after returned 200 with facilities 40 / development 274, so the failures were
concurrency-induced. **A BOOT_ERROR storm under fan-out is a LOAD signal, not a bad bundle — prove
it with one serial request before rolling anything back.** Re-fired in paced batches of 8.
⚠️ A `DO` block with `pg_sleep` between batches **exceeds the 60 s MCP statement timeout** — pace
across separate calls instead.

### The 20 held pages are the FRS guard doing its job — do NOT touch it

EPA FRS was genuinely degraded during the rollout: the `atlanta-dense` probe target was failing
(fresh, not stale, so a real outage rather than a dead probe), `epa_ok` was **false**, and **23 of
50 responses carried `epa.ok: false`**. `dev_refresh_collect()` refuses a row when
**(EPA unhealthy OR the row is fresher than 7 days) AND new facilities = 0 AND cached facilities > 0**.
Every KY row had been refreshed at 13:15 that day, so the freshness branch was true regardless.

Measured before writing, which is the only way to know: **50 responses · 45 carried KYTC records ·
26 wrote · 19 carried records but were blocked.** All 25 still-dark pages have `fac_before > 0`,
and **all 25 kept their facility counts unchanged** — proof the guard *refused* the write rather
than overwriting with a transient zero. Five of the 25 (40461, 41007, 42206, 42356, 42378) are the
genuinely sourceless ZIPs predicted in the coverage probe.

**Self-healing: the daily cron retries.** No manual step is required, and the guard must not be
relaxed to force them through — it is a §12 stop, and it is the same mechanism holding the Idaho,
Wyoming and Montana remainders.

⚠️ **Scratch tables `public.ky_syp_probe` and `public.ky_rollout` were DROPPED** after verifying
nothing was lost: the probe table's `req_id`s pointed at `net._http_response` rows already past
their **6-hour retention**, and every blocked row still carries its original `counts.facilities`,
so the pre-rollout baseline is recoverable from production itself.
---

## 🟢 NORTH CAROLINA — NCDOT STIP WIRED, statewide points+lines pair (2026-08-26)

**NC: 170 ZIP pages · 126 lit · 44 dark** before this wire, and **39 of the 44 dark carry EPA
facilities**. The dark set is concentrated where a statewide source reaches: **Chatham 12/12 ·
Union 9/9 · Buncombe 11/20 · Orange 7/10**, plus 2 Mecklenburg, 2 Wake, 1 New Hanover.
NC's 8 pre-existing entries are all city/county; there was no statewide source.

The lead was already in this file — a 2026-08-23 sweep recorded `gis11.services.ncdot.gov`
NCDOT_STIP as a "lead for LATER states" and never probed it.

### The source

`https://gis11.services.ncdot.gov/arcgis/rest/services/NCDOT_STIP/MapServer` —
`serviceDescription`: *"NCDOT 2026-2035Transportation Improvement Program (STIP) Projects.
(geoservice date: 7/16/2025)"*, `copyrightText`: **"NCDOT GIS Unit, NCDOT STIP Unit"**.
**First-party confirmed by NAME in the service's own metadata**, not by acronym.
**Edge-reachable 3/3 spaced** — 14:28:53 / 14:29:40 / 14:31:48 UTC, 200 in 475 / 470 / 503 ms,
counts byte-identical every round and matching pg_net exactly.

| layer | name | geometry | rows | in forward window |
|---|---|---|---|---|
| 0 | 2026-2035 STIP Points | **multipoint** | 1,120 | **556** |
| 1 | 2026-2035 STIP Lines | polyline | 1,943 | **755** |

⚠️ The **FeatureServer** endpoint of the same service returns **HTTP 500**; only the MapServer
answers. Do not "fix" the entry by switching endpoints.

### ⛔ THE WINDOW MUST BE A YEAR WHITELIST — `>= '2026'` SILENTLY ADMITS THE UNFUNDED PROJECTS

`ConstructionYear` is **`esriFieldTypeString`** and carries three different kinds of value at
once: years **2009–2035**, `NOT FUNDED`, and `FUNDED FOR PRELIMINARY ENGINEERING ONLY`. A
`>= '2026'` clause is a **lexical** compare, and `'N'`(78) and `'F'`(70) both sort **above**
`'2'`(50) — so the comparison form **includes** them.

Measured live, both forms, same layers:

| form | L0 | L1 |
|---|---|---|
| `ConstructionYear IN ('2026'…'2035')` | **556** | **755** |
| `ConstructionYear >= '2026'` | 598 | 958 |

**L0's +42 is exactly `NOT FUNDED` 4 + `FUNDED FOR PE` 38.** The naive form would have shipped
every unfunded project in the programme while *reading* like a forward window in review. The
whitelist also **fails closed** on any value NCDOT adds later.

⚠️ **L1's `ConstructionYear` vocabulary was NOT enumerated to completeness** — the groupBy read
was truncated, and L1's `+203` is one more than the 202 the known text values explain. The
whitelist is immune (it admits only the 10 named years), but **no L1 sum-check is claimed here.**

### The founder's three calls, 2026-08-26

1. **`NOT FUNDED` (88 rows across both layers) — EXCLUDED.** The Oregon unfunded-projects
   precedent.
2. **Empty `ConstructionYear` (471 rows, ~15%) — FAILS CLOSED**, and the reason it is not
   recoverable is recorded so nobody re-derives it: **the STIP layer carries no second column
   that disambiguates them.** There is no phase, programming or lifecycle field — only
   `RightOfWayYear` (same free-text problem) and `ProjectCost`. **If NCDOT ever exposes a phase
   or programming field, those 471 become reclassifiable.** Fail-closed today, not forever.
3. **Forward window, single entry.** Past-year rows (~1,031, some as old as 2009) are **not**
   mapped to built or approved — nothing in this layer evidences that they were built.

### Structure — points yields_to lines, on a MEASURED overlap

Distinct `TIP`: **L0 1,120 · L1 1,943 · shared 12 · L0-only 1,108 · L1-only 1,931 · union 3,051.**
Every TIP is unique *within* its layer.

⚠️ `returnDistinctValues` returned exactly the row counts (1,120 / 1,943), which is equally
consistent with "all unique" and "the parameter was ignored" — the South Dakota shape. **Positive
control:** the same call on `Mode` returned **7**, not 1,120. The parameter is honoured.

12 shared is small but **non-zero**, so this is the **NE case** — declare the yield or double-emit
those 12. (The NY counter-case is a *fully disjoint* pair, where declaring would DROP records.)
Decided by measurement, never inherited.

### Status is a const because the layer has NO status column

Every row surviving the window has a **future** construction year, so
`status_const: "Programmed in the NCDOT 2026-2035 State Transportation Improvement Program"` →
`proposed` asserts nothing unevidenced. The Idaho ITIP / WYDOT shape, not the Kentucky composite.
Nothing is claimed approved or operating.

### `Mode` is the type source — complete on both layers

Each vocabulary sums **exactly** to its row count: L0 1,120 = Highway 796 · Rail 193 · Aviation 72
· Transit 27 · Bike & Ped 24 · Ferry 7 · one empty string. L1 1,943 = Highway 1526 · Bike & Ped 390
· Rail 13 · Transit 11 · Aviation 2 · Ferry 1. The **single empty-string Mode is deliberately
unmapped** — mapping an empty string to a use_type would be a guess. Both entries carry the
**identical** type_map so a shared project cannot render as a different use_type depending on which
geometry published it (the NE rule).

### ✅ Multipoint geometry was CHECKED IN CODE before wiring, not assumed

Layer 0 is `esriGeometryMultipoint`, which this repo had never wired. `featurePoint()` handles it
via a `points` branch **added 2026-08-05** after `lake-county-il-construction-program` shipped
**77 records with ZERO pins across 27 ZIPs** — records that listed but never appeared on any map
view and were dropped by the point-scope-only materializer. Verified present before proceeding.

### ⛔ Rejected in the same pass, with receipts

- **`NCDOTApp_PreConViewer/PreConProjectsViewer`** — deployed **11/16/2019**, self-described as
  *"intended to be used in the viewer application only"*: a SharePoint-backing service, not a
  register.
- **The NCDOT_STIP FeatureServer** — HTTP 500 (above).

### 🔭 Logged as a follow-up, NOT wired — `NCDOT_ActiveConstructionProjects`

`NCDOT_RoadProjects/NCDOT_ActiveConstructionProjects` (263 points / 156 lines, a joined
`GdbGisuPub.HICAMS.*` layer keyed on the **same `TIP`**) is **live and fresh**: max
`ContractActiveDate` **2026-08-24**, `CompletionPercent` **0.00–94.99** corroborating its own
*"less than 95% complete"* definition, and `ContractStatus` a single value `ACTIVE` summing
exactly to 263. It would let a STIP row's status be **evidenced** rather than programmed.

⚠️ **Its honest limit — it resolves the POSITIVE case only.** Presence promotes a project to
under-construction; **absence proves nothing** (>95% complete, never started, or sitting in the
`Unmapped HiCAMS Contracts` table, which NCDOT's own description admits the spatial layers do not
cover). **Enrichment, never a substitute for the windowing decision.**

### 📌 STANDING ANSWER — read the DATA's own dates, never the ITEM's (both directions receipted)

- **NC:** `NCDOT_ActiveConstructionProjects` carries **`pub date: 2/7/2020`** in its service
  metadata while its data is fresh to **2026-08-24**. Stale metadata, live data.
- **NM:** `Roadway Projects` carried a **2025-05-14 `modified`** stamp over `DateAwarded` values
  of **2018 / 2019 / 2022**. Fresh metadata, stale data.

Both directions now have a receipt. The item's dates are not evidence either way.

### Pinned by `test/ncdot-stip-pair.test.mjs` — 96 assertions, proven to fail on 21 mutations

Including: swapping the whitelist for `>= '2026'` (the lexical trap), adding a past year,
diverging the two windows, dropping or reversing the yield, moving the match key off `TIP`,
claiming approved/operating, mapping `ConstructionYear` as a date, adding `recency_days`, mapping
the empty Mode, diverging the type_maps, widening coverage to SC, dropping `ConstructionYear` from
`out_fields`, re-pointing at the HTTP-500 FeatureServer, adding a record_url template, and
replacing the em-dash so the public label leaks the internal note.

**Cross-border control: Fort Mill SC 29715**, ~2 mi from the Mecklenburg line — its 3-mi radius
genuinely overlaps North Carolina, so a coverage bug there could **not** hide behind an empty
result. It emits nothing **and never fetches**.

### ⚠️ A registry-writing hazard found here — pin the escape regex to ASCII

The first apply produced **1,685 insertions / 1,584 deletions** instead of a clean additive diff.
The round-trip's escape regex is meant to be the range U+0080 to U+FFFF, but written with those
two bound characters as literals it had been mangled so the range **started at U+002D, the
hyphen** — re-escaping **every hyphen in the file**. Build it from pure ASCII instead —
`new RegExp('[\\u0080-\\uffff]', 'g')` — and **assert deletions === 0 before committing**, which
is what caught it.

### 🚀 DEPLOYED + ROLLED OUT 2026-08-27 — NC 126 → 161 lit, 44 → 9 dark, and every remaining dark page is an HONEST EMPTY

Deployed `get-address-report` from `main@e730da1` — the merge commit itself, not a later tip
(run 33079005178, deploy step green at 13:51:42Z). That is worth stating because the KY deploy a
day earlier had to run on `2c9199a` after `main` advanced under it and needed reconciling before
its receipts could be trusted. Here the ref and the merge commit are the same object.

**Baseline, taken BEFORE any NCDOT record could land:** 170 NC cached pages · **126 lit · 44
dark**, concentrated exactly where the PR predicted — Chatham 12, Buncombe 11, Union 9, Orange 7,
Mecklenburg 2, Wake 2, New Hanover 1.

**Live smoke, nothing persisted** (6 ZIPs through the deployed engine, all HTTP 200): 27231 Orange,
28031 Mecklenburg, 28079 Union, 28701 Buncombe, 27207 Chatham, plus the cross-border control
**29715 Fort Mill SC**, ~2 mi from the Mecklenburg line.

| zip | ncdot-stip records | other sources |
|---|---|---|
| 28031 Mecklenburg | 16 lines + 2 points | 11 EPA |
| 28079 Union | 12 lines + 6 points | 53 EPA |
| 28701 Buncombe | 1 line + 2 points | 22 EPA |
| 27231 Orange | 1 line | 29 EPA |
| 27207 Chatham | **0** | 33 EPA |
| **29715 SC (control)** | **0** | 55 EPA + **27 `scdot-project-viewer-lines`** |

The control is the half that carries the proof. 29715 is **not empty** — it returns 27 SCDOT
records — so its zero NCDOT records is the gate discriminating, not a blank page that would have
scored the same either way. Cache-wide the same fact holds at scale: of every page carrying an
`ncdot-stip-*` record, **`count(distinct state) = 1`, and that state is NC**.

**Invariants across all 195 cached NCDOT records on 35 pages:** 0 missing `record_url` · 0 missing
coordinates · 0 non-`point` scope · 0 unclassified · 0 outside the `proposed` bucket · **0 pins
outside NC** (lat 35.06–36.21, lng −82.60 to −79.22, Buncombe in the west to Orange in the east).
Two `use_type` values present — `Civic/Public` and `Utility` — so the shared `type_map` resolves in
production rather than defaulting.

#### ⚠️ THE `yields_to` HOOK IS **NOT** PRODUCTION-PROVEN BY THIS ROLLOUT — and the zero that looks like proof is empty

Querying for a TIP carried by BOTH entries on the same page returns **0**. That is not evidence.
The control says why: across the cached corpus, **`tips_under_both_entries_anywhere = 0` over 93
distinct TIPs** — no TIP appears under both entries *anywhere*, so there was never an overlap for
the hook to resolve. A dedup query run against a corpus with no duplicates returns zero whether the
dedup works or not.

The measured statewide overlap is **12 of 3,051 (~0.4%)**, so a 195-record sample containing none is
the expected outcome, not a surprise. What *was* verified is that the detector itself fires: an
injected known-duplicate returns 1 through the same query shape. **`yields_to` remains pinned by
`test/yields-hook.test.mjs` offline only.** Re-check this once NC coverage grows; do not upgrade it
to "verified in production" on the strength of a zero.

#### The 9 remaining dark pages are HONEST EMPTIES, not blocked writes — and that was checked, not assumed

The KY rollout left 20 pages held by the FRS facilities guard, so the same failure mode was tested
for explicitly: each dark page's own response was re-read for `epa.ok` and for how many NCDOT
records the engine actually returned.

**All 9 returned `epa.ok: true` and `0` NCDOT records** — Chatham 27207 · 27208 · 27213 · 27298 ·
27355, Buncombe 28709 · 28753, Orange 27541, Union 28112. There is simply no STIP project within
3 mi of those centroids. **Zero FRS-guard blocks this time.**

One page shows the guard's signature and is worth naming so it is not misread later: **27541 cached
1 facility, response 0**, so the write was refused exactly as designed. It carried no NCDOT records
either way, so the guard changed nothing about its lit/dark status. The guard was not touched — it
is a §12 stop.

#### Environment notes — the same two hazards as the KY rollout, both hit again

- **pg_net stalled three times** mid-rollout (queue frozen at 16, then 24, then 20 while `max_id`
  did not move). `net.worker_restart()` cleared each, but **not instantly** — the third took
  several minutes to take effect, and a restart that appears not to have worked has usually just
  not landed yet. Firing was paced in batches of 8 across separate calls against the edge runtime's
  12 req/min limit; **0 non-200 across all 44**, versus the 25 BOOT_ERROR 503s the KY rollout
  produced by firing 51 at once.
- **`pg_sleep` in the same statement as the counters reports PRE-SLEEP state.** `select pg_sleep(25),
  (select count(*) …)` returned the counts from the statement's own snapshot, which reads as "nothing
  progressed" when the queue was in fact draining. Poll in a **separate call**, never after a sleep
  in the same statement.

Scratch table `nc_rollout_worklist` dropped after confirming all 44 rows had fired and every ZIP is
recoverable from `development_reports` (0 zips absent from the cache).

## CA MUNICIPAL-TIER PASS #1 — ALAMEDA (2026-08-27): `candidates_exhausted` at the top-5 city tier

The 2026-08-05 CA pass stamped seven counties `MUNICIPAL_TIER_REQUIRED` and left Oakland and
Berkeley on the reprobe list. This is that reprobe, plus the rest of Alameda's city tier.
**Nothing was wired. No registry change.**

**Why Alameda was picked over the larger county.** Re-measured live (the 2026-08-05 numbers are
three weeks old): CA is **523 pages, 163 lit, 360 dark**. Alameda is 51 dark of 51 — but
concentrated: **Oakland 14 + Berkeley 9 = 23 pages from two wires**. Orange has 85 dark spread
across ~30 cities, best four = 26. Leverage per wire is ~3x better in Alameda.

### Oakland — REJECT. The permit-scoped count was a SUBSTRING TRAP

`data.oaklandca.gov` answers **14** results to `q=permit` against an unscoped denominator of
**313 datasets** — so the catalogue is reachable and populated, and 14 looks like the
2026-08-05 "no permit dataset" finding being overturned. **It is not.** Reading the names
instead of the count:

| what the 14 actually are | n |
|---|---|
| Residential Parking Permit Zones / Zone Map | 4 |
| Mobile Food Vending + Vehicular Food Vending | 5 |
| Alameda County / Gold Coast census tracts | 3 |
| Downtown Off-street Parking Facilities · Soft Story Buildings | 2 |

**Zero building-permit ledgers.** The newest `updatedAt` across all 14 is **2024-04-24**, and the
one genuinely development-shaped dataset — `Affordable Housing Production Pipeline` (`7rwb-vf8t`)
— last updated **2021-11-18**. The prior record was correct; only the count disagreed with it.
⚠️ This is claims-discipline rule 1 hit live, on the same shape as the "~10 Google feeds" miss:
**a count is a lead, not a fact.**

Two Oakland instruments were also wrong and were replaced rather than believed: a guessed org id
returned **72 bytes** (an invalid org, not an empty one), and an AGO query that searched
**groups** rather than content returned a *Caltrans District 4* group — the cross-org lookalike
trap. Neither is evidence about Oakland.

### Berkeley — REJECT on `STALLED_2015`, and the instrument that found it is the lesson

`data.cityofberkeley.info` is a **real zero, confirmed the right way**: 0 permit-scoped results
against a **44-dataset** unscoped denominator. The catalogue was reached; it carries no permit data.

**But the catalogue was never the whole question.** Berkeley's own self-hosted server answers 200:

    https://gis.cityofberkeley.info/arcgis/rest/services
    folders: CoB, Commission, GCGIS, Parks, Planning, Police, Public, PublicWorks, Utilities

⚠️ **`Planning/Accela` is NOT a permit ledger** — the name is the trap. It is the reference
basemap the Accela application consumes: 35 layers of Addresses, Parcels, Streets, Creeks,
hazard zones, zoning overlays, building outlines. No permit records anywhere in it.

The real candidates are `Planning/Building_Safety` layers **3 "Building Permit Types"** and
**4 "Building Permit Valuation"** — and they are a genuine per-record ledger:
`esriGeometryPoint`, per-record `APPLICATIONNUMBER` / `APPLICATIONSTATUS` / `PERMITSTATUS` /
`BUILDINGPERMITTYPE` / `PERMITVALUATION` / `FullAddress` / `APN` / `latitude` / `longitude`, and
`LASTISSUEDATE` as a true `esriFieldTypeDate`.

**Both layers return exactly 8,302 rows with byte-identical field lists** — the same dataset
rendered two ways (types vs valuation symbology). Only one could ever be wired; wiring both is
the Houston layer-0/layer-1 double-emit class.

**It is dead.** `max(LASTISSUEDATE)` = **2015-09-29**, min 1996-06-13, populated on all 8,302 —
**eleven years stale**. Same failure as Ventura's Oil Permits in the 2026-08-05 pass, and the
rule recorded there is what kept this cheap: *check the max date before enumerating the
vocabulary, not after.* One query closed it.

Secondary disqualifier, independent of staleness: **both vocabularies are opaque codes.**
`PERMITSTATUS` is 2 chars (`PP`), `BUILDINGPERMITTYPE` is 4 (`BP-0` 3,270 · `EL-0` 1,940 ·
`PL-0` 1,645 · `ME-0` 1,346 · `CEC1` 35 · `PL-2` 34 · `CEC2` 15 · `FI61` 11 · the rest ≤2).
That is the San Jose `"30"` / `999` class — nothing self-describing to map. Even fresh, this
layer would need a founder-approved codebook, and the mix is trades-dominated regardless.

### The rest of the county — REJECT, with denominators

| city | probe | result |
|---|---|---|
| **Fremont** | name-scoped AGO content search | `total:1` — a *Caltrans UC Davis Wildfire Assessment* layer. Cross-org lookalike, not Fremont. |
| **Hayward** | `openhayward.hayward-ca.gov` | **fetch failed** (DNS) |
| **San Leandro** | name-scoped AGO content search | `total:1` — "Creeks - from Data Portal" |
| **Alameda County** | `data.acgov.org` DCAT | **404** |
| **Alameda County** | own ArcGIS root | live, but the roster is boundaries / city limits / census tracts / **consolidated election precincts** — no permit or planning-application layer |

### Verdict

**Alameda stays `MUNICIPAL_TIER_REQUIRED` and adds `candidates_exhausted`** for its five
largest cities plus the county tier. The 51 dark pages ship on the EPA facilities floor and are
correct as they stand — empty is valid, fabricated is a defect.

**Reprobe list, with the specific thing to re-check rather than "try again":**
- **Oakland** — `Affordable Housing Production Pipeline` (`7rwb-vf8t`) is the right *shape*; it
  needs to start updating again. Re-check its `updatedAt`, not the catalogue's `q=permit` count.
- **Berkeley** — `Planning/Building_Safety` layer 3 needs (a) `LASTISSUEDATE` to advance past
  2015 and (b) a published codebook for `PERMITSTATUS` / `BUILDINGPERMITTYPE`. Both are required;
  either alone still fails.

## CA MUNICIPAL-TIER PASS #2 — ORANGE (2026-08-27): one candidate, and it needs a FOUNDER CALL

Second municipal-tier pass. **Nothing wired. No registry change.**

**Scope note that matters:** the 2026-08-05 CA pass stamped Orange `candidates_exhausted`, but
every probe it ran was **county tier** — an AGO title search, the OC org (`UXmFoWC7yDHcDN5Q`)
scoped to `permits` and to `development`, and two dead county hosts. **No city was probed.** That
stamp was never evidence about the municipal tier.

**Shape of the problem:** 85 dark of 92 pages, but spread across **46 places**, most at 1–2 pages.
The top seven hold 38: Irvine 10 · Santa Ana 6 · Garden Grove 5 · Orange 5 · Fullerton 4 ·
Huntington Beach 4 · Newport Beach 4. Anaheim appears nowhere in the dark list — `anaheim-land-use-cases`
already lights all 7 of Orange's lit pages, so the city tier is proven viable here.

### ⚠️ `GISOrangeCity` IS ORANGE CITY, **FLORIDA** — a cross-STATE owner-name trap

The AGO account whose name reads exactly like our target owns *"Septic To Sewer, Orange City
Florida"*, *"OC Septic to Sewer Future Property Connections"* and *"Orange City Pipe Rehabilitation
Projects"*. It is **not** the City of Orange, CA. The real one is
`jmcpherson@cityoforange.org_cityoforange` — identified by the **email domain in the owner string**,
not by the display name. Same family as the Kent DE/RI and Midland TX misses: **verify a city
account by its domain, never by a name that matches.**

Also worth keeping: an unscoped AGO search for a city name is **mostly universities**. "Irvine"
returned 161 items dominated by `_ucirvine`, `_CSULB`, `_USCSSI`, `_UPenn`, `_ucsc`. The
denominators were healthy everywhere (12–273) — the noise is in *who owns the results*, so filter
by owner before reading titles.

### The seven cities, each with a non-zero denominator

| city | dark | AGO total | what the CITY-OWNED accounts actually publish | verdict |
|---|---|---|---|---|
| **Irvine** | 10 | 161 | `Land_Districts`, `PlanningAreas_Districts`, `COI open space`, Sycamore pest infestation, 5G cellular sites | **no permit/project layer** |
| **Santa Ana** | 6 | 273 | zoning classifications, redistricting wards ×5, neighborhood associations, general plan, focus areas; *Major Development Activity Report* is a **StoryMap** | no per-record layer |
| **Garden Grove** | 5 | 12 | **no city-owned account in the result set at all** | nothing to probe |
| **Orange** | 5 | 20 | **`Active Planning Projects view` — a real Feature Service** | see below |
| **Fullerton** | 4 | 53 | *Major Development Activity* is a **Map Tour** — hand-authored `name`/`description` + Flickr `pic_url`, a storytelling app | not a data layer |
| **Huntington Beach** | 4 | 39 | *Community Development Major Projects Map* is a web map whose data is an **embedded `featureCollection`** (`CD_MajorProjects_shapefile_4940`) — an uploaded shapefile, **no service URL** | not fetchable |
| **Newport Beach** | 4 | 19 | `PermitJurisdictionAgency` is a jurisdiction-boundary layer; parks + community associations dashboards | wrong record class |

⚠️ **New standing answer: a web map is not a data source until you have walked it.** Both HB and
Fullerton *looked* like finds from their titles — "Major Projects Map", "Major Development
Activity". Walking `sharing/rest/content/items/<id>/data` showed both carry `featureCollection`
layers with the features **embedded in the web-map JSON**, so there is no REST endpoint for the
connector to page. The Frisco walk-the-app precedent recovers a service *when one exists*; here it
proves one does not.

### `city-of-orange-active-planning-projects` — WIREABLE, but a founder call on VALUE

`https://services5.arcgis.com/HsWup310bJE1lcGa/arcgis/rest/services/Active_Planning_Projects_view/FeatureServer/0`

- **177 rows**, `esriGeometryPoint`, wkid 102646 / latestWkid 2230 (CA State Plane — the connector
  requests `outSR=4326`, the CTDOT precedent).
- **Fresh**: newest `CreatedDate` **2026-05-20**. This is an *active projects* layer, so a
  three-month-old newest row is normal rather than the Ventura/Berkeley stall pattern.
- `CreatedDate` is an `esriFieldTypeString` in `yyyy-mm-dd`, so recency rides in `extra_where` as
  a **string compare** — never `recency_days`' `DATE` literal (the Anaheim standing answer). That
  format string-compares correctly.
- `PermitType` values are all **self-describing** — Planning Application 141 · Conditional Use
  Permit 6 · Site Plan 5 · Design Review 3 · Environmental Review 2 · Administrative Design Review
  1 · **blank 17**. ⚠️ **This vocabulary is INCOMPLETE as recorded** — the groupBy body truncated
  at 175 of 177, so ~1 value is unseen. It must be re-enumerated to exhaustion before any wire.
- No status column → `status_const` (Detroit / Cleveland / Nashville precedent).
- No per-record URL column → dataset precision on the city's planning portal (Boston / Philadelphia
  / SLO precedent).

**🛑 THE BLOCKER IS NOT TECHNICAL — IT IS WHAT A RESIDENT WOULD SEE.** The layer carries **four
fields**: `OBJECTID`, `PermitType`, `CreatedDate`, `GlobalID`. There is **no title, no address, no
case number, no description, no valuation**. So every rendered pin's label would be its
`PermitType` — and **141 of 177 rows carry the identical string "Planning Application"**. Five ZIP
pages would gain ~141 identical unlabelled pins plus 17 that fail closed on a blank type.

That is a change to what residents see, which the autonomy grant gates. ⚖️ **RESOLVED — the founder
ruled 2026-08-27: _"donot wait on e. your instruction is to coplete all zip codepages."_ The hold
above is SUPERSEDED; the source is WIRED and rolled out.** Kept as the dated record of why it was
held, not as a live gate.

### Verdict — WIRED AND ROLLED OUT (2026-08-27)

Wired in PR #951 (merge `f734652`), deployed from `main` on that commit. **Orange County went
9 → 23 lit pages** (83 → 69 dark); **16 pages carry 921 records**, far past the 5 originally
scoped — the 3-mi spatial envelope reaches well beyond the City of Orange itself.

| zip | place | recs | zip | place | recs |
|---|---|--:|---|---|--:|
| 92861 | Villa Park | 135 | 92869 | Orange | 81 |
| 92867 | Orange | 122 | 92705 | Santa Ana | 42 |
| 92866 | Orange | 112 | 92703 | Santa Ana | 22 |
| 92865 | Orange | 102 | 92870 | Placentia | 8 |
| 92868 | Orange | 102 | 92843 | Garden Grove | 6 |
| 92701 | Santa Ana | 90 | 92840 | Garden Grove | 6 |
| 92706 | Santa Ana | 83 | 92602 | Irvine | 5 |
| | | | 92780 / 92782 | Tustin | 3 / 2 |

**Invariants across all 921 records, cache-wide:** 0 missing `record_url` · 0 missing coordinates ·
0 non-`point` scope · 0 unclassified · 0 non-`proposed` · 0 missing `file_date` · 0 pins outside the
layer extent. `file_date` spans 2023-05-17 → 2026-05-20. **Bidirectional gate proof:** the 16
carrying pages are 16/16 CA/Orange, **0 outside coverage**, 1 distinct state, 1 distinct county —
and the control that makes that zero mean something is the 16 non-zero carrying pages themselves.

**Which ZIPs the source can reach was DERIVED, not guessed.** The layer's true extent was read live
(`returnExtentOnly`, request 77366): x −117.89822..−117.75311, y 33.77662..33.84463, over 177
features (`returnCountOnly`, 77367). A ZIP is reachable when its 3-mi query envelope overlaps that
rectangle. 16 dark ZIPs qualified; **92887 (gap 3.02 mi) and 92704 (gap 3.62 mi) were fired as
NEGATIVE CONTROLS and both returned 0**, confirming the model in the direction that could have
falsified it. Overlap is necessary but **not sufficient** — 92831 (gap 2.95) and 92832 (gap 2.29)
overlap and still returned 0, because the envelope corner covers a part of the extent with no
features. That is an honest empty, not a defect.

### ⚠️ STANDING ANSWER — CONCURRENT ZIP REFRESHES SILENTLY UNDERCOUNT EPA FACILITIES

Found here, and it is **not Orange-specific**. Firing many ZIPs at the edge function at once makes
FRS throttle; `frsFacilities()` responds by shrinking its search radius (the v13 back-off, working
as designed), so the report returns a **real but much smaller** facility count. Measured on the same
ZIP, same day, minutes apart:

| zip | concurrency | `radius_used` | attempts | facilities |
|---|--:|--:|--:|--:|
| 92867 | 6 | 0.25 | 15 | **5** |
| 92867 | 1 | 1 | 4 | **40** |
| 92865 | 6 | 0.25 | 14 | **5** |
| 92865 | 2 | 1 | 4 | **40** |
| 92868 | 6 | 0.25 | 16 | **1** |
| 92868 | 2 | 1 | 4 | **18** |

Development counts were **identical** across both runs (122 / 102 / 102) — only the EPA side moved.

**Nothing catches this.** `epa.ok` stays `true` (a radius shrink is deterministic, not an error);
the `epa_frs_probes` health signal read `ok=true` on both targets, 5 minutes fresh, throughout —
because the probe fires only 2 points and is never itself throttled. And `dev_refresh_collect`'s
facilities guard only refuses a **zero**, so `18 → 5` writes straight through. A batch refresh can
therefore quietly delete real EPA facilities from live pages and report success.

**The rule: never collect a batch refresh without diffing new vs cached facilities per ZIP first.**
Re-fire any ZIP whose count dropped, at concurrency ≤ 4 (measured safe here: `radius_used` 1–1.5,
3–7 attempts), and only then collect. Every page in this rollout ended at a facility count **equal
to or greater than** its cached value; that was achieved by re-firing, not by luck.

#### 🔴 IT IS ALREADY HAPPENING IN PRODUCTION — MEASURED, not inferred (2026-08-27)

`cron.job` 14 `dev-reports-rolling-refresh` runs `dev_refresh_tick()` **every 15 minutes**, and
`dev_refresh_tick(_batch integer DEFAULT 250, …)` → `dev_refresh_fire_batch` fires **250 ZIPs
concurrently**. That is 60× the concurrency at which 92867 collapsed 40 → 5.

Radius distribution over the tick's OWN responses, last 3 hours (2,905 responses; the total is
quoted so a small degraded count cannot read as "clean"):

| `radius_used` | responses | facilities returned |
|---|--:|--:|
| (null / failed) | **1,650** | 0 |
| 3 (full) | 424 | 6,085 |
| 2 | 131 | 1,606 |
| 1.5 | 160 | 821 |
| 1 | 206 | 1,163 |
| 0.5 | 152 | 201 |
| 0.25 | 182 | 72 |

**Only 424 of 2,905 (15%) got the full 3-mi radius.** The 1,650 zeros are mostly refused by the
existing guard — that part works. The danger is the degraded-but-nonzero band, which writes
straight through: **87 pages currently store a facility count taken at a sub-mile radius**, in a
3-hour window alone.

Four of those were re-fired at concurrency 4 and compared against what was stored:

| zip | stored (throttled) | true (re-fired) | radius then → now |
|---|--:|--:|---|
| 78729 Austin TX | 3 | **35** | 0.25 → 3 |
| 11566 Merrick NY | 4 | **18** | 0.25 → 1.5 |
| 46149 Lizton IN | 5 | **10** | 0.25 → 3 |
| 10169 Manhattan NY | 23 | 23 | 0.25 → 0.25 |

Understated by **2× to 11.7×** on three of four. All four re-collected at their true values.

⚠️ **10169 is the control that stops this becoming a bad rule: a SMALL RADIUS IS NOT BY ITSELF
EVIDENCE OF THROTTLING.** Midtown Manhattan legitimately shrinks to 0.25 mi because FRS's process
limit is *density*-driven — that is the v13 back-off doing its job. The discriminator is whether
re-firing at low concurrency returns a **larger** radius, not the radius value alone.

#### ✅ FIXED AND DEPLOYED — PR #952, merge `030b955` (2026-08-27)

**The root cause was not concurrency itself. It was a CODE BUG that concurrency exposed: a
TRANSIENT failure was shrinking the search area.** In `sources/epa-frs.ts`, when the three retries
at a radius were exhausted, the inner loop exited normally and the **outer loop advanced to the
next, smaller radius** — so a flaky upstream silently narrowed the search until some tiny circle
answered:

```ts
for (const rad of frsRadii(radiusMi)) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (ok) return ...;
    if (tooBig) { reason = "process_limit"; break; } // too large → next smaller radius
    reason = "transient";                            // else transient → retry the same radius
  }
}                                                    // ← ...but then shrank anyway
```

That contradicts **the module's own docblock and this repo's CLAUDE.md**, which both say the ladder
shrinks *only* on the deterministic process-limit error and retries in place on a transient,
"shrinking there undercounts". **The documented intent was right for months; the code never
implemented it.** Under load every rung fails transiently, the ladder walks to 0.25 mi, and that
circle returns a real-but-tiny count as `ok:true` — invisible to every guard.

**The fix:** the first radius to exhaust its retries returns `ok:false`, so the caller preserves
last-known-good instead of overwriting it with a smaller truth. **The density back-off is
deliberately untouched** — a process-limit refusal still steps down, which is what dense pages
legitimately need (10169 Midtown Manhattan answers only at 0.25 mi, loaded or not).

**Live proof — the same 6 Orange ZIPs re-fired as a batch of 6, the exact condition that broke:**

| zip | before | after |
|---|---|---|
| 92867 | 5 @ r=0.25 | **40 @ r=1** |
| 92865 | 5 @ r=0.25 | **40 @ r=1** |
| 92868 | 1 @ r=0.25 | **18 @ r=1** |
| 92701 | 0 | `ok:false`, r=null — honest refusal, kept cached 29 |
| 92866 | — | `ok:false`, r=null — honest refusal, kept cached 9 |

**Not one response came back at 0.25 or 0.5 mi**, and the two that could not get a trustworthy
answer said so; `dev_refresh_collect` refused those writes and both pages kept their cached counts
with `refreshed_at` untouched. Regression: `epa-result-semantics` cases 12 (pins the fix; asserts
no request is ever made *below* the failing radius) and 13 (pins the density path so it cannot
overcorrect), both driving the shipped module, verified by mutation.

⚠️ **The two rejected alternatives, so nobody re-proposes them:** lowering `_batch` would push a
full-fleet cycle from ~13 h to ~33 days; tightening the collect guard to refuse any unexplained
*decrease* would freeze pages at stale inflated counts, since — unlike a retired source — a
genuinely closed facility has no `explained` path.

#### ✅ FIRING CONCURRENCY MEASURED AND SET — 8 every 2 minutes (2026-08-28)

The fix makes degradation honest, which means a refresh that would have written an undercount now
correctly returns `ok:false` and is refused. Under `_batch=250` that traded "silently wrong" for
"correct but stale", so the batch size was **measured, not guessed**.

**Method — the same 32 ZIPs in every arm**, so batch size is the only variable. Pool drawn from
pages with cached `facilities > 0` (so a degraded read is detectable), `cron.job` 14 **paused for
the duration** so the 250-wide tick could not contaminate the signal, and the queue confirmed
empty before each arm.

| arm | HTTP 200 | `epa.ok` | % of 32 | avg attempts | answered at full 3 mi |
|---|--:|--:|--:|--:|--:|
| A: 32 at once | 29 | 16 | **50.0%** | 2.21 | 16 |
| B: 16 at a time | 32 | 28 | **87.5%** | 1.72 | 22 |
| C: 8 at a time | 32 | 32 | **100%** | 1.69 | 22 |

⚠️ **The internal control that makes this a real result: 22 ZIPs answered at the full 3 mi in BOTH
B and C — identical.** The pool's density profile (22 full / 10 legitimately shrunk by the
process limit) is stable across batch sizes, so the thing moving is the failure rate, not the
geography. Without that control, "more ZIPs succeeded" could just have been a different mix.

**Both ends are measured.** The live tick at `_batch=250`, running for 12 hours *after* the fix
deployed: **1,932 responses, 275 with `epa.ok` — 14.2%.**

| | fired/day | yield | **clean refreshes/day** |
|---|--:|--:|--:|
| was — 250 every 15 min | 24,000 | 14.2% | ~3,408 |
| now — 8 every 2 min | 5,760 | ~100% | **5,760** |

**Firing 4.2× fewer requests yields ~1.7× more correct refreshes.** Applied to `cron.job` 14:
`*/2 * * * *` running `select public.dev_refresh_tick(8, 20);`. Full-fleet cycle 12,722 pages ÷
5,760/day ≈ **2.2 days**, which is well inside the rate at which permit data changes.

**Live confirmation at the new setting — 4 consecutive automated ticks, ~6 minutes: 31 of 32
`epa.ok` (96.9%)**, avg 1.44 attempts, 435 facilities returned. That is the *sustained* rate, not
a single burst, which is what the 2-minute cadence had to clear.

⚠️ **`pg_net.batch_size` (200) is the wrong lever and must not be touched for this** — it is a
DATABASE-WIDE setting shared with the ingest pipeline, so narrowing it to protect FRS would
throttle everything else in the project.


## NORTH DAKOTA WIRE PASS (2026-08-28) — the rejection was a search artifact

**ND's two standing verdicts ("no first-party source", "no first-party org — CONFIRMED") are
OVERTURNED.** Both were reached by ArcGIS *search*, the same method already proven wrong for
NH, OK and WV, and all three of those were later wired. ND was the fourth in that batch.

| host | result |
|---|---|
| `nddot.maps.arcgis.com` | **REAL org** `EDijJFsQQwgz8X53` "North Dakota Dept. of Transportation" |
| `bismarck.maps.arcgis.com` | **REAL org** `XxHmL09eFqJWI0gE` "City of Bismarck, ND" |
| `fargond` / `grandforks` / `ndhub` `.maps.arcgis.com` | generic anonymous portal, `id:null` — **not orgs** |

⚠️ **`ndot` is NEVADA.** An acronym search for ND is polluted by an unrelated live org for the
wrong state, which is part of why the original pass concluded absence. North Dakota is **NDDOT**.

### Wired

**`nddot-special-road-fund-projects`** — Special Road Fund 2025-2026, statewide, 47 points, real
named projects (`Arnegard - Ball Diamond Road Improvements`). `IMPROVE` complete: 20 values
summing **exactly to 47**, 0 blank. `SRF_Year` is a single value, so every row is current.
`use_type_const: Utility` + `status_const: Programmed` per the NE/MT/SD/UT/TX DOT precedent.
No date field exists — acceptable (`file_date` is optional; five wired entries omit it).
Both guessed NDDOT program URLs return a real `Page not found | NDDOT` 404, so nothing was
templated: dataset precision on the service URL.

**Rollout: ND 3 → 8 lit pages, 1,032 records across 8 pages.** SRF landed on **exactly the 6
pages predicted before wiring**; Bismarck carries 3. Invariants: 0 missing `record_url`,
0 missing coordinates, 0 unclassified. Gate proof: 0 records outside ND, and 0 Bismarck records
outside Burleigh.

### Rejected, with receipts

- **TA_FY2028** — the service self-describes as *"Transportation Alternatives webmap to be used
  by committee"*: an internal working layer, not a public register.
- **NDDOT Bridge Inventory** (7 layers) — asset registers, not projects (North Richland Hills class).
- **Minot** — server live (10.81, folders incl. `PublicMaps`) but that folder returns
  `{"error":{"code":499,"message":"Token Required"}}`. Not public.
- **Fargo / Grand Forks** — `gis.fargond.gov` and `gis.grandforksgov.com` both unreachable. The
  only Fargo permit layer on ArcGIS is `2025_Building_Permits_Fargo` owned by
  `david@horizonfargo.com_CCIM`, a **private commercial broker** — third-party, and precisely the
  "a consultant, not NDDOT" trap the original verdict named. Fargo (30 dark) and Grand Forks (21)
  remain the state's largest unclaimed prizes.
- **Flex Fund Approved Projects** — real, 14 rows, left unwired pending need.

### ⚠️ Two process lessons from this pass

1. **CHECK THE REGISTRY FOR EXISTING STATE COVERAGE BEFORE RECONNING.** Bismarck was **already
   wired** (`bismarck-building-permits`, PR #878). This pass rediscovered it from scratch —
   including re-deriving its owner-PII fencing — because coverage was never checked first.
2. **ND is genuinely low-density, not source-poor by oversight.** 155 rural ZIP pages spread wide;
   even a good statewide source reaches few centroids. Measure the lift BEFORE spending a wire:
   the 6-page prediction here was computed from the layer's live extent and matched exactly.


## OREGON PASS (2026-08-28) — no new source; two corrections that matter more

**OR was already wired** (`portland-building-permits` covering Multnomah/Washington/Clackamas,
`salem-structure-permits` Marion, `bend-or-permit-applications` Deschutes). Checking that FIRST is
the ND lesson applied, and it reframed the work: of OR's 147 dark pages, **68 sit in counties that
already have a source** and only **79** are in counties with none (Lane 37, Jackson 18, Yamhill 12,
Benton 9, Hood River 3).

### ⚠️ CORRECTION TO THE HEADLINE DARK METRIC — 2,602 is not the number of empty pages

"Dark" has been measured as *0 sites carrying a `source_registry_id`* (the UT/AZ standing answer,
which exists to measure MAP-RENDERING source data). Measured cache-wide 2026-08-28:

| | pages |
|---|--:|
| total | 12,722 |
| lit by the registry metric | 10,120 |
| **"dark" by the registry metric** | **2,602** |
| — of those, carrying REAL development content from the planning-notices path | **504** (4,227 records) |
| — **truly empty (no development content at all)** | **2,098** |

**504 pages a resident would see content on are counted as dark.** The registry metric is still the
right instrument for *source coverage*, but it is NOT the count of empty pages, and campaign
reporting should say which one it means. Found because OR 97144 stored 15 development records with
`sourced_stored = 0`.

### Rejections, with receipts

- **Corvallis** — `corvallis.maps.arcgis.com` IS a real org, `Qlfno8RRTw2bY041`, named
  **"Corvallis S.p.A."** — an ITALIAN corporation (`S.p.A.` = Societa per Azioni), not the City of
  Corvallis, Oregon. The WV/"World Vision" trap exactly: a live org for a completely different
  entity. Wiring it would have published an Italian company's data on Oregon pages. **Always read
  the org NAME, not just the id.**
- **Eugene / Lane (37 dark, the state's biggest prize)** — `eugene`/`lanecounty`.maps.arcgis.com
  return the generic anonymous portal. The city's real Hub (`mapping.eugene-or.gov`) offers
  "Where Eugene Development is Happening", but walking app -> web map -> operationalLayers shows it
  is a **Buildable Lands Inventory** (zoning, UGB, "Development Potential 2012-2032", protected
  areas) — planning-capacity polygons, not permit records. The city's own server
  `gis.eugene-or.gov/arcgis/rest/services/PDD` has 12 services, ALL cadastral reference
  (Address/Buildings/Taxlots/Zoning/Historic/Property) — **no permits layer**.
  **LCOG is a real org** (`9s1YtFmLS0YTl10F`, 465 items) and is the remaining lead, unexhausted.
- **RVCOG is a real org** (`ULDicaHfvMRD52nd`, Rogue Valley COG) carrying MPO **TIP/RTP project
  layers** — a STIP-class candidate for Jackson (18 dark), unexhausted.

### 🔭 Also found: `public.dev_refresh_targets` is an ORPHANED QUEUE

792 unfired rows, and **nothing drains it**: `dev_refresh_tick` calls `dev_refresh_fire_batch`,
which selects from `development_reports` by oldest-refresh rotation and never reads
`dev_refresh_targets`. `dev_refresh_fire_targets()` exists but no job calls it. Harmless today (no
behaviour depends on it) but do not "queue" a rollout there expecting it to run — the oldest-refresh
rotation is what actually re-fires pages, on the ~2.2-day full cycle.


## IOWA PASS (2026-08-28) — a genuine source desert, and NOT a rollout gap

Coverage checked FIRST (the ND lesson): IA has exactly one wired source,
**`iowa-dot-bid-projects`** (statewide), reaching **60 pages with 225 records**.

**IA: 225 pages · 83 lit · 142 registry-dark · but only 106 TRULY EMPTY** (36 of the dark carry
real content from the planning-notices path — see the dark-metric correction in the Oregon pass).

Truly-empty by county: Linn 17 (Cedar Rapids) · Dallas 16 · Warren 15 · Polk 14 (Des Moines) ·
Scott 13 (Davenport) · Black Hawk 11 · Johnson 10 · Pottawattamie 9 · Dubuque 1 · Story 0.

### ⚠️ IOWA IS NOT A ROLLOUT GAP — measured, not assumed

Oregon's covered-but-dark pages were **25% recoverable** by a simple re-fire. Iowa is **0%**:
6 truly-empty pages re-fired through the live engine returned **0 development records and gained
0 pages**. The statewide DOT genuinely does not reach them, so the only lever here is a NEW source.
**Run this 6-page re-fire test before reconning any state** — it costs one batch and tells you
whether you are looking for a source or just a refresh.

### Rejections, with receipts

- **`data.iowa.gov` is NO LONGER A SOCRATA PORTAL.** The catalog API returns 404 and the site
  returns a Next.js error page. ⚠️ **This zero is trustworthy only because of its POSITIVE
  CONTROL**: the identical query against `data.cityofchicago.org` returned **66 results**, proving
  the endpoint and query shape work. A bare 404 from a catalog API is otherwise indistinguishable
  from a malformed query.
- **Des Moines** — `desmoines.maps.arcgis.com` IS a real org (`HT7H9QGiZQoRJDpJ`, "City of Des
  Moines"), 77 items, but the only permit-adjacent layers are **Building Footprints** (asset
  inventory) and **Development Control Zones** (zoning polygons). No permit ledger. Inventory
  rejection class.
- **Cedar Rapids** (`cedar-rapids`, `cityofcr`) and **Iowa City** (`icgov`) and **`dsm`** — all
  return the GENERIC ANONYMOUS PORTAL (`id:null`). Not orgs.
- **`data.dsm.city`** — 404, not a Socrata domain.

**Not exhausted:** Davenport/Scott (13), Waterloo/Black Hawk (11), and the Iowa cities' own
non-ArcGIS-Online permit portals (Accela / eTRAKiT / city GIS servers) were not probed. Iowa's
municipal tier likely needs the city-GIS-server path (the Frisco/Eugene pattern), not AGO orgs.

---

## DARK-BACKLOG TARGET CORRECTION (2026-08-28) — the campaign was aiming at the wrong 2,602

Measured nationally, joining `development_reports` to `communities` (`level='zip'`) and calling a
page **lit** when its cached `sites` array holds ≥1 record with a non-null `source_registry_id`:

```
12,722 pages · 10,120 lit (79.5%) · 2,602 dark · 546 counties
```

Classifying each dark page by whether ANY registry entry already covers its `(state, county)` —
the 42 statewide states plus the 42 county-scoped keys in `lib/generated/county-sources.json`:

| class | dark pages |
|---|---|
| in a county a source ALREADY covers | **1,919** |
| in a county NO source covers | **683** |

⚠️ **The 1,919 are NOT a rollout gap, and treating them as one is how the campaign would have
burned weeks re-firing pages that are already correct.** Their refresh timestamps settle it:

```
oldest dark refresh  2026-08-15 10:00Z      newest  2026-08-28 17:42Z
older than 30 days   0
older than  7 days   51
refreshed within 7d  1,868
```

**1,868 of the 1,919 were refreshed within the last seven days, through the live engine, with
their covering source active — and still emitted zero registry records.** They are honest
geographic empties: a statewide DOT register has no project within the 3-mile envelope of those
ZIP centroids. The remaining **51** are the only recheck pool, and `dev_refresh_fire_batch`
rotates on oldest-refresh, so they are already next in line and self-heal with no action.

**This is the Iowa result generalised.** Iowa's 6-page re-fire test returned 0 records and 0 pages
gained precisely because Iowa's dark pages sit under a statewide DOT that does not reach them —
covered, refreshed, and legitimately empty. Oregon's 25% recovery was the exception, not the rule.

**The real frontier is the 683 uncovered pages, in 42 counties across 8 states.** Every one of
those counties is **100% dark** (`dark == pages`), which is the positive control on the
classification: a county with zero covering sources has zero lit pages, exactly as it must.

```
CA Alameda 51 · CA Contra Costa 43 · CA Sonoma 40 · OR Lane 37 · CA Ventura 34 · CA San Mateo 31
LA Caddo 25 · NM Doña Ana 23 · MS Hinds 22 · GA Cobb 22 · NM Taos 21 · NM San Juan 20
LA St. Tammany 18 · OR Jackson 18 · LA Calcasieu 18 · NM Otero 17 · LA Lafayette 16 · LA Livingston 16
GA Hall 15 · NM Santa Fe 15 · MS Lee 15 · MS Rankin 14 · MS Lafayette 13 · MS Harrison 12
OR Yamhill 12 · LA Bossier 12 · TN Sumner 9 · OR Benton 9 · NM Eddy 9 · MS Madison 9
GA Clarke 9 · GA Cherokee 9 · MS Jackson 9 · TN Maury 8 · NM Valencia 8 · LA Ascension 7
MS Forrest 5 · MS Lamar 5 · OR Hood River 3 · NM Los Alamos 2 · CO La Plata 1 · GA Walker 1
```

**Standing answer: "dark" alone is not a work queue.** A dark page is only actionable when no
source covers its county. Split the backlog on coverage BEFORE picking a state, or you will spend
the budget re-firing pages that are already telling the truth.

---

## CALIFORNIA WIRE PASS — `caltrans-sb1-projects` (2026-08-28)

**CA was the only large state with no statewide source** while 41 others had one, and it led the
dark backlog (344 dark pages, of which **199 sit in five 100%-dark counties with no coverage at
all** — Alameda 51, Contra Costa 43, Sonoma 40, Ventura 34, San Mateo 31). Registry checked FIRST
(the Bismarck lesson): CA carried five county-scoped city entries only — `marin-county-building-
permits`, `anaheim-land-use-cases`, `city-of-orange-active-planning-projects`, `san-diego-approved-
permits`, `slo-county-planning-permits`, `san-jose-permits` — and **`statewide.CA` was empty**.

**WIRED — `caltrans-sb1-projects`.** Caltrans SB1 / "Rebuilding California" project register on the
agency's OWN server, `caltrans-gis.dot.ca.gov` (folder `SB1`, service `BuildingCA_Projects`,
FeatureServer layer 0). 17,441 features, `esriGeometryMultipoint` — handled by the `featurePoint()`
multipoint branch added 2026-08-05 for `lake-county-il`, so no connector change was needed.

**Real named projects, not a type-only layer** (live sample, `outSR=4326`):
`FY 22/23 Bus Shelter Improvements` (Arcata, Humboldt) · `Construct median barrier.` (Merced) ·
`Marvin Braude Beach Trail Gap Closure (ATP Cycle 3A)`.

**Two complete vocabularies, each enumerated in BOTH `orderByFields` directions** (the Mesa/Gilbert
`$limit`-truncation defence) and each summing **EXACTLY** to the layer count 17,441:

| `ProjectStatus` | n | `Category` | n |
|---|---|---|---|
| Completed | 9,429 | Local Streets and Highways | 7,213 |
| In Progress | 5,290 | Maintaining Highways | 5,319 |
| Planned | 2,661 | Transit/Commuter Rail/Bike and Walking Paths | 2,481 |
| *(null)* | 61 | Federal IIJA | 2,312 |
| | | Goods Movement | 116 |

All five Categories are transportation infrastructure → every one maps to `Utility`, the
statewide-DOT fleet shape (udot / txdot / ndot-NE / nvdot / mt-mdt / sd-stip / ar-ardot / nddot).

- **`type_map`, NOT `use_type_const`, on purpose.** `use_type_const` is documented for a
  type column that is FREE TEXT and therefore cannot be enumerated. `Category` enumerates
  exactly, so a value Caltrans adds later must surface as `unclassified` rather than be silently
  swallowed into `Utility` by a constant.
- **`extra_where` keeps the forward pipeline only** — `ProjectStatus IN ('In Progress','Planned')`
  = **7,951 of 17,441** (live `returnCountOnly`), dropping the 9,429 Completed and the 61 nulls.
  The `udot-active-projects` precedent.
- **No `file_date`, DELIBERATELY** (the `sd-stip`/`mt-mdt` rider). `DateUpdated` is a 10-char
  STRING carrying at least **five mutually inconsistent formats in one column** — `2025-05-05`,
  `9/20/2024`, `11/02/2023`, `02-21-2025`, and the ambiguous 2-digit `02-21-25`. Parsing it is
  guessing, so the field is absent rather than wrong.
- `out_fields` projects only the mapped columns — `outFields=*` would carry `ProjectDescription`
  (declared length 4000) on every row (the Florida/Ohio dense-metro CPU-hazard precedent).
- No ZIP attribute anywhere → `spatial_zip_radius_mi: 3`. No per-record URL column → precision
  `dataset`, pointing at Caltrans' own public SB1 site `rebuildingca.ca.gov` (HTTP 200, same round).

### ⚠️ NEW STANDING ANSWER — for a PROGRAM REGISTER the freshness instrument is `FiscalYear`, not the edit date

**Reading only the edit date would have produced a WRONG REJECTION here.** `max(last_edited_date)`
is **2025-05-23** and `max(DateUpdated)` is **2025-05-05** — roughly 15 months old, and *staler than
all three sources this project has rejected on freshness*: St. Paul (2025-06-30), Syracuse
(2025-08-16), Worcester (2025-09-09).

But those three are **permit ledgers**, where staleness means records are **MISSING** because the
publisher stopped emitting them. This is a multi-year **program register**, and its own forward
horizon proves nothing is missing — the 24 `FiscalYear` values sum exactly to 17,441 and run
**forward to 37/38**:

```
26/27:329  27/28:178  28/29:111  29/30:27  30/31:11  31/32:10  32/33:3  33/34:1  34/35:1  35/36:2  36/37:5  37/38:1
25/26:644  24/25:1254  23/24:1766  22/23:2023  21/22:4399  20/21:2233  19/20:1738  18/19:1434
17/18:561  16/17:233  15/16:209  14/15:268
```

The statuses are **as-of publication**, not a truncated feed. This is the same shape the SD/MT/NE
STIP entries were accepted under ("layer IS the category… forecast dates rejected, `file_date`
DELIBERATELY ABSENT"). **Apply the ledger freshness bar to ledgers and the horizon test to program
registers; using one instrument on the other class rejects good sources and accepts dead ones.**

### Rejected with receipts, same probe round

- **Folder `CHhighway`** — 24 services, all **asset inventory**: `State_Highway_Bridges`,
  `SHN_Postmiles`, `SHN_Postmiles_Tenth`, `Traffic_AADT`, `Truck_Volumes_AADT`, `Rest_Areas`,
  `CCTV`, `Park_and_Ride`, `Vistas`, `Agricultural_Inspection_Stations`… The NDDOT
  bridge-inventory class — an asset register is not a project.
- **`CHhighway/Regional_Transportation_Grants`** — genuinely **FRESH** (portal item modified
  **2026-08-27**, point geometry) and still rejected: its entire schema is `OBJECTID, Location,
  Applicant, District, County, Grant_Award, Grant_Program, Project_Title` — **no date column and
  no status column** (the North Richland Hills terminal) — and the publisher's own description says
  the points represent "the applicants who received funding", i.e. the **agency office, not a
  project site**. Freshness never rescues a schema that cannot date or place the work.
- **Folder `HQstatewide`** — climate-adaptation and sea-level-rise layers only
  (`DEA_CoSMoS_SLR`, `Groundwater_SLR`, `DEA_Vulnerability_Assessments`).
- **`gis.data.ca.gov`** — no fresher Caltrans project dataset. A `SHOPP OR STIP` search returns
  **zero features**; a `Caltrans projects` search returns only road-network, airport,
  hydrogen-fueling and habitat-connectivity layers.

### Go-live smoke — 10 of 10 previously-dark pages lit (2026-08-28)

Deployed on merge commit `4b2583f` (`deploy-edge-functions` run 33205490125, all steps green),
then ten previously-dark CA ZIPs re-fired through the LIVE engine at the measured-safe batch size
of 8 (the 2026-08-27 FRS concurrency measurement: 32-at-once 50.0% correct · 16 87.5% · 8 100%).

All ten returned HTTP 200 and **all ten lit** — two per uncovered county:

| ZIP | county | Caltrans records | ZIP | county | Caltrans records |
|---|---|---|---|---|---|
| 94501 | Alameda | 143 | 94002 | San Mateo | 81 |
| 94502 | Alameda | 16 | 94005 | San Mateo | 17 |
| 94505 | Contra Costa | 1 | 94515 | Sonoma | 7 |
| 94506 | Contra Costa | 1 | 94574 | Sonoma | 2 |
| 90265 | Ventura | 6 | 91304 | Ventura | 5 |

**Every record from the eight-ZIP batch passes every invariant — 268 records, 0 missing
`record_url`, 0 missing coordinates, 0 `unclassified`, 0 non-`point` scope.** One `use_type`
(`Utility`) and only the `approved`/`proposed` buckets, i.e. `extra_where` is doing its job and no
Completed row reached a page. Coordinates span lat 37.489–38.621 / lng −122.598…−121.569 —
Bay Area to Napa, geographically correct. Because these five counties had **zero** prior coverage,
`sourced == caltrans` exactly on every page, which is its own control.

Persistence confirmed after `dev_refresh_collect()`: all ten rows carry the same counts they
returned live.

**Bidirectional coverage-gate proof, cache-wide:** 10 pages carry `caltrans-sb1-projects`,
**279 records, states = `CA` only, `caltrans_on_NON_CA_pages` = 0**, across exactly Alameda,
Contra Costa, San Mateo, Sonoma and Ventura.

⛔ **The remaining CA dark pages are deliberately left to the existing rotation, NOT accelerated.**
`cron.job` 14 runs `dev_refresh_tick(8, 20)` every 2 minutes — 240 pages/hour, so the full 12,722
cycle completes in ~2.2 days and reaches every CA page with no new machinery. Adding a second
firing path would double concurrent FRS load, which is precisely the condition the batch-size
measurement showed degrades correctness from 100% at 8 to 50% at 32. **A faster rollout that
undercounts EPA facilities is worse than a slower one that does not.**

---

## OREGON DOT WIRE PASS — the ODOT STIP pair (2026-08-28)

Follow-up to the Oregon pass above, which left Lane (37 dark) as the state's biggest prize with
LCOG "unexhausted". The answer turned out not to be LCOG at all.

**WIRED — `oregon-dot-stip-projects` + `oregon-dot-stip-projects-lines`.** ODOT's Statewide
Transportation Improvement Program on the agency's OWN server, `gis.odot.state.or.us`, folder
`facs_stip`, service `data_catalog`: layer **361** `STIP 2024-2027 Points - Current` (595 rows,
point) and layer **362** `STIP 2024-2027 Lines - Current` (684 rows, polyline). **Oregon's first
statewide source** — `statewide.OR` was empty and the state's five entries were all city-scoped
(Portland, Salem, Bend).

Real named projects with full descriptions: `OR42: US101 to Cedar Point Rd` (Coos — "Repair or
replace culverts… address federal fish passage requirements") · `I-5: Monument Dr - N. Grants
Pass` · `Cornelius Pass Hwy & US30 ITS improvements`.

**Every vocabulary sums EXACTLY to its layer count, 0 nulls:** `COUNTYNAME` 32 values → 595 ·
`PROJ_PHASE_CURRENT_STIP_YR_NO` 14 → 595 and 12 → 684 · `MNTR_CD` 2 → 595 and 684.

**Freshness:** `GIS_PRC_DT` ("GIS Process Date") is `08/28/2026` on **all 595** point rows — the
layer was regenerated the day it was probed. `BID_LET_DT` runs 2024-01-05 → 2027-10-21, 0 nulls.

### ⚠️ THREE TRAPS, each pinned by `test/oregon-dot-stip-pair.test.mjs`

1. **THE REST ROOT IS VERSIONED.** `gis.odot.state.or.us/arcgis` returns **HTTP 500 "Runtime
   Error"**; the live root is **`/arcgis1006`**. **Standing answer: a bare-path 500 is not
   evidence an agency has no GIS — it is evidence you guessed the instance path.** Had the probe
   stopped at the 500, Oregon would have been recorded as a DOT-less state.
2. **`LAT` and `LONGTD` ARE DECLARED AND NULL.** Both layers carry them with the aliases
   "Beginning Latitude"/"Beginning Longitude", and both are **null on live rows**, while `SHAPE`
   is populated and correct (`PROJ_KEY_NO` 21719 → x −124.2262, y 43.288…, wkid 4326). Mapping
   `lat`/`lng` to those columns would have emitted **every record with no coordinates** — listed,
   never pinned, and dropped by the point-scope-only materializer. The entries read `__lat`/`__lng`
   and do not even fetch the null columns.
3. **`odot-*` IN THIS REGISTRY IS OHIO** (`odot-current-projects`). Oregon is `oregon-dot-*` on
   purpose — the NDOT-Nebraska / NVDOT-Nevada / NDDOT-North-Dakota class.

### The forward window, and the duplicate guard

`PROJ_PHASE_CURRENT_STIP_YR_NO` carries **2013–2027**: 285 of 595 point rows and 435 of 684 line
rows sit at or before 2025. A 2013 phase-year project may already be built and the service carries
no evidence either way, so `extra_where: PROJ_PHASE_CURRENT_STIP_YR_NO >= 2026` **excludes rather
than guesses** — proposed asserts not-yet-built, operating fabricates completion. The WYDOT
`drft_year >= 2026` call, byte-identical in shape. The window keeps **310 point + 249 line** rows.

Overlap is **measured, not assumed**: on the wired subset the points carry **137** distinct
`PROJ_KEY_NO`, the lines **60**, sharing **22** — union **175**. Points `yields_to` lines, so those
22 cannot double-emit across two `source_registry_id`s (the Houston-plats class, which
exact-identity dedup cannot catch).

### `MNTR_CD` is NOT bucketed — logged, not guessed

It reads as a phase pair (`PSEDOC` 384/363, `CONST` 211/321) and bucketing `CONST` to `approved`
is tempting. The ARDOT discipline requires a **decode receipt from the agency's own material**, and
there is none: the layer `description` and `copyrightText` are both empty, the field alias says
only "Monitor Code", and the MapServer `legend` carries no labels for 361/362. **Decoding it would
correctly move 211 point + 321 line rows to `approved` — a founder-visible improvement, deliberately
not taken on a plausible reading.**

### Go-live smoke — 4 pages lit, and the two refusals are the FRS fix working

Deployed on merge commit `d8e4124` (`deploy-edge-functions` run 33209437499, success), then 8 dark
Lane ZIPs re-fired at the measured-safe batch size. All 8 returned HTTP 200.

| ZIP | STIP pts | lines | outcome |
|---|--:|--:|---|
| 97401 Eugene | 16 | 3 | **lit, 19 records** |
| 97477 Springfield | 15 | 0 | **lit, 15** |
| 97405 Eugene S | 9 | 0 | **lit, 9** |
| 97478 Springfield E | 3 | 0 | **lit, 3** |
| 97408 Eugene N | 0 | 0 | honest empty — no STIP project within 3 mi |
| 97448 Junction City | 0 | 0 | honest empty |
| 97402 Eugene W | 7 | 3 | **refused — EPA `ok:false`** |
| 97439 Florence | 0 | 2 | **refused — EPA `ok:false`** |

**46 records cached across 4 pages: 0 missing `record_url`, 0 missing coordinates, 0
`unclassified`, 0 non-`point` scope**, one `use_type` (`Utility`), one bucket (`proposed`).
Coordinates span lat 44.035–44.099 / lng −123.129…−122.929 — Eugene–Springfield, correct.
Per-source run reports: `emitted 10 / fetched 10` and `emitted 3 / fetched 3`, with
`quarantined []`, `no_record_url 0`, `geocode_failures 0`, `unmapped_statuses []`.
Gate proof cache-wide: 4 pages, states = `OR` only, **0 records on any non-OR page**.

⚠️ **The two refusals are the system behaving correctly and must not be forced.** Both returned
`"epa": {"ok": false, "reason": "transient", "attempts": 4, "radius_used": null}` — the honest
outcome from the 2026-08-27 FRS fix, which stops at the requested radius instead of walking down
to 0.25 mi and returning a smaller truth. `dev_refresh_collect` reads that per-response flag (not
just the global probe, which was HEALTHY at the time — both `epa_frs_probes` targets `ok`, 5
minutes old) and its transient-safe clause blocked the whole row, so 97402 kept its cached 12
facilities and 97439 its 6 rather than being overwritten with a false zero. Re-firing them ALONE
returned `ok:false` again, so this is not concurrency. **The cost is that their STIP records wait
too — the row is refused as a unit — and the right response is to let the 2-minute rotation retry
them, never to collect a zero over real facility counts.**

---

## NEW MEXICO PASS (2026-08-29) — a source desert, and four traps worth more than the state

Coverage checked FIRST (the ND lesson): NM had **`statewide.NM` empty** and exactly one entry,
`albuquerque-building-permits`, county-scoped to Bernalillo + Sandoval. **115 dark pages sit in 8
counties with no covering source**: Doña Ana 23 · Taos 21 · San Juan 20 · Otero 17 · Santa Fe 15 ·
Eddy 9 · Valencia 8 · Los Alamos 2.

**NO SOURCE WIRED.** Every candidate failed on evidence, and the failures are more useful than the
state is.

### NMDOT — the STALLED stamp HOLDS, now with a much stronger receipt

QUEUE.md stamped NMDOT rejected on 2026-08-17 (ESTIP Project Locations, `dataLastEditDate`
2023-08-24). Re-probed here because it sits on the nightly reprobe list. It is still stalled, and
the re-probe found **two services the original miss had not seen** — both dead ends:

- `Roadway_Projects` (`services.arcgis.com/hOpd7wfnKm16p9D9/.../Roadway_Projects/FeatureServer`)
  — serviceDescription **"HSIP Roadway Projects"**, `hasStaticData: true`, single layer **4**.
- `Other_Projects` — snippet **"HSIP Funded Projects 2018-2023"**, tags `["HSIP"]`, owner
  `alma.pacheco_NMDOT`.

Both are the same closed **2018-2023 safety-funding retrospective**, not a forward program. Under
the forward-window discipline every row would be excluded, and calling them proposed would be
false. NMDOT's 40 newest items are traffic counts, AADT, HPMS, mileposts, revegetation zones and
PDFs — there is no forward project register anywhere in the org.

### ⚠️ FOUR STANDING ANSWERS — each of these nearly produced a wrong verdict here

1. **AN ITEM'S `modified` DATE IS NOT ITS DATA'S FRESHNESS. Read
   `editingInfo.dataLastEditDate` ON THE LAYER.** `Roadway Projects` reports item
   `modified = 2025-05-14`, which reads as reasonably current. Its layer 4 reports
   `dataLastEditDate = 2023-06-22` — **23 months older**. The item date moved because the *schema*
   was touched (`schemaLastEditDate` also 2025-05-14). Judging freshness from the item date would
   have overstated this source by nearly two years.
2. **A "NEWEST N ITEMS" LISTING IS A FRESHNESS VIEW, NOT A COMPLETENESS VIEW.** The first re-probe
   read NMDOT's 40 newest items, which reach back only to 2026-06-29 — so `Roadway_Projects`
   (2025-05-14) and `Other Projects` (2025-05-14) were **invisible to it**. A register updated
   before the cutoff is indistinguishable from one that does not exist. **Completeness needs a
   TERM search (`orgid:… AND (STIP OR project OR construction OR program)`), never a date sort.**
3. **A SERVICE TITLED "PERMITTING LAYERS" CAN CONTAIN ZERO PERMITS.** The City of Alamogordo's org
   is genuine (`tZhkGVr1gXGPSz0S`, "City of Alamogordo, New Mexico") and its
   `Opengov_Permitting_Layers` FeatureServer is fresh (2026-06-16) — and holds 16 layers that are
   **all basemap, asset or boundary**: Address Point, Police Station, Water Pressure Zones, Fire
   Stations, City Owned Buildings, Road, Zoning, Subdivisions, Park, Parcels, City Limits, Fire
   Inspection Zones, Commission Districts, Law Zones, Code Enforcement Districts, FEMA Floodplain.
   The title names the **consuming platform** (OpenGov), not the payload. Rule 1 exactly: the word
   appears, the thing does not.
4. **A PLAUSIBLE TITLE ON A PERSONAL ACCOUNT IS NOT A GOVERNMENT SOURCE.** An AGO search surfaced
   **"City Building Permits, New Mexico"** — owned by `cwesson_insights`, and an **Insights app**
   (`insights.arcgis.com/#/view/…`), not a queryable service. Same class as the Corvallis S.p.A.
   and World Vision traps: read the OWNER and the TYPE, not the title.

### The one live register, rejected on freshness

**City of Santa Fe `Developments_Public_view`** (org `p0Gk2nDbPs7KEqSZ`, name verified **"City of
Santa Fe"**) is a genuine residential development pipeline — layer 0 `Developments_Master`,
polygon, **80 records**, with `PjctStatus` (Project Status), `PermitID`, `NAME` (Project Name),
`TYPE` (Single or Multi-Family), `UNITS` and `AFFORDABLE` (affordable-unit count). The city's
"Residential Pipeline" web map reads off it.

**Rejected: `dataLastEditDate` = 2024-08-22, twelve months stale.** This is a **LEDGER**, not a
multi-year program register, so the Caltrans `FiscalYear`-horizon exemption does not apply — for a
ledger, staleness means records are MISSING. It is staler than all three sources this project has
rejected on freshness (St. Paul 2025-06-30, Syracuse 2025-08-16, Worcester 2025-09-09), so wiring
it would be an inconsistency, not a judgement call. → nightly reprobe list. The org's only other
Feature Service is a fire-weather layer.

### Other rejections, with receipts

- **`gis.dot.state.nm.us`** — DNS does not resolve (`Couldn't resolve host name`). Unlike Oregon,
  where a bare-path HTTP 500 hid a live `/arcgis1006` root, here the hostname itself is absent;
  NMDOT publishes through its AGO org.
- **Santa Fe County** (org `OrtlXpzQGtgBGqsz`, verified name) — community centers, well-meter
  readings, roads, ownership, WUI. Asset and cadastral only, no permit register.
- **San Juan County, New Mexico** (org `Iq7du96UAXAOM1at`, verified name) — parcels, road
  centerlines, recorded `Subdivisions`, electoral precincts and ~15 Survey123 forms. Its own
  server `webmaps.sjcounty.net` is live (13 folders) but its `opendata` folder lists **0 services**.
- **Doña Ana / Las Cruces** — real city accounts (`…@las_cruces.org_las_cruces`) publishing
  `Subdivisions and Condos`, `Lots and Tracts`, parcels and address points. Cadastral, not
  applications. `gis.las-cruces.org` does not resolve.
- **Taos** — `BuildingPermits2017` and `ManufacturedHomePermits` exist on `services5.arcgis.com/
  udGSUpHqkA8dJvR0`, but that org's `name` resolves **null** and the owner is a personal account
  (`Eric_M_`). Rejected on PROVENANCE, not on content: a layer that cannot be attributed to the
  jurisdiction must not be published as its record.
- Subdomain guesses that returned the **generic anonymous portal** (null name, null id), i.e. NOT
  orgs: `lascruces`, `cityoflascruces`, `donaanacounty`, `dacnm`, `taoscounty`, `oterocountynm`,
  `losalamosnm`, `losalamoscounty`, `cityofsantafe`, `mrcog`, `fmtn`, `nmdot`.

**Not exhausted, logged rather than claimed:** Doña Ana's own county GIS server (the biggest single
block at 23) was not located; Los Alamos County's own server was not probed; and the **NM Oil
Conservation Division** well-permit register (Eddy 9, Permian Basin) is a real per-record permit
source that this pass did not evaluate — whether an oil-and-gas drilling permit belongs in the
`development` bucket is a founder call, not a technical one.

---

## LOUISIANA PASS (2026-08-29) — no wire, and the prior stamp's REASON was wrong

Coverage checked FIRST: `statewide.LA` empty, three parishes covered (`east-baton-rouge-building-permits`,
`new-orleans-permits` → Orleans + Jefferson). **112 dark pages in 7 uncovered parishes**: Caddo 25 ·
Calcasieu 18 · St. Tammany 18 · Lafayette 16 · Livingston 16 · Bossier 12 · Ascension 7.

**NO SOURCE WIRED** — but the 2026-08-17 stamp is **superseded**, because its reason does not hold.

### ⚠️ THE PRIOR STAMP WAS WRONG ON THE FACTS, RIGHT ON THE OUTCOME

QUEUE.md recorded: *"LA — STAMPED REJECTION: register is a Power BI embed. dotd.la.gov/projects/
embeds app.powerbi.com … **no queryable per-record API** … AGO name-search: no register."*

Both halves are false:

- **DOTD runs a live public ArcGIS REST endpoint** — `https://gis.dotd.la.gov/road/rest/services`
  (HTTP 200, 12 folders), whose `Roads_and_Highways_OpenData/FeatureServer` carries **107 layers**.
  ⚠️ **The instance is `road`, NOT `arcgis`** — `gis.dotd.la.gov/arcgis/rest/services` and
  `maps.dotd.la.gov/arcgis/rest/services` both return an IIS **404**. **This is the second
  confirmation of the ODOT `/arcgis1006` standing answer in two days: a 404 or 500 on the guessed
  instance path is evidence about the GUESS, never about the agency.** The Power BI page is a
  presentation layer over data that is also served as REST.
- **An AGO term search finds a register the name search missed.** `orgid`-free term search on
  `(DOTD OR "Louisiana Department of Transportation") AND (project OR STIP OR construction)`
  returns **54 items** including `LA DOTD Roadway Projects`, `DOTD Highway Priority Program`,
  `ProjectLookUp`, and the official `LADOTDOpenData` hub. The earlier "name-search: no register"
  is the **same completeness failure recorded in the New Mexico pass** — a name or date sort
  answers a different question than a term search.

### Why it still does not wire

1. **`LA DOTD Roadway Projects` is an LRS EVENT LAYER, not a project register.** It is layer **127**
   of that 107-layer asset service, sitting between `126:Toll Booth` and `128:Exits`, among
   Signals, Soundwalls, Tunnel, Stop Signs, Mileposts and Intersection Points. Schema is pure
   Roads & Highways linear referencing — `EventID`, `RouteID`, `FromMeasure`, `ToMeasure`,
   `FromDate`, `ToDate`, `DataYear`, `DataSource`, `LocError`. **There is no status field and no
   phase field.**
   - 12,564 polylines. Project names are real and specific (`LA 14: 0.15 MI S LOGNION RD - LA 101`,
     `LA3246 @I-10 SIGNAL PERFORMANCE MEASURE`, `DIVERGING DIAMOND INTERCHANGE STAGE 0`) with DOTD
     H-numbers.
   - **`DataYear` is a SINGLE value** — 2025 on 11,865 rows, NULL on 699, summing exactly to
     12,564 — and `FromDate` is a uniform 2025-04-30 bulk-load stamp with `ToDate` null. So the
     WYDOT-style forward window is **impossible to express**: nothing in the layer separates a
     programmed project from one already built.
   - Every bucket choice — proposed, approved or operating — would therefore be a guess applied to
     12,564 real road segments. The publisher's own sibling hub page is titled **"Last
     Construction"**, which points at as-built provenance rather than a pipeline, but that is a
     hint and not a receipt either. **Not wired, because no honest bucket exists.**
2. **Louisiana's ACTUAL programmed list is access-gated.** `DOTD Highway Priority Program`
   (`services7.arcgis.com/HsavlueFx5YZacwn/…/DOTD_Highway_Priority_Program/FeatureServer/0`)
   returns **`{"error":{"code":499,"message":"Token Required"}}`**, as do the `road` instance's
   **`Grants`** and **`Applications`** folders. A token-gated service is not a public record.
   (The AGO item is also stale — modified 2022-01-06.)
3. **`ProjectLookUp`** (`services.arcgis.com/PLiuXYMBpMK5h36e`) — modified 2023-02-09, stale.

### Parish tier — nothing found

- **Caddo / Shreveport** and **Calcasieu / Lake Charles**: a 38-hit search returns city limits,
  small-cell towers, an econ-dev mall polygon, a bond-proposal map, named drainage laterals and
  watershed studies — plus a high-school class project on voting precincts. No permit register.
- **Lafayette** — `data.lafayettela.gov` does not resolve (DNS).
- **St. Tammany** — `stpgov.maps.arcgis.com` returns the generic anonymous portal (null name,
  null id), not an org.
- The `LADOTDOpenData` hub is very active (items dated 2026-08-26) but publishes districts,
  parishes, municipalities, urban areas, signs, signals, stop signs, tunnels, AADT and roadways —
  the inventory class throughout.

**Not exhausted, logged rather than claimed:** St. Tammany's real org under a different subdomain,
Lafayette Consolidated Government's actual portal, and the own-GIS-server tier for Livingston,
Bossier, Ascension, Caddo and Calcasieu were not located. Louisiana's remaining route is the
parish tier, not the state.

---

## CALIFORNIA BAY AREA PASS (2026-08-30) — one wire, and two instrument faults worth more

Target: the **199 dark pages in the five CA counties with no covering source** — Alameda 51,
Contra Costa 43, Sonoma 40, Ventura 34, San Mateo 31. `caltrans-sb1-projects` reaches all of them
statewide but only where a STIP project falls inside the 3-mile envelope, which is not most
residential ZIPs. These needed CITY/COUNTY permit portals, not a DOT.

**WIRED: `sonoma-county-fire-rebuild-permits`** — see its own section below.

### ⚠️ INSTRUMENT FAULT 1 — a Socrata catalog probe was answering for the WHOLE FEDERATION

`https://<domain>/api/catalog/v1?q=permit` was fired at `data.oaklandca.gov`,
`data.cityofberkeley.info` and `data.smcgov.org`, with `data.cityofchicago.org` as a positive
control. **All four returned the IDENTICAL 4,419 hits**, led by the same dataset ids —
`ydr8-5enu` (Chicago building permits) and `ipu4-2q9a` (NYC DOB). That endpoint federates: it
answers for every Socrata domain, not the host it is addressed to.

**The control is what caught it, and not in the way controls usually work.** A positive control
normally proves an instrument CAN return non-zero. Here it returned *the same thing as every test*,
which is the tell: **a uniform result across independent hosts is an instrument fault, never a
finding** (the CivicPlus custom-User-Agent precedent, second occurrence).

**The fix is to SCOPE the query**: `https://api.us.socrata.com/api/catalog/v1?domains=<domain>&q=…`.
Re-run scoped, the same four probes discriminate properly — Chicago 66, Oakland **14**, Berkeley
**0**, San Mateo **0** — and every Oakland hit carries `metadata.domain = data.oaklandca.gov`.
Had the unscoped form been trusted, Berkeley and San Mateo would have been recorded as rich permit
publishers when they publish nothing.

### ⚠️ INSTRUMENT FAULT 2 — "Santa Rosa" matched the WRONG STATE

An AGO search for Sonoma/Santa Rosa permits returned **`District 1`–`District 5 Building
Permits_WFL1`**, owner `DylanA.src`, alongside `Santa Rosa County Commercial Developments 2022`
and a `santarosagis.maps.arcgis.com` viewer. `SRC` is **Santa Rosa County, FLORIDA** — a
five-district Panhandle county, not Santa Rosa, California in Sonoma County. Wiring it would have
published Florida building permits on California ZIP pages. Same class as the Kent DE/RI trap and
Corvallis S.p.A.: **a place name is not a place — confirm the state before the schema.**

### Rejections with receipts

- **Oakland** (Alameda, 51 dark) — scoped catalog returns 14 permit-matching datasets and **not
  one is a building-permit ledger**: residential parking permit zones (×3), mobile food vending
  (×4), downtown parking, census tracts, and an `Affordable Housing Production Pipeline`. A
  `q=building` re-query returns footprints, soft-story, zoning and habitability complaints.
- **Berkeley** (`data.cityofberkeley.info`) and **San Mateo County** (`data.smcgov.org`) — **0
  hits each** on the scoped catalog. These zeroes are trustworthy *because* the same query shape
  returned 66 for Chicago in the same round.
- **Fremont** (Alameda) — `Major_Residential_Projects_with_Building_Permits` exists on the City of
  Fremont GIS account (`EChew_cofgis`) but was last modified **2021-10-26**, nearly five years
  stale. Its live sibling services are broadband, public WiFi, transit and a traffic StoryMap.
- **Ventura County** (34 dark) — `County_of_Ventura_Planning_Sites` is a real 133-record register
  with `PERMIT`, `PERMITSTAT`, `APPLICANT`, `ZONING` — but `dataLastEditDate` is **2023-08-17**,
  24 months, worse than the Santa Fe register already rejected on that bar in the New Mexico pass;
  its `COLLOCATIO` column marks it as telecom-collocation permits rather than general development;
  and its org id `umIjvohPcWJU5ij6` resolves to a **null name**, so it fails the Taos provenance
  test too. `Active_CUPs` is 2021-10-22.
- **Sonoma County PRMD's other registers** — genuinely live (2026-08-21) but narrow and not
  development: cannabis permits, transient vacation-rental permits and licences, plus zoning and
  hazard overlays (floodway, farmlands, urban growth boundary, air/water quality board).
- **Contra Costa (43 dark) was not reached at all** — no probe was run against its cities
  (Concord, Richmond, Antioch, Walnut Creek). Logged as unexhausted, not as an absence.

### WIRED — `sonoma-county-fire-rebuild-permits`

Permit Sonoma's rebuild register for the 2017 Sonoma Complex, Kincade, Glass and Lightning fires.
Org NAME receipt: `arcgis.com/sharing/rest/portals/P5Mv5GY5S66M8Z1Q` → **"The County of Sonoma"**.
**2,094 records.** **Scope is narrow and deliberate: these are homes being rebuilt after they
burned — NOT a general Sonoma permit ledger — so it lights the fire-affected ZIPs only.**

Both vocabularies enumerated in BOTH `orderByFields` directions, each summing **EXACTLY** to 2,094
with 0 nulls: `Permit_Status` = Finaled 1611 · Issued 237 · Expired 164 · Plan Check Expired 45 ·
Resubmittal Requested 13 · Plan Check Comments Sent 7 · Pre-Issue/Payment Due 6 · Payment Due 3 ·
Plan Check Approved 3 · Ready for Plan Check 2 · Application Accepted/In Review 1 · Awaiting
Applicant Response 1 · Waiting for Other Approvals 1. `Category` = Single Family Home 1778 ·
Accessory Dwelling Unit 246 · Bridge 40 · Multi-Family Home 30.

#### ⚠️ THE ITEM DATE UNDERSTATED THIS SOURCE BY TEN MONTHS — the NMDOT trap in reverse

The AGO item reports `modified 2025-10-31`. The **layer** reports
`editingInfo.dataLastEditDate = 2026-08-30` — the day it was probed. `Date_Opened` spans
2017-08-14 → 2026-07-24.

**Standing answer, now proven in both directions: read `dataLastEditDate` ON THE LAYER.** The item
date can **overstate** freshness (NMDOT `Roadway Projects`: item 2025-05-14, data 2023-06-22 — 23
months too generous) or **understate** it (here, by 10 months). Judging either source by its item
date produces the wrong verdict; they just fail opposite ways.

#### ⚠️ GEOMETRY-LESS TABLE WITH **STRING** LAT/LNG — the hazard cleared before wiring

`type=Table`, no `geometryType`, so it rides `spatial_latlng_cols` (the Scottsdale attribute-bbox
path), which ANDs `Latitude >= ymin AND … AND Longitude <= xmax` into WHERE. `Latitude` and
`Longitude` are `esriFieldTypeString`, and a **LEXICOGRAPHIC** comparison would scope **negative
longitudes backwards** — `'-122…'` sorts below `'-123…'` as text. That is silently wrong and never
raises an error.

**Proven numeric on the live server BEFORE wiring**: the exact clause the connector emits for a
3-mile envelope around Santa Rosa 95404 returned **72 rows, and all 72 fall inside it** — lat
38.459913–38.492265 within [38.4053, 38.4923]; lng −122.737044 to −122.631023 within [−122.7390,
−122.6282]; **0 outside**. Control: **0 of the 2,094 rows** carry a null or empty coordinate, so
the clause drops nothing silently. Pinned offline by `test/sonoma-fire-rebuild-permits.test.mjs`.

Other calls: `file_date` is `Date_Opened` (`filed`); `Approval_Date`/`Issue_Date`/
`First_Inspection_Date` are real milestones but are not the filing. `"Plan Check Approved"` buckets
to `approved` on the **publisher's own word** (the Anaheim `Approved` precedent), not on an
inference about whether the permit issued. `"Finaled"` is a **completed rebuild** → `operating`,
never excluded. Both Expired states excluded. `Bridge` → Utility. No `recency_days` — a window
would delete 1,611 real completed rebuilds, and per-ZIP subsets run ~72 rows, far from any
row-size ceiling. `dataset` precision on `permitsonoma.org` (HTTP 200 same round).

#### Go-live smoke — 4 pages lit, 227 records, and an FRS outage mid-run

Deployed on merge commit `a1b696b` (`deploy-edge-functions` run 33323062703, success). Eight
fire-affected dark Sonoma ZIPs re-fired at the measured-safe batch size; **all 8 returned HTTP 200
and 7 of 8 carried Sonoma records** — 95442 Glen Ellen **176**, 95405 Santa Rosa 37, 95492 Windsor
25, 95404 18, 95401 13, 95441 13, 95446 1, and 95407 an honest 0 (no rebuild permit within 3 mi).

**A live FRS outage hit mid-run**: 6 of the 8 returned `epa.ok:false`, so `dev_refresh_collect`
refused those whole rows rather than write a false facilities zero. A second pass two minutes
later found FRS partially recovered and landed two more. **4 pages persisted: 95401, 95441, 95442,
95492 — 227 records.**

Across all 227 cached records: **0 missing `record_url`, 0 missing coordinates, 0 `unclassified`,
0 non-`point` scope**; use types `Residential` + `Utility`; all three live buckets present
(`proposed`, `approved`, `operating`); coordinates span lat 38.346–38.743 / lng −122.880…−122.464
— Sonoma County, correct. **Gate proof cache-wide: 4 pages, `CA` only, county `Sonoma` only.**
The remaining ZIPs wait on FRS and are retried by the 2-minute rotation — never forced, because
forcing means overwriting real facility counts with a false zero.

---

## CONTRA COSTA PASS (2026-08-30) — no wire; a real ledger that stopped publishing in 2023

Contra Costa was the one Bay Area county the previous pass never reached — **43 dark pages, no
covering source**, logged then as unexhausted rather than absent. Probed here in full.

**NO SOURCE WIRED.**

### The county's own server is live and has no permits

`https://gis.cccounty.us/arcgis/rest/services` — HTTP 200, ArcGIS 11.5, **23 folders**
(`_Authoritative, Address_Locators, AddressPoints, AES, AIRPORTS, AnimalServices, Assessor,
AUTHORATIVE, CCMAP, ConFire, EHSD, Elections, EMPLOYEEGIS, Hosted, HSD, INTERNET, INTRANET, OTHER,
PublicWorks, RASTER, SHERIFF, SOFiscal, Utilities`). `ccmap.cccounty.us` is the same server.
Contents are boundaries and reference data throughout: `_Authoritative` holds Board of Supervisor
Districts, City Limits, County Boundary, Fire Stations, **General Plan**, Maintained Roads, Urban
Limit Line and **Zoning**; `CCMAP` holds `Assessment_Parcels`; `INTERNET` holds `BASE_DATA`;
`Hosted` holds ConFire, dental/food resource providers and GIS request forms. `PublicWorks` and
`OTHER` list **zero services**. There is no permit or planning-application layer on the county
server, and the county's AGO account (`CCCGISADMIN`) publishes only City Limits, Urban Limit Line
and Supervisor Districts.

### The real find, rejected on freshness — Richmond's PermitTRAK ledger

`www.transparentrichmond.org` (Socrata) carries **40 permit-matching datasets**. Most are
performance-portal derivatives — `type=measure` (Industrial/Commercial/Residential Building
Permits, permit revenues) and `type=chart` (Applications Year to Date, Median Processing Time) —
the New Jersey DCA aggregate-by-design class.

⚠️ **But `Building Permits [cam8-vanq]` is NOT one of them, and dismissing it on `type=filter`
would have been wrong.** Its view metadata reports `viewType=tabular`, attribution **`PermitTRAK`**,
and a full per-record schema: `permit_no, description, site_address, site_city, site_zip, site_apn,
type, subtype, status, jobvalue, bldg_sf, no_units, applied, approved, issued, finaled, expired,
geocoded_column`. **Standing answer: a Socrata `type=filter` is a VIEW, not a verdict — resolve it
to its base and read the columns before rejecting.**

Jurisdiction confirmed as Richmond **California** (not Richmond VA — the lookalike this county is
full of): `site_city` = RICHMOND 32,882 · EL SOBRANTE 258 · SAN PABLO 51 · EL CERRITO 38, all
Contra Costa cities, and `site_zip` = 94801 8,090 · 94804 8,088 · 94803 2,778 · 94806 2,687 ·
94805 2,441 — Richmond CA's own ZIPs. 33,346 records in the view, **161,250 in the base dataset
`Permit TRAK [tkbh-qmdj]`**. Native ZIP column, so it would have needed no spatial radius.

**REJECTED: the ledger stopped publishing.** `max(applied)` is **2023-05-17** on BOTH the view and
the base, and the base's `rowsUpdatedAt` is **2023-05-18** — 27 months. This is a permit ledger, so
the Caltrans program-horizon exemption does not apply and staleness means records are MISSING. It
is staler than every source this project has rejected on that bar: Ventura 2023-08-17, Santa Fe
2024-08-22, St. Paul 2025-06-30, Syracuse 2025-08-16, Worcester 2025-09-09. → nightly reprobe list.

⚠️ Also carries an **absurd future date**: `max(issued)` = **2108-06-18**, a data-entry sentinel of
the Contra Costa Legistar `2099-09-09` class. Had this been wired, that row would have pinned a
perpetual top "upcoming" item on a resident's page. **Check the DATE EXTREMES, not just the
freshest value** — the same query that proves staleness at one end exposes fiction at the other.

### Other rejections, with receipts

- **Concord, Antioch, Walnut Creek, San Ramon, Brentwood** — an AGO search across all five returns
  Walnut Creek **alcohol** permits, Concord zoning and "Vacation House Checks", a Berkeley pipeline
  layer, and CalFire hazard zones. No development register. A scoped Socrata query across the same
  five returns **1** hit, a Bay Area Metro population dataset.
- ⚠️ **Another cross-border lookalike, third this session:** `Policial San Ramón 2026_form`
  matched the "San Ramon" search — that is San Ramón, **COSTA RICA**, not San Ramon, California.
  After Santa Rosa County FL and Corvallis S.p.A., the pattern is settled: **on any city-name
  search, read the owner and confirm the country before the state.**

**Not exhausted, logged rather than claimed:** the individual cities' own permitting systems
(Accela / eTRAKiT / Tyler EnerGov behind `.gov` portals rather than AGO or Socrata) were not
probed for Concord, Antioch, Walnut Creek, Pittsburg, Brentwood or Martinez. That is the Frisco and
Ann Arbor pattern and remains Contra Costa's most plausible route.

---

## VENDOR PERMIT-PORTAL TIER (2026-08-30) — the verdict, and a FOUNDER DECISION

After Contra Costa, the remaining route for the large dark CA blocks (Alameda 51, Contra Costa 43,
San Mateo 31) is the cities' own vendor permitting portals rather than ArcGIS Online or Socrata,
which are exhausted there. This pass answers one question: **is that tier queryable at all?**

**No source wired. The answer splits by vendor, and both branches are GATED — one on a credential,
one on a code change.**

### First, the pattern in everything already wired from these vendors

`tacoma-accela`, `ann-arbor-energov-permits`, `frisco-active-building-permits` and
`gilbert-energov-permits` are all named for a vendor portal, but **in every case the DATA came from
an ArcGIS or Socrata endpoint and the portal supplied only the per-record URL.** Confirmed here:
Ann Arbor's entry carries `column_map.record_url = "STREAMURL"`, and a live read of that column
returns `https://stream.a2gov.org/energov_prod/selfservice/#/permit/<guid>` — a link, alongside
data that comes from the city's own FeatureServer. **No wired source has ever read a vendor portal
as its data source.**

### Accela — BLOCKED ON A CREDENTIAL

Accela Citizen Access is the dominant platform in the target counties: **Oakland** (Alameda, 51
dark) at `aca-prod.accela.com/OAKLAND` and **Concord** (Contra Costa) at
`aca-prod.accela.com/CONCORD`.

- The ACA pages themselves are HTTP 200 but are an **AngularJS-wrapped ASP.NET WebForms UI**
  (`<html ng-app="appAca">`) — a search form, not data.
- Accela's real API answers, and states its own gate verbatim:
  `GET https://apis.accela.com/v4/records` → **HTTP 400**,
  `{"status":400,"code":"bad_request","message":"App ID or access token is required.","more":"Please set App ID to request HTTP header 'x-accela-appid' for anonymous access, or set access token to request HTTP header 'Authorization' for authenticated access."}`
- A guessed per-agency route (`aca-prod.accela.com/CONCORD/api/v4/records`) returns an ASP.NET
  **404 with no such controller** — there is no per-agency public API.

**So even Accela's "anonymous" access needs a registered App ID.** That is a credential: it must be
obtained, stored in the secret store, and — per Accela's model — enabled per agency. **Under this
repo's security rules a credential is a stop-and-ask, so Accela cannot be wired autonomously.**

### Tyler EnerGov CSS — a REAL unauthenticated API, but a NEW CONNECTOR

Probed against a known-good EnerGov host (Ann Arbor's `stream.a2gov.org`, taken from the live
`STREAMURL` above rather than guessed).

⚠️ **The first three probes 404'd on paths I had guessed (`/EnerGovProd/…`, capitalised). Those
404s were evidence about the GUESS, not the vendor** — the ODOT `/arcgis1006` and DOTD `/road`
lesson, third occurrence. The real base is lowercase `energov_prod/selfservice`.

Against the real base the responses discriminate:

| probe | result | what it proves |
|---|---|---|
| `GET …/selfservice/api/energov/search/searchtypes` | **404** with `{"Message":"No HTTP resource was found that matches the request URI …"}` | an **ASP.NET Web API router is live** at that base — this is a Web API 404, not an IIS one |
| `GET …/selfservice/api/energov/permit/permit-detail/<guid>` | plain **IIS 404** HTML | wrong prefix — a different failure shape from the above, which is how the two are distinguished |
| `POST …/selfservice/api/energov/search/search` | **HTTP 500** `{"Message":"An error has occurred."}` | **the route EXISTS and the controller RAN.** A missing route returns 404; a 500 is the handler failing on a malformed body |

**Tyler EnerGov CSS therefore exposes an unauthenticated search API**, and the failure was my
request payload, not authorisation. If that holds, ONE adapter would unlock every EnerGov city at
once — the same "vendor adapter, not per-jurisdiction portal" argument that `docs/state-notice-portals.md`
makes for civic agendas, applied to permits.

⛔ **DELIBERATELY NOT PURSUED FURTHER, for two reasons.** (1) A new platform connector is a **code
change**, outside the `jurisdiction-registry.json`-only autonomy grant — it is a founder decision,
not a config edit. (2) Reverse-engineering an undocumented payload by firing repeated guesses at a
live government server is both poor practice and avoidable load; the honest stopping point is
"route exists, unauthenticated, payload shape unknown".

### THE DECISION THIS PASS EXISTS TO SURFACE

The AGO/Socrata surface is picked over in the large CA blocks, and 43 of 50 states already carry a
statewide DOT. Reaching the remaining dark pages at scale needs ONE of:

1. **An Accela App ID** — a credential, per-agency enablement, unlocks Oakland + Concord and a
   large national footprint (Accela is the most common US permitting platform).
2. **A Tyler EnerGov CSS connector** — no credential, one adapter, unlocks every EnerGov city;
   needs the search payload contract established first, ideally from Tyler's own documentation
   rather than by probing.
3. **Neither** — accept that the remaining dark pages stay on the EPA facilities floor plus
   whatever a statewide DOT reaches, and stop spending recon effort on them.

**No further vendor-portal work should be done until one of these is chosen**, because every
additional city probed lands on the same two walls.

---

## ENERGOV CONNECTOR — AUTHORIZED, INVESTIGATED, AND **NOT BUILT** (2026-08-30)

The founder authorized building a Tyler EnerGov CSS connector on the strength of the previous
pass's finding that its search API is reachable unauthenticated. **Establishing the payload
contract from the client's own code — as that pass insisted — showed the connector should NOT be
built. The recommendation was wrong, and this section is the retraction with the evidence.**

### How the contract was obtained (not by guessing at the server)

The previous pass stopped at "route exists, payload unknown" and refused to reverse-engineer it by
firing guesses at a live government host. The correct source is the SPA's own bundle — a **public
static asset, fetched once**: `stream.a2gov.org/EnerGov_Prod/selfservice/app/energov` (1,199,183
bytes). Everything below is read from it.

⚠️ Note the casing: the SPA references **`/EnerGov_Prod/`** while the live `STREAMURL` values use
lowercase `energov_prod`. IIS is case-insensitive so both resolve — which is why the earlier
lowercase probes reached the API at all.

**The route was right all along.** The bundle builds relative routes like
`/energov/search/searchcontactcards` and `/energov/permits/subrecordapply/data/<id>` under the app
base, so the earlier `POST …/selfservice/api/energov/search/search` was correctly addressed and its
**HTTP 500 was purely the request body** — confirming the 500-vs-404 reasoning.

### THE DISQUALIFYING FINDING — the search API cannot scope to a place

The complete `PermitCriteria` field set, read verbatim from the bundle's own validation branch:

```
PermitNumber · PermitTypeId · ProjectName · Address · IssueDateFrom · IssueDateTo
ExpireDateFrom · ExpireDateTo · FinalDateFrom · FinalDateTo · SortBy · PageSize · PageNumber
```

`SearchModule` is an enum (`All=1, Permit=2, Plan=3, Inspection=4, CodeCase=5, Request=6,
Business=7, BusinessLicense=8, ProfessionalLicense=9, License=10, Project=11, OperationalPermit=12`)
and each module has its own parallel criteria object (`PlanCriteria`, `ProjectCriteria`, …).

**There is no ZIP, no bounding box, no coordinate filter — only a free-text `Address`.** Confirmed
by absence as well as presence: the strings `ZipCode` and `SearchMainAddress` appear **nowhere** in
the 1.2 MB bundle, while `IssueDateFrom` and `ApplyDateFrom` do. This is a **keyword search built
for a human typing a query**, not a bulk extract.

Three consequences, each sufficient on its own:

1. **No per-ZIP scoping is expressible.** The engine's entire model is a ZIP scope — a native ZIP
   column or a lat/lng envelope. Neither exists here.
2. **Results carry no coordinates**, so every record would need geocoding, at volume, through the
   `GEOCODE_FENCE_MI` fence — and a fence miss NULLs the coordinate, so a large fraction would
   list without pinning.
3. ⛔ **The only way to build a ZIP page would be to page a city's ENTIRE permit corpus on every
   refresh** — the rotation runs 8 pages every 2 minutes, continuously — against a server built for
   interactive human searches. **That is an imposition on municipal infrastructure this project
   should not ship**, independent of whether it would work.

### AND IT IS UNNECESSARY — the CSS map already points at the city's own ArcGIS service

The CSS map bundle (`selfservice/selfservice/map`, 49,247 bytes) loads the ArcGIS JS API but
contains **no `FeatureServer` or `MapServer` literal** — the service URL comes from per-tenant
settings at runtime. In other words the CSS map view renders **the jurisdiction's own ArcGIS
service**, which is exactly what the already-wired EnerGov cities read:
`ann-arbor-energov-permits` reads `utility.arcgis.com/usrsvcs/servers/<id>/…/PublicStaffPermits/
FeatureServer/0` and carries the CSS link only as `column_map.record_url = "STREAMURL"`;
`gilbert-energov-permits` is the same shape.

**So the data behind an EnerGov portal is already reachable with the EXISTING arcgis connector,
config-only.** A new connector would take a worse path to the same records.

### Standing answer

**For an EnerGov city, do not read the CSS API — find the ArcGIS service behind its CSS map and
wire that with the existing connector.** The portal supplies the per-record URL, never the data.
This is the same conclusion the vendor-tier pass reached from the outside (no wired source has ever
read a vendor portal as its data source); the bundle explains *why* it keeps coming out that way.

**Accela is unaffected** — it remains blocked on an App ID credential, which is a separate founder
decision.

---

## JACKSON COUNTY OREGON — go-live, and the COVERED-BUT-UNREACHED class opens (2026-08-31)

`jackson-county-or-building-permits` + `jackson-county-or-land-use-permits` (#974), deployed on
merge commit `ec69002a` (`deploy-edge-functions` run 33403888523, success).

**Why this wire matters more than 6 pages.** Oregon has been statewide-covered by the ODOT STIP
pair since 2026-08-28, and 96 Oregon pages were still dark — because a STIP reaches project
corridors, not neighbourhoods. The 2026-08-31 measurement put numbers on it: of **2,388** dark
pages nationally, **1,983 sit in counties a source already covers** and only **405** in counties
nothing covers. **The covered-but-unreached pages are the large majority of the work left, and
this is the first wire against them.**

### Go-live smoke — 6 of 8, 4,128 records, every invariant clean

Eight dark Jackson ZIPs re-fired at the measured-safe batch size; **all 8 returned HTTP 200 and
EPA was healthy on every one** (`epa.ok:true` throughout — no outage to work around this time).

| ZIP | building | land-use | sourced |
|---|--:|--:|--:|
| 97501 Medford | 1,065 | 439 | **1,505** |
| 97520 Ashland | 583 | 224 | 808 |
| 97525 Gold Hill | 538 | 202 | 742 |
| 97524 Eagle Point | 366 | 291 | 658 |
| 97530 Jacksonville | 179 | 114 | 293 |
| 97541 Phoenix **(OR)** | 79 | 48 | 128 |
| 97526 / 97527 Grants Pass | 0 | 0 | 0 — see below |

**Across all 4,128 cached records: 0 missing `record_url`, 0 missing coordinates, 0
`unclassified`, 0 non-`point` scope**, and **0 record_urls outside `aca-oregon.accela.com`**. Use
types `Residential` + `Commercial` + `Development`; buckets `approved` + `proposed` only, with
nothing claimed built. Coordinates span lat 42.138–42.730 — Jackson County, correct.
**Gate proof cache-wide: 6 pages, and 0 records on any page outside OR/Jackson.**

**Row size confirms the measured window was right:** the heaviest row is **247,771 bytes (242 KB)**
— against the Cleveland high-water mark of 5.98 MB. Had `recency_days` been omitted, Medford's
envelope would have carried **21,980** records instead of ~1,500.

Jackson dark **13 → 7**; national dark 2,388 → 2,381.

### ⚠️ FOUND EN ROUTE — THREE JOSEPHINE COUNTY ZIPs ARE PARENTED TO JACKSON

The two zeros are not a defect of this source, and the reason is worth recording so nobody
re-investigates it: **Grants Pass 97526 and 97527, and Wolf Creek 97497, are JOSEPHINE County
ZIPs filed under Jackson County in `public.communities`.** Verified: `communities` contains **no
Josephine County rows at all** — Jackson holds 18 `level=zip` pages including those three.

So Jackson County's permit layer legitimately holds nothing within 3 miles of those centroids.
The zeros are honest, and they are in fact *evidence the spatial scoping works*.

**These three pages can never be lit by a Jackson County source**, because they are not in Jackson
County. They need a Josephine County / City of Grants Pass source. ⛔ **Not fixed here on purpose:**
re-parenting a community changes what residents see and is outside the registry-only autonomy
grant. Flagged for a founder decision, not silently corrected.

### Standing answers reinforced

- **`recency_days` is measured against a real envelope, never guessed.** 21,980 all-time vs 1,194
  at 1095 days on the same Medford envelope is the whole argument.
- **The portal supplies the link, the GIS supplies the data** — every one of the 4,128 record URLs
  is an Accela ACA deep link served from a county ArcGIS layer. The vendor-tier conclusion,
  confirmed from the inside.

---

## OREGON COVERED-BUT-UNREACHED SWEEP (2026-08-31) — five counties, five rejections, one instructive near-miss

Follow-on to the Jackson County wire. Oregon's remaining dark pages sit under a statewide
source (the ODOT STIP pair) that **covers** them without **reaching** them — the
covered-but-unreached class. Target: **Lane 31 · Washington 15 · Clackamas 13 · Marion 9 ·
Yamhill 8 = 76 dark pages.** Result: **no wire. All five rejected, with receipts.**

### Three clean negatives

| County | What its org actually publishes | Verdict |
|---|---|---|
| **Lane** | university research projects, DEQ cleanup sites, forest-conversion layers | no permit source |
| **Washington** | Oregon Metro RLIS zoning + vacant-land layers | no permit source |
| **Clackamas** | `CCGISWebService`/`Aaron@CCGIS` — Zoning, Rural/Urban Land Use Zoning, PLSS, and an "Application Feedback Septic Permitting Explorer" | septic **soils suitability**, not permits |

Clackamas is the one worth naming: a layer whose title contains "Permitting" is not a permit
ledger. It maps soil suitability for septic systems. **Title-matching "permit" is a lead, never
a finding** — the same rule that caught the Champaign "Building_Permit_Data" 1-row subdivision
polygon and the Dakota assessor extract.

### MARION — the near-miss, and why a perfect schema still gets rejected

`https://gis.co.marion.or.us/arcgis/rest/services/Public/PublicWorksPermits/MapServer/0`

Everything the checklist asks for was **present and good**:

- **point geometry**, real coordinates (sampled lat 44.77–45.26 / lng −122.77 to −122.96 — correctly inside Marion County)
- **41,714 rows**; 3,572 in the last 1,095 days
- **fresh** — `max(OPENDATE)` = **2026-08-27**, four days before probe (min 1981-01-01, so a 45-year tail needing `recency_days`)
- **per-record `ACA_LINK`** — a real Accela Citizen Access deep link (`aca-oregon.accela.com/…agencyCode=MARION_CO`), i.e. **record** precision, not dataset
- filed date, decision date (`FINALEDDATE`), site address, taxlot

**It was still rejected, on CONTENT.** `TYPE` is not a development vocabulary — it is a
four-value **workflow class**, enumerated with `returnDistinctValues`:
`Tracking · Project · Inquiry · Revision`. There is no field anywhere in the layer saying what
is being built. `SPEC_TEXT` (aliased "Description") is empty or an internal code — sampled
values `""`, `"M5886567"`, `"SAL-JB2179924A-CO Revision"`.

The number that decided it:

```
TYPE='Project' AND OPENDATE >= date '2023-09-01'  →  count = 1
```

One row in three years, and it reads `"PGE SHORT SIDE SERVICE CONDUIT"` — **Withdrawn**. So the
~3,571 other recent rows are `Tracking`/`Inquiry`/`Revision`: county right-of-way and
utility-conduit workflow records. Every sampled `Inquiry` had an empty description and status
`Closed` — pre-application questions, not filings.

**Standing answer: schema quality and content quality are independent, and the checklist only
measures the first.** Geometry, freshness, a per-record URL and a clean status vocabulary can
all pass while the layer still has nothing a resident can read. A pin titled
`Tracking — M5886567` is worse than an honest empty page: it claims development activity and
communicates nothing. The test that catches this is **"read the actual titles a resident would
see"**, and it belongs after the schema checks, not instead of them.

Two lesser findings from the same probe, recorded so nobody re-derives them:

- **This server 400s on `groupByFieldsForStatistics`** — ArcGIS Server 10.91 MapServer returns
  HTTP **200** carrying `{"error":{"code":400,"message":"Unable to complete operation"}}` for
  every groupBy tried, in both sort directions. `returnDistinctValues=true` works fine and is
  the substitute. A 200-wrapped error is exactly the shape that reads as "no values found."
- `STATUS` carries **19 values including an empty string** (`App Submitted`, `In Review/Addl Info
  Needed`, `Permit Issued`, `Finaled`, `Void`, `Denied`, …). Had this been wired, the empty
  string would have had to fail closed rather than bucket.

Also on that server, not pursued: `Public/WildfirePermits` (burn permits, not development) and
`Public/LandUsePlanningZoning` (zoning polygons).

### YAMHILL — a real lead, deliberately not pursued

`Address_and_OpenGOV_Permit_Join` (`services.arcgis.com/LJLnwUl0uTPWJE9B`, owner
`mckeela_Newberg`) is a live AGO **view** joining Newberg's address points to OpenGov permit
records, `dataLastEditDate` 2026-06-09. It is an address registry first — the permit fields ride
along on a join — and it covers **one city** in an 8-dark-page county. Logged as an unexhausted
lead, not a rejection: if the OpenGov half proves to be a real per-record ledger it is wireable,
but it was not the best available use of the next probe.

### What this pass changes about the campaign

Oregon's 76 covered-but-unreached pages are **not** recoverable at the county level with
first-party GIS. The state is now fully explored: Jackson wired, the other five documented
negatives. The remaining Oregon dark pages stay on the EPA facilities floor, which is a correct
terminal state, not a gap.


---

## GEORGIA — GDOT's project inventory FOUND, and it was never probed before (2026-08-31)

**Georgia appears nowhere in this document prior to this section.** It was never reconned in
any earlier pass, and `jurisdiction-registry.json` carries **no statewide GA entry** — only four
county/city entries (`dekalb-county-building-permits` declaring DeKalb+Fulton+Gwinnett+Henry,
`forsyth-county-ga-building-permits`, `savannah-commercial-building-permits` on Chatham,
`johns-creek-building-permits` on Fulton+Gwinnett). That is why GA sits at **95 dark of 177
pages (46% lit)** with four counties **100% dark**: Cobb 22, Hall 15, Clarke 9, Cherokee 9,
plus partial Fulton 15/40, Gwinnett 14/21, Henry 8/10.

### The dead end first — GEOPI_APP is decommissioned, and the control proves it

Every AGO item pointing at GDOT's public project map resolves to `GEOPI_APP`, on two GDOT hosts.
Both are gone:

```
egis.dot.ga.gov/arcgis/rest/services/GEOPI_APP/MapServer   → 200 + {"error":{"code":500,
    "message":"Could not find a service with the name 'MapServer/GEOPI_APP' …"}}
rnhp.dot.ga.gov/hosting/rest/services/GEOPI_APP/MapServer  → 200 + {"error":{"code":500,
    "message":"Could not find service. …"}}
```

**This is a clean negative, not a guessed-path artifact** — the positive control is that
`egis.dot.ga.gov/arcgis/rest/services` itself answers `{"currentVersion":10.31,"folders":
["Utilities"],"services":[{"name":"CountyCentroid","type":"GPServer"}]}`. The host is up and
serving; the project service is retired. (The AGO-hosted copy `GDOT_Project_Locations` is
`499 Token Required`, and the other AGO copies are third-party re-hosts by a city GIS shop, an
Esri employee and a consultant — not first-party, so not wireable regardless.)

### The folder-permission trap, and the control that settles it

`rnhp.dot.ga.gov/hosting/rest/services` is **live** (10.61) and advertises folders including
`STIP`, `Planning`, `TPro` and `GDOT_Public_Outreach`. Listing them anonymously:

| folder | anonymous response | reading |
|---|---|---|
| `STIP` | `{"folders":[],"services":[]}` | permission-filtered |
| `GDOT_Public_Outreach` | `{"folders":[],"services":[]}` | permission-filtered |
| `Planning` | `{"error":{"code":499,"message":"Token Required"}}` | explicitly gated |
| **`Hosted`** | **7 FeatureServers listed** | **control — folders CAN list** |
| **`Utilities`** | **2 services listed (Geometry, PrintingTools)** | **control** |

**Standing answer: an empty `services:[]` from an ArcGIS Server folder is NOT evidence the
folder is empty — it is the shape permission-filtering takes.** The discriminator is a control
folder on the same server: `Hosted` and `Utilities` both return services, so `STIP`'s emptiness
is authorization, not absence. Without that control, "GDOT publishes no STIP" would have been
recorded as a fact and Georgia would have been stamped a source desert. A `499` (Planning) and
an empty list (STIP) are the same finding wearing two different faces.

### WHAT WAS FOUND — GPAS layer 13, public, first-party, statewide

`https://rnhp.dot.ga.gov/hosting/rest/services/GPAS/MapServer/13` — **"Projects for Utilities
Permit"**, `esriGeometryPolyline`, **26,544 rows**, `copyrightText: "GDOT"`.

⚠️ **The layer NAME describes its consumer, not its content.** It exists so a utility-permit
applicant can pick the GDOT project their work attaches to — but the rows are GDOT's own project
inventory: `PROJECT_ID`, `PROJECT_NAME`, `PROJECT_TYPE`, `PRIM_WORK_TYP`, `STATUS`,
`PROJECT_ACCOUNTING_NUMBER`, `PROJECT_DESCR` (1,000 chars), `FUNDING_TYP`, `FUNDING_SOURCE`,
`COUNTIES`, `CITIES`, `ROUTE_NUMS`, `GDOT_DISTRICTS`, `USER_DT`, `LOAD_DT`. Skipping it on the
name alone would have missed the state's only statewide source.

**Both vocabularies enumerated in both sort directions, each summing EXACTLY to 26,544:**

`STATUS` (9) — Construction Work Program 14,020 · Under Construction 8,139 · Legacy Projects
1,756 · Overhead Projects 1,497 · Long Range Program 1,098 · Temporarily Shored Bridges 23 ·
UNKNOWN 4 · Deferred 4 · Rejected 3. **Sum = 26,544 ✓** (DESC and ASC returned identical sets).

`PROJECT_TYPE` (13) — Maintenance 6,571 · Intermodal 4,731 · Other 3,320 · Capital 3,205 ·
Reconstruction/Rehabilitation 2,754 · Safety 1,291 · Operating 1,153 · New Construction 1,022 ·
Replacement 880 · Planning 717 · Enhancement 588 · `" "` (single space) 311 · UNKNOWN 1.
**Sum = 26,544 ✓**

**Freshness — read off the data, not the item.** The AGO items pointing here were last modified
2018–2021, which would have read as abandoned. The layer itself: `max(USER_DT)` =
**2026-08-27**, `max(LOAD_DT)` = **2026-08-29** — two and four days before probe. This is the
"item `modified` ≠ data freshness" rule (NMDOT overstated by 23 months, Sonoma understated by
10) firing a third time, in the understating direction.

### The open content question — NOT yet resolved, and it is the deciding one

Sampled rows include `"FY 2018-ALBANY MPO-SEC.5303-PLANNING"` (a transit planning **grant**,
`PROJECT_TYPE: Intermodal`) and a whole `Overhead Projects` status bucket of 1,497
administrative records. Those are not development a resident can stand next to — the same defect
that rejected Marion County OR earlier today. A wire here is only honest behind a construction-only
filter dropping `Intermodal` / `Operating` / `Planning` / `Other` / blank / `UNKNOWN` types and
the `Legacy` / `Overhead` / `Rejected` / `Deferred` statuses, and the surviving volume has not
yet been measured. **No entry is proposed until it is.**

Also unresolved: there is **no per-record URL column** (`HAS_DOCUMENT` is a flag, not a link), so
this would be `record_url_precision: "dataset"`; and `USER_DT` is aliased "Last Updated Date" —
an edit stamp, **not** a filing date, so it must not be mapped to `file_date` (the ODOT STIP
precedent: omit `file_date` rather than dress a rebuild stamp as one, and let any recency bound
ride in `extra_where`).


### GDOT layer 13 — the filter is MEASURED, and the "All Counties" row is why it is mandatory

| query | count |
|---|---|
| layer total | **26,544** |
| construction-only `STATUS` + `PROJECT_TYPE` | **16,100** |
| …of which `COUNTIES = 'All Counties'` | **1,200** (7.5%) |
| …construction-only, not All-Counties, `USER_DT >= 2023-09-01` | **3,493** |
| …of those intersecting a ±0.15° box around Marietta (Cobb) | **184** |

**The `All Counties` class is pathological, and it was measured rather than assumed.**
`returnExtentOnly` on the single row `SHARP CURVE WARNING SIGNS @ 304 LOCS IN DISTRICT 1`
returns (Web Mercator 102100) `xmin −9529523, ymin 3549362, xmax −8989208, ymax 4163971` —
**lat 30.31–34.99, lng −85.60 to −80.75, essentially the whole state of Georgia in one
polyline.** Its centroid is a meaningless point in mid-Georgia, and because scoping is
`intersects`, that one record would attach to **every ZIP page in Georgia** and render as an
active construction project on all of them. Excluding `COUNTIES <> 'All Counties'` is a
correctness requirement, not tidying. 1,200 such rows survive the type filter.

Two design points settled while sizing the entry, both verified against the shipped connector:

- **`recency_expr` is the right instrument here, not `file_date`.** `buildWhere`
  (`sources/arcgis.ts:725-736`) applies `recency_expr` *instead of* the `file_date`-derived
  `DATE '{cutoff}'` literal, so a rolling window can bound `USER_DT` **without** mapping it to
  `file_date`. That matters because `USER_DT` is aliased **"Last Updated Date"** — an edit
  stamp. Mapping it to `file_date` would claim a filing date the publisher never stated (the
  ODOT STIP precedent: omit `file_date` rather than dress a rebuild stamp as one). A literal
  cutoff would also go stale; `recency_expr` + `recency_days` rolls.
- **No `return_centroid`.** This is a classic 10.61 MapServer, which is the "silently ignores
  the parameter" class — the polyline centroid comes from the shipped `featurePoint()`
  shoelace path instead.

**STILL OPEN, and the only thing between this and a wire:** `dataset_url` must be a real GDOT
human landing page, and it is **not yet verified**. Probes of `www.dot.ga.gov` returned pg_net
`Timeout of 5000 ms … TCP/SSL handshake time: 4994 ms` — and so did a re-run of an
`rnhp.dot.ga.gov` query that had returned clean 200s minutes earlier. **Those timeouts are an
instrument fault, not a finding about GDOT**, and nothing about the source is being inferred
from them. No entry is written until a landing page returns a real response, because the
registry's `dataset_url` is the record_url fallback for every emitted row and a guessed one
would ship a broken link on ~3,493 records.


### Operational finding — pg_net is SHARED WITH INGEST, and slow hosts wedge it

Recorded because it cost real time this session and will again. `net.http_get` against
`www.dot.ga.gov` (a slow SharePoint site — one observed response took **14.78 s** of HTTP time
after a 0.2 s handshake) repeatedly **wedged the pg_net worker**: `max(id)` in
`net._http_response` freezes while `net.http_request_queue` sits at a constant depth, and
requests never resolve. `select net.worker_restart();` clears it — verified three times
(99918 → 99926 immediately after a restart).

Three consequences worth carrying forward:

1. **The worker is shared with production, and the queue is HEAD-OF-LINE blocked.** ⚠️
   **CORRECTION to the first version of this bullet, which claimed my probes stall production
   fetches — the evidence shows the reverse is at least as likely, and I could not prove
   either direction.** Reading `net.http_request_queue` directly during a stall showed 13
   entries: my 5 GDOT probes, and **8 `get-address-report` calls each carrying
   `timeout_milliseconds = 180000`** — the `dev_refresh` cron. Eight three-minute production
   calls in the queue explain a multi-minute freeze on their own. Do not attribute a stall to
   your own probes without reading the queue's contents first. Still keep probe timeouts modest
   (the 5 s default, or ≤25 s): a slow probe adds to the same shared backlog even when it is
   not the cause.
2. **Do not diagnose a wedge from one observation.** Twice this session the queue *looked*
   stuck at "13 queued" when `max(id)` was in fact advancing and the 13 were newer arrivals
   from competing traffic. The discriminator is whether `max(id)` moves across two checks
   ~60 s apart, not the queue depth.
3. **A pg_net timeout is an INSTRUMENT fault and must never be recorded as a finding about the
   source.** In the same minute, three GDOT probes returned `Timeout of 5000 ms … TCP/SSL
   handshake time: 4994 ms` — including a re-run of an `rnhp.dot.ga.gov` query that had
   returned clean `200`s minutes earlier, and which returned `{"count":26544}` again on the
   next attempt. Reading those timeouts as "GDOT is unreachable" would have retired a live,
   fresh, first-party statewide source.

The sandbox is not a fallback here: `WebFetch` on `www.dot.ga.gov` returns
`EGRESS_BLOCKED … blocked by the network egress proxy`, so pg_net is the only instrument that
can reach it, and the GDOT `dataset_url` verification is deferred rather than guessed.


### RESOLVED — `georgia-dot-gpas-projects` WIRED (registry 236 → 237; statewide states 43 → 44)

`dataset_url` is **`https://www.dot.ga.gov/`**, and the choice is deliberate. GDOT has no
reachable deep project page, and **every candidate returned HTTP 200** — the `<title>` is what
discriminated:

| URL | status | `<title>` | verdict |
|---|---|---|---|
| `/InvestSmart/Pages/default.aspx` | 200 | **Page Has Moved** | stub |
| `/InvestSmart/TransportationFundingAct/Pages/default.aspx` | 200 | **Page Has Moved** | stub |
| `/InvestSmart/TransportationFundingAct/Pages/ActiveProjectsNoFrame.html` | 200 | **Untitled 1** | frameless fragment |
| `/AboutGDOT` · `/InvestSmart/Pages/STIP.aspx` | **404** | SharePoint error | wrong path (my guess) |
| **`https://www.dot.ga.gov/`** | **200** | **Georgia Department of Transportation – GDOT** | **real page** |

**This is "HTTP 200 is not verification" in its most literal form.** Three 200s were unusable
and only the title separated them. `dataset_url` is the `record_url` fallback for every emitted
row, so a moved-page stub would have shipped a dead end on thousands of records. The homepage is
not a lazy default — it is the only verified-valid GDOT landing page. (The GDOT homepage nav is
JavaScript-driven: the static HTML carries just 38 hrefs and no project links, so no deeper page
could be discovered rather than guessed.)

**Entry shape** — `extra_where` excludes `All Counties` and whitelists the 7 construction types;
`status_to_bucket` covers **all 9** publisher STATUS values with none in two buckets;
`type_map` classifies all 7 kept types as `Utility` (DOT road work) for **0 unclassified**;
**no `file_date`** and the rolling bound rides in `recency_expr` (`USER_DT >= DATE '{cutoff}'`,
`recency_days` 1095); no `return_centroid`; `spatial_zip_radius_mi` 3;
`record_url_precision: "dataset"`.

**PII fence:** `out_fields` carries none, and **GPAS layer 1 (`Access Permit`) is deliberately
NOT wired** — it holds `REQUESTOR_NAME`, `SUBMITTED_BY_NAME`, `SUBMITTED_BY`, `REQUESTOR_ID`.
`test/georgia-dot-gpas-projects.test.mjs` asserts layer 1 appears nowhere in the registry.

Additivity was proven programmatically, not eyeballed: arcgis 208 → 209, existing ids are an
exact prefix, **0 existing entries mutated, 0 sibling keys changed**. Full suite green at
**136 files**.

**Not yet measured: how many of Georgia's 95 dark pages actually light.** Coverage is not reach —
the ODOT precedent lit 4 pages from a statewide STIP, not the whole state. The go-live count
comes from a cache refresh over GA ZIPs, and is deliberately not predicted here.


### GEORGIA GO-LIVE (2026-08-31) — source PROVEN on 13/13 ZIPs; rollout gated on an EPA FRS outage

Merged (#976, `9453159`) and deployed (`deploy-edge-functions` run 33413793150, all steps green
including the fail-loud registry-completeness step). Then refreshed Georgia ZIPs through the live
engine.

**The source works on every Georgia ZIP tried — 13 of 13.** Measured GDOT records returned:

```
30008  7    30004 11    30011  1    30017  7    30019 11    30024 27    30043 24
30044 17    30045 15    30046 25    30052 11    30060 39    30062  9
```

**197 GDOT records across 12 previously-dark ZIPs**, plus 30008. Cobb, Gwinnett, Fulton and
Barrow ZIPs all produced records. There is no doubt about the wire.

**One page actually lit: 30008 (Marietta, Cobb)** — development 0 → 13, 7 of them GDOT,
facilities 10 preserved. Cobb was one of the four 100%-dark counties, so the end-to-end path is
proven: registry → deploy → fetch → guard → write → lit.

⚠️ **The other 12 did NOT write, and that is the anti-fabrication guard working, not a defect.**
Every one returned `epa: {"ok": false, "reason": "transient", "attempts": 3, "radius_used": null}`
→ `facilities: 0`. `dev_refresh_collect`'s transient-safe clause therefore refused the write,
because each row holds real cached facilities (10–40) and is fresher than 7 days. **Verified by
re-reading the rows afterward: 30601 and 30501 still hold facilities 40, `refreshed_at` still
2026-08-29, unchanged.** Nothing was lost; the guard declined to trade 40 real EPA facilities for
21 development records.

**So Georgia's rollout is gated on EPA FRS recovering, not on anything in the registry.** The one
success (30008, `epa.ok true, radius_used 3, kept 10`) in the same minutes as twelve failures is
the signature of the known density-dependent FRS flakiness (the v13 finding), not a per-ZIP
defect. The daily `dev_refresh` sweep retries every page, so these light on their own once FRS is
healthy — no further code or config change is required.

**Measured after this pass: GA 177 pages · 83 lit · 94 dark** (baseline 82 / 95).

#### ⚠️ CORRECTION — the pg_net "wedge" diagnosis in the section above is UNRELIABLE, twice over

The earlier operational finding claimed slow hosts wedge the worker and `net.worker_restart()`
clears it. Both halves are now doubtful, and the honest record is that **I could not establish
the cause**:

1. **`net.worker_restart()` KILLS IN-FLIGHT REQUESTS.** These `get-address-report` calls carry
   `timeout_milliseconds = 180000`. Restarting every few minutes while waiting on 3-minute calls
   resets the very work being waited for. After I stopped restarting, `max(id)` advanced
   100122 → 100130 on its own — so at least some "wedges" were **self-inflicted**.
2. **But patience alone did not fix it either.** With no restarts for ~9 further minutes the
   queue sat at `max(id) 100130 / 22 queued` and did not move.

Neither "slow hosts wedge it" nor "restarting fixes it" nor "just wait" survives contact with the
evidence. **Do not restart the worker as a reflex** — it is destructive to in-flight production
refreshes — and do not report a cause for a stall without evidence that distinguishes these
cases. Read `net.http_request_queue` contents first (it is shared with the `dev_refresh` cron,
whose entries carry the 180 s timeout).


### MISSISSIPPI RE-PROBE (2026-08-31) — the Georgia play does NOT transfer; still a source desert

Georgia was unlocked by probing the agency's **own** host (`rnhp.dot.ga.gov`), found via the
`url` field of AGO items. Applied the same play to Mississippi (104 dark pages, no statewide
entry). It fails, and the reason is measurable rather than impressionistic:

**Of MDOT's 25 AGO items carrying a `url`, ZERO point at any `ms.gov` host — all 25 are
AGO-hosted** (`services.arcgis.com`, `services1/2/8`, `storymaps`). That is the discriminator:
GDOT's items pointed at `dot.ga.gov`, which is how its live server was discovered. MDOT publishes
only through AGO hosted services, so there is no agency server to find.

The 61 MDOT items are also the wrong *content* — hurricane evacuation routes, transit and
intercity-bus studies, freight networks, the Roadway Characteristics Inventory, mile markers,
traffic cameras. No project or STIP inventory.

The three near-miss candidates, all rejected on ownership or content:

| item | why rejected |
|---|---|
| `MDOT LRSP Base Layers` | owned by `Levi.Hannon@hdrinc.com_HDR` — a **consultant**, not first-party; "LRSP" is a Local Road Safety Plan base layer, not projects |
| `MS_MDOT` | owner `jjoiner31`, a **personal account**, last modified 2021 — not first-party |
| `2025 Construction Projects` | a **StoryMap**, and owner `fridley` is a city in **MINNESOTA** |

⚠️ **NEW LOOKALIKE TRAP: "Mississippi" matches the RIVER, not just the state.** The query
`Mississippi STIP OR "Mississippi DOT" project` returned **2,473** results dominated by
`Mississippi River Corridor Critical Area Overlay Zoning`, Upper Mississippi/Great Lakes Joint
Venture waterfowl-habitat rasters, and `The City of St. Louis`. A raw hit count on "Mississippi"
is meaningless — the river runs through ten states. Same class as Santa Rosa FL, San Ramón Costa
Rica, Jackson TN, Grand Forks BC and Concord NC.

**Mississippi remains a documented source desert.** Its 104 dark pages stay on the EPA facilities
floor, which is a correct terminal state.


### GEORGIA ROLLOUT RESULT — 82 → 109 lit pages (2026-08-31)

Retry works, and the numbers are the receipt. Georgia's dark pages were re-fired through the
live engine in batches, each followed by `dev_refresh_collect()`:

| stage | GA lit | GA dark | pages w/ GDOT | GDOT records |
|---|---|---|---|---|
| baseline (pre-wire) | 82 | 95 | 0 | 0 |
| after smoke (1 ZIP) | 83 | 94 | 1 | 7 |
| after round 2 (14 ZIPs) | 97 | 80 | 15 | 223 |
| after round 3 (16 ZIPs) | 109 | 68 | 27 | 458 |
| after round 4 (18 ZIPs) | 126 | 51 | 44 | 727 |
| after round 5 (20 ZIPs) | 140 | 37 | 58 | 1,039 |
| **after round 6 (final 37 fired)** | **158** | **19** | **76** | **1,212** |

**+76 pages lit, 1,212 GDOT records across 76 pages — Georgia went from 46.3% to 89.3% lit.**

**The residual 19 is mostly a CORRECT terminal state, not a gap.** Four have already been through
the new engine today and returned **zero** GDOT records: `Tybee Island (31328)` — a barrier island
— plus `Alto (30510)`, `Hoschton (30548)` and `Jenkinsburg (30234)`, all rural. GDOT simply has no
programmed project within the 3-mile radius of those ZIP centroids. **That is an honest empty and
must not be "fixed"** — widening the radius to manufacture a pin is exactly the fabrication this
tracker forbids. The remaining ~15 were still queued or awaiting another sweep pass and light on
their own.

Three Henry County ZIPs (`30234`, `30236`, `30253`) show `development: 3` while scoring dark:
those 3 records carry a NULL `source_registry_id` (they are ingest planning notices, not a
registry source), so "dark" is correct under the lit definition — lit means a **sourced** record.

**Round 5 also confirmed that queued work needs no supervision.** Its 20 responses landed and were
written by the pg_cron `dev_refresh_tick` job with no manual `dev_refresh_collect()` call at all —
GA went 126 → 140 while unattended. Verified directly: `cron.job` 14 is `active`, schedule
`*/2 * * * *`, and `cron.job_run_details` shows **15 succeeded runs in the preceding 30 minutes**.

⚠️ **Round 4 is also the cleanest evidence for "prefer waiting".** Its batch sat with `max(id)`
frozen for ~45 minutes; a `worker_restart()` was tried and **did not move it**; it then drained
completely on its own a while later and every row wrote. Restarting was the useless action and
patience was the effective one — on the very batch where the restart-rule predicted otherwise. Every batch that reached the collector
wrote; the only limiter is EPA FRS availability and pg_net throughput, never the source.

**Why retrying is the right strategy, measured rather than assumed:** over the preceding 24
hours the FRS probes ran **atlanta-dense 51 ok / 44 fail** and **sheridan-rural 57 ok / 38 fail**
— a ~40–46% failure rate. FRS is *flaky, not down*. A ZIP that fails one pass succeeds on a later
one (30008 did exactly that), and the transient-safe guard means a failed pass costs nothing but
a retry. The daily `dev_refresh` sweep performs this retry automatically, so **the remaining 68
Georgia pages light with no further intervention.**

#### ⚠️ FINAL WORD on the pg_net stalls — NO reliable rule was found, and three were tried

This supersedes both earlier attempts in this document. Every candidate rule failed against
evidence:

| rule tried | how it failed |
|---|---|
| "slow hosts wedge it; restart clears it" | restarts sometimes changed nothing |
| "restarts are the cause — just wait" | `max(id)` sat frozen for ~30 min of pure waiting |
| "restart when `max(id)` is frozen AND the queue is static" | applied at a 30-min freeze; **`max(id)` did not move afterwards either**, and the queue then grew from 18 to 26 |

**What IS established, and is all that should be relied on:**

- `net.worker_restart()` **kills in-flight requests**, and these `get-address-report` calls carry
  `timeout_milliseconds = 180000`. Restarting while genuinely-running calls are in flight destroys
  work — including the `dev_refresh` cron's, since the queue is shared.
- The queue **does** drain on its own eventually; two batches (14 and 16 ZIPs) completed fully and
  wrote every row.
- Therefore: **prefer waiting, do not restart as a reflex, and never report a cause for a stall.**
  Read `net.http_request_queue` to see whose work is actually queued before acting.

A stall is not a reason to force anything: the daily sweep re-fires every page regardless, so the
patient path reaches the same end state without risking production refreshes.

**Queued work is never lost.** `dev_refresh_tick` runs on pg_cron every 2 minutes and calls
`dev_refresh_collect()` itself, so responses that land after a session ends are still collected
and written. A batch left in the queue completes without supervision — which is why abandoning a
stall is safe, and why forcing one buys nothing.


## TENNESSEE + COLORADO RECON (2026-08-31) — the Georgia play transfers; two first-party candidates

After Georgia, only **six** states lacked any statewide entry: **CO, DE, LA, MS, NM, TN.** LA, NM
and MS are documented rejections. That leaves **TN (47 dark)** and **CO (35 dark)** — 82 pages.

Applying the Georgia method (find the agency's OWN host through the `url` field of its AGO items,
rather than trusting AGO-hosted copies) produced a first-party candidate for **both**.

### TENNESSEE — `TDOT_GIS`, host `spatial.tdot.tn.gov` ✅ strongest candidate found this session

```
https://spatial.tdot.tn.gov/arcgis/rest/services/Roadway_Projects/Projects_Public_Viewer/FeatureServer/0
```
`esriGeometryPolyline` · **2,342 rows** · layer name "TDOT Projects" · description begins *"The
information available is extracted from the Departme…"*. A second layer,
`Roadway_Projects/STIP_Projects/FeatureServer`, exists on the same host.

Fields are richer than Georgia's, and one looked decisive: `PROJECT_WEB_LINK`, a per-record URL.

🛑 **CORRECTION — that is WRONG, and it is the exact trap this section warned about one paragraph
later.** A live sample shows **`PROJECT_WEB_LINK` is declared but mostly NULL** — 1 of 4 sampled
rows carried a link (`https://www.tn.gov/tdot/projects/projects-region-1/state-route-31.html`),
the other 3 were `null`. **`PROJECT_TITLE` is worse: NULL on 3 of 4**, and that is the *title*
field — a record with no title is the Marion `Tracking — M5886567` defect in another costume.
So TDOT is **NOT** `record` precision — it is `dataset`, like Georgia. **A declared column is not a populated one** (the ODOT `LAT`/`LONGTD`
precedent); I wrote "record, not dataset" from the *schema* and the data says otherwise.
Exact non-null counts are still pending — the `PROJECT_WEB_LINK IS NOT NULL AND <> ''` count
**400s** on this server (`"Query with count request failed"`), because the column is declared
`length: 1073741822`, i.e. a CLOB that cannot take an equality comparison. Use `IS NOT NULL`
alone.

✅ **BUT THE SOURCE IS VIABLE — the field named "title" is simply not the title.** Measured
non-null counts over all 2,342 rows:

| column | non-null | share |
|---|---|---|
| `PROJECT_TITLE` | **126** | 5.4% |
| `PROJECT_WEB_LINK` | **126** | 5.4% (the same rows) |
| `PROJECT_DESCRIPTION` | 328 | 14% |
| **`SCOPE_OF_WORK`** | **1,934** | **82.6%** |
| `PROJECT_STATUS` | 2,342 | 100% |

**`SCOPE_OF_WORK` is the real title field, and `column_map.title` should point at it.** Note it
must be `SCOPE_OF_WORK` **alone**, not `["PROJECT_TITLE","SCOPE_OF_WORK"]` — a `column_map` array
**JOINs** values, it does not fall back (the UDOT `column_map` standing answer), so an array would
emit a joined string on the 126 rows and a bare scope everywhere else.

**Standing answer: check which column is actually POPULATED before deciding a source is unusable —
the publisher's naming is not a guide.** This layer would have been rejected on "its title column
is 5% populated", which is the mirror image of the error made two paragraphs above (accepting
`record` precision because a link column *existed*). **Both mistakes are the same mistake:
reading the schema instead of the data.** One would have shipped a broken link on 95% of records;
the other would have discarded a live statewide source for a state that has none.

`PROJECT_STATUS` is a clean 4-value vocabulary, 100% populated, and **it sums EXACTLY to the
layer count** — counted one status at a time, because the `groupBy` form times out on this server
(as it did on Marion):

| status | rows |
|---|---|
| `ACTIVE` | 1,923 |
| `LET` | 393 |
| `CONSTCOMP` | 25 |
| `CLOSED` | 1 |
| **total** | **2,342 ✓** |

**This layer is almost entirely LIVE work** — 2,316 of 2,342 rows are ACTIVE or LET, and only 26
are finished. That is unusually good for a development tracker; the Marion risk (a ledger that is
mostly closed-out history) does not apply here.

**The wireable set is 1,920 rows** — `PROJECT_STATUS IN ('ACTIVE','LET') AND SCOPE_OF_WORK IS NOT
NULL`. Note that drops **396** ACTIVE/LET rows that carry no scope: they would render as a pin with
no readable title, which is the Marion defect, so excluding them is required rather than optional.

Proposed bucketing: `ACTIVE` + `LET` → **approved**; `CONSTCOMP` → operating; `CLOSED` → exclude.

**Remaining before a wire** (fired, stalled in the pg_net queue — re-run them): freshness read off
the layer, a per-ZIP volume count, a geometry sample confirming `outSR=4326` returns sane
Tennessee coordinates, and a **verified** `dataset_url` (do NOT guess one — the Georgia lesson was
that `www.dot.ga.gov`'s deep project pages all returned 200 with `<title>Page Has Moved</title>`;
the only evidence so far is one sampled `PROJECT_WEB_LINK`,
`https://www.tn.gov/tdot/projects/projects-region-1/state-route-31.html`, which implies a parent
page but does not verify one).

Other fields: `PROJECT_TITLE`,
`PROJECT_DESCRIPTION`, `SCOPE_OF_WORK`, `TERMINI`, `PROJECT_STATUS`, `PROGRAM_TYPE`,
`WORK_TYPE_INDICATOR`, `COUNTY_NAMES`, `ROUTE_NUMBERS`, `PIN`, `PROJECT_BID_AMOUNT`,
`CURRENT_BUDGETED_PHASE`, `ESTIMATED_COMPLETION_DATE`, `CONTRACTOR`, `CONTRACT_ID`.

⚠️ The AGO item's `modified` is **2022-06-07** — which, per the rule this document has now hit
four times, says nothing about the data. Freshness must be read off the layer.

Also noted: the layer's spatial reference is **wkid 102736 / 2274 (Tennessee State Plane, feet)**,
not WGS84 — the connector must request `outSR`, and any coordinate sanity-check has to account for
it rather than reading raw x/y as lon/lat.

### COLORADO — `ColoradoDOT_GIS`, host `dtdapps.codot.gov`

```
.../server/rest/services/Webapps/open_data_sde/FeatureServer/25   "Projects (all types) - Point"   1,301 rows
.../server/rest/services/Webapps/open_data_sde/FeatureServer/24   "Projects (all types) - Line"   18,369 rows
```
Item `modified` 2026-03-11. Fields: `PROJECT_ID`, `SAPLONGID`, `SAPPROJECTTYPE`,
`SAPPROJECTDESCRIPTION`, `SAPPROJECTSTATUS`, `ROUTE`, `CURR_STIP`, `TPR`, `MPO`, `ORPHANED`,
`created_date`, `last_edited_date`. **No per-record URL column** → `dataset` precision.

Two cautions specific to Colorado, neither yet resolved:
- **It is a POINT + LINE pair**, so it needs `yields_to` (points yield to lines), exactly like the
  ODOT STIP pair — otherwise one project double-emits.
- **The line layer is 14x the point layer** (18,369 vs 1,301). That ratio suggests the line layer
  is *segments per project*, not one row per project, so the duplicate-identity question must be
  settled before wiring rather than assumed away.
- `Webapps/open_data_ROW/FeatureServer/1` is a **ROW Project ARCHIVE** — deliberately not a
  candidate.

### NOT YET DONE — do not wire either from this section alone

Recorded as recon, not as a decision. Still required for both, and each has bitten a wire in this
document already: enumerate every vocabulary **in both sort directions** and confirm each sums
**exactly** to the layer count · read freshness off the **layer**, never the item · probe for an
`All Counties`-style statewide-geometry class with `returnExtentOnly` before trusting spatial
scoping · confirm `PROJECT_WEB_LINK` is actually populated (a declared column is not a populated
one — the ODOT `LAT`/`LONGTD` trap) · measure per-ZIP volume before choosing `recency_days` ·
keep `CONTRACTOR`/`created_user`/`last_edited_user` out of `out_fields`.


### RESOLVED — `tennessee-dot-projects` WIRED (registry 237 → 238; statewide states 44 → 45)

Wired on the measurements above. **Wireable set 1,920 rows** via
`PROJECT_STATUS IN ('ACTIVE','LET') AND SCOPE_OF_WORK IS NOT NULL`.

Final checks that cleared it:

- **`dataset_url` VERIFIED, not guessed** — `https://www.tn.gov/tdot/projects.html` returns 200
  with `<title>Transportation Projects</title>`. The sampled per-record link resolves too
  (`…/projects-region-1/state-route-31.html` → 200, `<title>State Route 31</title>`). Georgia's
  equivalent candidates all returned 200 with `<title>Page Has Moved</title>`, which is why this
  was checked by title rather than status code.
- **Geometry sane** — `outSR=4326` returns `wkid 4326` at `-83.228, 36.344` (Hawkins County). The
  native SR is **wkid 102736 / 2274, Tennessee State Plane in FEET**; raw x/y must never be read
  as lon/lat.
- **Per-ZIP volume 78** in a Nashville-sized envelope under the wired filter.
- **NO "All Counties" pathology.** Only **8 of 1,920** rows list 5+ counties (0.4%), and the
  longest single corridor is `Shape__Length` **789,065 ft ≈ 149 miles** — a real highway length,
  not a bundle. Georgia's pathology was **1,200 rows (7.5%) each carrying whole-state extent**; a
  multi-county DOT corridor is legitimate content and genuinely does affect the ZIPs along it.
  Accepted deliberately, with the numbers, rather than waved through.

**No `file_date`, no `recency_days`, no `recency_expr`** — the layer exposes **no** edit or filing
timestamp, and both its date columns are forecasts (~2030). Nothing may be bounded, so **the
`ACTIVE`/`LET` filter IS the currency mechanism** and is load-bearing rather than cosmetic. That
is a materially different posture from Georgia (which had `USER_DT` and a rolling `recency_expr`)
and is recorded so nobody "adds the missing recency filter" later.

`PROJECT_WEB_LINK` is **mapped even though precision is `dataset`**: the 126 rows that carry one
emit a true deep link, and the other 1,794 fall back to the verified projects page. Mapping a
sparsely-populated URL column is strictly better than omitting it, provided the declared precision
tells the truth about the majority.


### TENNESSEE GO-LIVE FIRED (2026-08-31) — merged, deployed, 47 ZIPs refreshing

Merged as **#977** (`b2ae11c`) and deployed (`deploy-edge-functions` run 33418715972, success on
the merge commit). All **47** dark TN ZIPs were then fired through the live engine.

**RESULT — TN 199 pages · 152 → 176 lit · 47 → 23 dark, in ONE round.** 24 pages carry **75
TDOT records**. Tennessee went from **76.4% to 88.4% lit** on a single rollout, and the whole
write was performed by the pg_cron collector with no manual `dev_refresh_collect()` call.

⚠️ **A MEASUREMENT-TIMING ERROR worth recording, because it nearly became a false defect report.**
The batch's 47 responses all landed at **17:19:39**. Measured at ~17:19 the table read
**152 lit / 0 TDOT records**, which looks exactly like "the source returned nothing" — and was
briefly reported that way. It was neither: `dev_refresh_tick` collected at **17:22:00** and the
rows wrote correctly. Verified on the individual reports — 37014 `tdot 1`, 37025 `tdot 4`, 37032
`tdot 2`, all `refreshed_at 17:22:00`.

**The standing answer: a read taken between the FETCH and the COLLECT is not a measurement of the
source.** `net._http_response` and `development_reports` are two stages, up to ~2 minutes apart.
Before concluding a source produced nothing, check the responses themselves for
`source_registry_id` records — they showed 5, 4, 1, 4, 2 per ZIP the whole time — and check
`cron.job_run_details` for whether a tick has run since the responses landed. This is the same
class as the EPA `ok:false` blocking in Georgia, but with an entirely different cause and cure:
there, waiting would not have helped; here, waiting was the whole answer.

⚠️ **A note on the PR, because it cost a cycle.** PR #977 initially registered **zero CI checks**
for ~10 minutes despite matching every path filter. Cause: after #976 was squash-merged I did not
apply this repo's own rule — *"after a PR is squash-merged, reset the designated branch to
`origin/main` and commit forward"* — so the branch carried **17 commits**, including work already
shipped by the squash, and `test/georgia-dot-gpas-projects.test.mjs` showed as **added** in a PR
that had nothing to do with it. The **content** diff was correct throughout (`git diff origin/main
HEAD` = exactly the 4 Tennessee files; the Georgia test was byte-identical to `main`), so nothing
was wrong with the change — only with the history. Rebuilding the branch on `origin/main` as ONE
commit and force-pushing with lease fixed both the commit list and the checks, which registered
within two minutes. **The rule is not cosmetic: a divergent branch can suppress CI entirely, not
just annoy a reviewer.**


### COLORADO — NOT WIRED, and the "point/line pair" framing was WRONG (2026-08-31)

Earlier in this document CDOT was described as *"a POINT + LINE pair … needs `yields_to` (points
yield to lines), exactly like the ODOT STIP pair."* **That is incorrect.** Measured:

| layer | rows | distinct `PROJECT_ID` |
|---|---|---|
| `/24` Projects (all types) — **Line** | 18,369 | **12,486** |
| `/25` Projects (all types) — **Point** | 1,301 | **815** |

**`yields_to` does not apply, because these are not the same records in two geometries.** The
ODOT pair was one project set published twice; here the line layer covers **12,486** projects and
the point layer **815** — the point layer is a small, largely different subset. Declaring
`yields_to` between them would suppress line records that have no point counterpart at all.

**Neither layer is one-row-per-project either** — lines average 1.47 rows per `PROJECT_ID`, points
1.6. So the segments-per-project concern was real, and it applies to *both* layers, not just lines.

⚠️ **The blocker that actually decides it: the status field is BLANK or OPAQUE.** Sampled
`SAPPROJECTSTATUS` values are `" "` (a single space) on 3 of 4 rows and `"X"` on the fourth;
`CURR_STIP` is likewise `" "`/`"X"`; `SAPPROJECTTYPE` is `ENG` / `STIP-WBS`. **Nothing there can be
mapped verbatim to a self-describing bucket** — this is the San Jose `planningpermits30` precedent
("every row carries the single opaque status code '30' — nothing to map verbatim, fail-closed"),
and the standing autonomy grant explicitly gates **"any opaque-coded value."**

`SAPPROJECTDESCRIPTION` *is* readable and would make a fine title (`US 160 AT S BROADWAY CORTEZ`,
`West 10th @ 83rd Ave`, `Foothills Pkway Diag-Valmont`), so the layer is not junk — it simply
cannot state a project's **lifecycle stage**, which is what `status_to_bucket` exists to express.

**Status: a FOUNDER DECISION, not an autonomous wire.** The options, neither taken:
1. Wire lines only with a `status_const` naming what the layer actually is (a CDOT programmed
   project inventory), accepting that no per-record stage is available — the ODOT/GDOT
   `status_const` precedent.
2. Leave Colorado on its 5 existing city permit sources (Denver / Boulder / Fort Collins /
   Colorado Springs), which already cover 105 of 140 CO pages; the 35 dark are mostly rural.

#### The vocabularies, now FULLY ENUMERATED — and they make the rejection firm

The stalled probes landed. This supersedes the "sample, not vocabulary" caveat above:

- **`SAPPROJECTSTATUS` has exactly TWO values: `"X"` and `" "` (a single space)** — and
  `SAPPROJECTSTATUS = ' '` matches **18,355 of 18,369 rows (99.92%)**. Only **14 rows** carry
  anything at all. **This is not a status vocabulary; it is an almost-always-empty flag.** There is
  no lifecycle information in this layer to map, so `status_to_bucket` has literally nothing to
  express — worse than San Jose's opaque `"30"`, which at least appeared on every row.
- **`SAPPROJECTTYPE` has 15 values, every one an internal accounting code:** `ARPA MMOF` ·
  `NON-CAPITAL ENG` · `BE` · `MC` · `ENG` · `STIP` · `MTF` · `MTCE` · `LRP-WBS` · `HPTE` · `LRP` ·
  `DTD` · `STIP-WBS` · `ARPA RMS` · `NON-ENG`. None is self-describing to a resident.
- **`SAPPROJECTDESCRIPTION` is populated on 18,227 of 18,369 rows (99.2%)** — so the *title* half
  is genuinely good, which is exactly what makes this a judgement call rather than a junk layer.

**Consequence for the two options above: option 1 (`status_const`) is the ONLY technically viable
path, and it is a founder call precisely because `status_const` asserts what the entire layer
IS.** With 99.92% of rows blank, no per-record stage can ever be derived — a wire here would say
"CDOT has a programmed project here" and nothing more. Option 2 (leave Colorado on its 5 city
sources, 105 of 140 pages covered) remains available and costs nothing.

Layer SR is **wkid 26913 (UTM 13N)**, not WGS84 — `outSR` required, as with Tennessee's State
Plane.


---

## NORTH DAKOTA — NOT WIRED. The blocker is a LICENCE, not a missing layer (2026-08-31)

North Dakota is the worst-covered state in the country: **8 of 155 modelled ZIP pages carry a
sourced record (5.2%), 147 dark.** It was picked as the next statewide target for exactly that
reason. It is **not wireable**, and the reason is one no amount of further probing will change.

### What was probed, and the positive control for each

Every step below ran through `pg_net`; the sandbox has no egress (`connect_rejected` on all three
NDDOT hosts — an instrument fault, not a finding).

| probe | result | control |
|---|---|---|
| AGO search `NDDOT` | 200 | `total: 250` |
| AGO search `owner:NDDOT-GIS` | 200 | `total: 75` — full roster enumerated below |
| AGO search `"North Dakota" (STIP OR "construction projects" OR "highway projects")` | 200 | `total: 9` |
| `gis.dot.nd.gov/arcgis/rest/services?f=json` | **404** IIS "Object Not Found" | root listing disabled |
| `gis.dot.nd.gov/arcgis/rest/info?f=json` | 200 | server is live, ArcGIS 11.5 |
| `…/services/ext_ssl?f=json` | 200 | **3** services |
| `…/services/**external**?f=json` | 200 | **35** services |

⚠️ **The root 404 does NOT mean the server is empty — this is the Georgia trap again.** The
`external` folder holding 35 services was invisible to both the root listing (404) and the
`ext_ssl` listing (3 services). It was recovered the same way Georgia's was: by reading the `url`
field of the agency's own AGO items (`Road Conditions Conditions-NE` →
`…/services/external/rcrs_dynamic/MapServer/31`) and walking up to the folder.

### There IS a project-shaped layer — the roster is not the problem

All 75 `NDDOT-GIS` items are bridges (asset inventory, not development filings), road-weather,
material sources, ROW recordation, and basemaps. But the recovered `external` folder carries
`rcrs_dynamic` (the NDDOT Travel Information Map), whose 39 layers include **`21: Work Zones -
Shorter than 8 miles`** and **`22: Work Zones - Longer than 8 miles`** — statewide, located,
current road construction. Also present: `Flex_Fund_Committee_Published` and
`LocalGov_Urban_Priorities_Interchanges` (funding-programme project locations).

### ⛔ The stop: NDDOT's published Access and Use Constraints forbid this use, verbatim

From the `rcrs_dynamic` MapServer's own `serviceDescription` (quoted exactly, not recalled):

> **Access and Use Constraints:**
> You may use the web services and the contents contained in the web services solely for your own
> individual **non-commercial** and informational purposes only. Any other use, including for any
> commercial purposes, is strictly prohibited without our expressed prior written consent.
> **Systematic retrieval of data or other content from the web services, whether to create or
> compile, directly or indirectly, a collection, compilation, database or directory, is
> prohibited** absent our expressed prior written consent.

Both clauses describe precisely what a wire would do: HomeSignal is a commercial service, and
`development_reports` is a compiled database built by systematic retrieval. The same description
adds that NDDOT's services *"are not designed for or intended to be used in any high usage
application"* and that unintended use *"could affect public safety"* — a scheduled per-ZIP refresh
across 155 pages is exactly the load pattern that sentence warns off.

⚠️ **SCOPE CORRECTION — this licence covers `rcrs_dynamic`, NOT every NDDOT service.** An earlier
draft of this section read the clause as blocking North Dakota outright. That was an overstatement
made before the other two services' descriptions had come back. Measured: the
`Flex_Fund_Committee_Published` MapServer returns `"serviceDescription": ""` (empty) and
`LocalGov_Urban_Priorities_Interchanges` returns only *"Urban Priorities Interchanges map."* —
**neither carries the Access and Use Constraints text at all.** The blocked layer is the Work
Zones / Travel Information Map service specifically, which is also the one whose prose warns about
load and public safety.

**What this changes:** the *best* ND candidate (statewide located Work Zones) is licence-blocked
and stays blocked. The *remaining* candidates are not, and are assessed on their merits below.
An empty `serviceDescription` is not affirmative permission either — it is the ordinary absence of
stated terms, the same posture under which every other source in this registry was wired.

**This is a founder stop, not an engineering one.** `CLAUDE.md` §3 and §7 both list a
legal/consent question as one of the only genuine stop conditions, and the one-time legal
sign-off in `docs/development-tracker-source-of-truth.md` §10 covers *rendering a public fact with
its link* — it does not grant permission a publisher has explicitly withheld.

**Nothing was wired and nothing was cached from any NDDOT endpoint.** The probes above were
metadata reads (`?f=json` service descriptions and folder listings); no feature query was run.

### What would unblock it — one of three, all outside an autonomous grant

1. **Written consent from NDDOT** for commercial systematic retrieval. Their own text names this
   as the remedy ("absent our expressed prior written consent"), so it is a request that can
   actually be made.
2. **A different ND publisher whose terms permit it** — county/city permit portals in Cass
   (Fargo), Burleigh (Bismarck), Grand Forks or Ward (Minot). Not probed in this pass.
3. **Accept 147 dark ND pages** on the EPA facilities floor, which remains honest and correct.

⚠️ **Standing answer for every future state pass: READ THE SERVICE DESCRIPTION BEFORE MEASURING
THE VOCABULARY.** Nothing in the schema, the row counts, the freshness or the status vocabulary
would have surfaced this — an ArcGIS layer that forbids its own use looks identical to one that
welcomes it right up until someone reads the prose. North Dakota is the first state in this
campaign rejected on terms rather than on data quality, and the check costs one field of a
request already being made.

### The two unlicensed candidates, MEASURED — and both fail on their own merits

With the licence question scoped to `rcrs_dynamic`, the other two services were assessed normally.

**`LocalGov_Urban_Priorities_Interchanges/FeatureServer/0` — REJECTED, wrong kind of thing.**
64 point features whose fields are `Crossroad_FC`, `Crossroad_HPC`, `Facility_Type`, `Lighting`,
`District`, `Urban_Area`, `EB_BC`, `WB_BC`. There is no status, no date, and no project — it is an
**inventory of interchanges that already exist**, the same class as the bridge layers. An asset
registry is not a development filing.

**`Flex_Fund_Committee_Published/MapServer/1` (Flex Fund Line Applications) — REJECTED, and this
one is worth reading, because it looked like a clear win right up until the last query.**

It is genuinely project-shaped: 358 polyline features, `Approved` with exactly **two
self-describing values** (`Yes` / `No` — not opaque codes, unlike Colorado's `" "`/`"X"`),
`WorkType` with **24 self-describing values** (`AGGREGATE SURFACING`, `RECONSTRUCTION`,
`ROADWAY EXPANSION`, `BIKEWAY/WALKWAY`, `RAILROAD CROSSING IMPROVEMENTS`, …), `ProNeed` carrying
real 4,000-char prose ("Description of Project Need"), plus `LPANAME`, `TotProCost`, `PhaseInc`.

**The surface was measured before proposing anything** (the `harris-county-plats` lesson: a
correctly-wired source with no surface is wasted work). All 358 geometries were pulled at
`outSR=4326` and every vertex tested against all 155 modelled ND ZIP centroids at the connector's
own `spatial_zip_radius_mi: 3`:

| set | reaches ND pages | of which currently dark |
|---|---|---|
| **all 358 applications** | 50 | **45** |
| **`Approved = 'Yes'` only** | 8 | **7** |

⛔ **`Approved='Yes'` is 52 rows. `Approved='No'` is 306 — 85% of this layer is applications the
committee DECLINED.** Counts taken separately, and they sum to exactly 358.

**That is what kills it.** The 45-page lift is almost entirely rejected funding applications.
Rendering them would put "proposed project near you" on a resident's page for work that was
turned down — a factual claim about a named jurisdiction that the source itself contradicts, and
precisely what the development tracker's prime directive forbids. Mapping `No → exclude` is the
only honest treatment, and it leaves **7 new pages** — not worth a registry entry, a test file, a
deploy and a rollout.

⚠️ **Standing answer: MEASURE THE SURFACE ON THE ROWS YOU WOULD ACTUALLY PUBLISH, never on the
whole layer.** The first measurement here (45 pages) was arithmetically correct and completely
misleading, because it silently included the 306 rows that must never be shown. A layer-wide
count answers "how big is this dataset"; only the filtered count answers "what would a resident
see". This is Rule 13 (probe the question the connector asks) applied to coverage rather than to
vocabulary — and the gap between the two numbers here was **6.4x**.

**North Dakota therefore stays at 8 of 155 pages lit.** Its 147 dark pages remain honest EPA
facilities-floor pages. Remaining unexplored: county/city permit portals in Cass (Fargo),
Burleigh (Bismarck), Grand Forks and Ward (Minot), and NDDOT consent for the Work Zones layer.

---

## TENNESSEE ROLLOUT COMPLETE — 152 → 192 of 199 (96.5%), and the real lesson is EPA, not TDOT

`tennessee-dot-projects` (PR #977) finished its rollout. Final measured state, 2026-08-31:

| stage | lit / 199 | % |
|---|---|---|
| before the wire | 152 | 76.4% |
| after round 1 (deploy-day fires) | 176 | 88.4% |
| after re-firing the 19 untested dark ZIPs | **192** | **96.5%** |

**The 7 remaining dark pages are VERIFIED honest empties**, not unmeasured ones — every one was
refreshed today and returned real facility counts alongside zero TDOT records: 37087 (fac 40),
38451 (1), 37184 (3), 37020 (7), 37191 (1), plus 37051 and 37118. TDOT genuinely has no project
within 3 miles of those centroids.

### ⚠️ The failure that cost two rounds: a batch fired into an EPA FRS outage writes NOTHING

The first re-fire of all 19 ZIPs looked like a total source failure and was nothing of the kind.
All 19 returned **200 with correct TDOT records** (16 non-zero, up to 29 for 37238) — and all 19
were **refused by `dev_refresh_collect()`**, because every one also carried
`epa: {ok:false, reason:"transient"}` and therefore `counts.facilities: 0`. The guard's third
transient-safe clause refuses any write that would zero a fresh row's facilities. It did exactly
its job; the pages kept their real counts.

Re-firing the identical batch ~10 minutes later, after the FRS probe went green, landed **17 of 19
immediately**.

**Operating procedure, now explicit — CHECK THE FRS PROBE BEFORE FIRING A BATCH:**

```sql
select distinct on (target) target, ok, probed_at
  from public.epa_frs_probes where resolved_at is not null
 order by target, probed_at desc;   -- BOTH targets must be ok
```

FRS flips roughly every 15-30 minutes and fails **density-dependently** (that is why the probe
carries both `atlanta-dense` and `sheridan-rural`). Firing blind wastes a full round: the edge
function runs, the source is queried correctly, and the result is discarded.

**Two more transient classes seen in the same rollout, both benign and both needing only a retry:**
- **`503 BOOT_ERROR`** — `{"code":"BOOT_ERROR","message":"Function failed to start"}`, a cold
  start. One ZIP (37238) hit it once.
- **Dense-ZIP FRS persistence** — 37238 (downtown Nashville) failed FRS on three consecutive
  attempts and succeeded on the fourth. A dense ZIP failing repeatedly is the documented FRS
  radius/process-limit behaviour, not a defect in the page or the source.

⚠️ **A read taken between the FETCH and the COLLECT is not a measurement of the source** (recorded
earlier in this document and hit again here). `dev_refresh_collect()` runs on `dev_refresh_tick`
every 2 minutes; calling it directly is the way to close the loop deterministically rather than
reading a report row that has not been written yet.

---

## NEW MEXICO — NOT WIRED. Four candidates, all real, all too small or too old (2026-08-31)

New Mexico was the next target after North Dakota: **24 of 158 modelled ZIP pages lit (15.2%),
134 dark.** NMDOT's AGO org is `services.arcgis.com/hOpd7wfnKm16p9D9`, recovered from the `url`
field of its own AGO items (the Georgia method). Its full service list — **enumerated, 34,738
bytes, not sampled** — contains four project-shaped services. Every one was probed. None is
wireable.

| service / layer | rows | last edit | verdict |
|---|---|---|---|
| `NMDOT_ESTIP_Project_Locations/2` "Project Locations **2025**" | 44 | **2023-08-24** | STALLED |
| `NMDOT_ESTIP_Project_Locations/1` "Project Locations 2024" | — | **2023-08-24** | STALLED |
| `Roadway_Projects/4` (HSIP Roadway Projects) | 30 | 2025-05-14 | too small |
| `Other_Projects/0` (HSIP Funded Projects 2018-2023) | 8 | 2025-05-14 | too small |

⚠️ **A YEAR IN A LAYER NAME IS A PROGRAMMING LABEL, NOT A DATA VINTAGE.** The eSTIP layer is
called *"Project Locations 2025"* and its `editingInfo.lastEditDate` is `1692914075822` —
**2023-08-24 21:54:35 UTC**. Layers 1 and 2 carry the *same* edit timestamp to the second, so the
whole service was published once in August 2023 and never touched again. Reading the name and
skipping `editingInfo` would have recorded New Mexico as having a current statewide STIP source.
This is the Worcester / Syracuse / KCMO stall class, and the discriminator is one field of a
request already being made.

### The surface measurement, and why the honest number is 5

Following the rule established in the North Dakota pass — *measure the surface on the rows you
would actually publish* — all three layers' geometries were pulled at `outSR=4326` and tested
against all 158 modelled NM ZIP centroids at `spatial_zip_radius_mi: 3`:

| set | newly-lit dark NM pages |
|---|---|
| all three layers (82 records, 128 vertices) | **19** |
| **HSIP only** — dropping the 2023-stalled eSTIP (38 points) | **5** |

**14 of the 19 came from the stalled layer.** The publishable remainder is **38 records of
completed 2018-2023 highway-safety work lighting 5 pages** — not worth two registry entries, two
test files, a deploy and a rollout.

`Roadway_Projects` is otherwise a clean little layer (`ProjectName`, `Agency`, `County`, `Amount`,
`Type`, `DateAwarded`, `Description`, `CN`; point geometry; wkid 26913 so `outSR` is required, as
with Colorado and Tennessee). `DateAwarded` is a STRING year (`"2018"`), so `recency_days` could
not apply anyway — the Anaheim/Frisco string-date precedent.

**New Mexico therefore stays at 24 of 158.** Its 134 dark pages remain honest EPA facilities-floor
pages. Not probed this pass: Albuquerque / Bernalillo, Santa Fe, Las Cruces / Doña Ana city
permit portals — the county-level tier, which is where NM's remaining upside is.

### The pattern across ND and NM, stated once

Both states had a project layer that measured well at first look and collapsed under the second
question. ND: 45 pages → **7**, once the 85% of applications that were DECLINED were excluded.
NM: 19 pages → **5**, once the layer stalled since 2023 was excluded. **The first number is the
dataset's size; only the second is what a resident would see.** Neither state was wired, and in
both cases the layer-wide figure would have justified a wire that the honest figure does not.

## MAINE PRE-LAUNCH (2026-10-20) — the MaineDOT layer is frozen; stale forecasts windowed

Audit of the 273 existing Maine ZIP pages (10 counties); full record in
`docs/maine-prelaunch-audit-2026-10-20.md`.

- **`maine-dot-public-projects` + `-lines` — FROZEN, `recency_days: 365` added** on
  `conbegin_forecast` (same rule as Denton #2094). Phase counts are identical to the August wire
  receipts and the newest actual date on the layer is 2025-05-28, so MaineDOT has stopped moving
  projects between phases. 301 of the 512 projects shown as Proposed had a forecast start already
  past (181 by over a year). Live test of the exact clause: points 501 -> 390, lines 363 -> 179.
  51 Maine pages go to 0 development records (CORE GUARD 2 holds each about a week); 38 of them
  drop to noindex on the development surface.

## TEXAS PRE-LAUNCH (2026-10-20) — one frozen source windowed, one dead source retired

Audit of the 668 existing Texas ZIP pages (22 counties); full record in
`docs/texas-prelaunch-audit-2026-10-20.md`.

- **`denton-county-dev-permits` — FROZEN, `recency_days: 365` added** (same rule as
  `slc-planning-petitions`, #2089). pg_net 9272: max(DateReceiv) = 2023-06-09 over 56,500 rows,
  unchanged since July. Production carried 26,718 rows from it on 28 Denton pages, 26,483 drawn
  on Map 1 as **Approved** (filed 2018-2023), i.e. presented as current approvals. With the
  window it emits 0 until the county publishes a filing again. Every affected page keeps other
  development sources (Denton city, Frisco, TxDOT), so the shrink guard accepts the write.
- **`round-rock-large-development-projects` — RETIRED (entry removed).** The layer now answers
  `499 Token Required` (pg_net 9357, 9362). Every refresh of its 6 Williamson pages (78626, 78634,
  78641, 78664, 78665, 78681) logged `fetch failed: ArcGIS error: Token Required`,
  `blocked_update: true` (`dev_refresh_source_failures`), so CORE GUARD 1 froze **everything** on
  those pages (Austin, TxDOT and the rest) since 2026-09-29/30 while every other Williamson page
  stayed current. Removing the entry makes the source "no longer reported", which the collector's
  retired-source path accepts as an explained reduction.
  - **Candidate replacement, not wired:** the city's org now publishes
    `Current_Developments_View/FeatureServer/2` ("Permits and Projects", polygon, 130 rows; coded
    STATUS Planned / Under Review / Under Construction; PROJ_TYPE SDP/SIP/SSP/ZON/PUD;
    GENERAL_USE RES/NON-RES/MIX). It has **no date column**, so currency cannot be proven from it;
    wiring it needs its own pass.

## TEXAS PRE-LAUNCH RULINGS (2026-10-20, founder) — Austin permits ON, Round Rock HELD, Denton city on Map 1

- **`austin-issued-construction-permits` — ON for ZIP pages, strictly filtered.** `zip_mode: false` removed;
  `extra_where` = `permit_type_desc = 'Building Permit' AND work_class IN ('New', 'Addition', 'Demolition')
  AND latitude IS NOT NULL AND longitude IS NOT NULL`; `lat`/`lng` mapped to `latitude`/`longitude`, so every
  kept row is placed by the publisher's own point and nothing is geocoded. Last 365 days (pg_net, the
  connector's window): New 2,869 (985 with coordinates), Addition 16 (9), Demolition 692 (579). Excluded at
  source: Repair 2,691, Remodel 2,076, Addition and Remodel 892, Interior Demo Non-Structural 188, Shell 31,
  Relocation 6, and every Electrical / Plumbing / Mechanical / Driveway permit. The exact clause was run live
  for 78704: 177 rows, statuses Active / Final / Expired, all already mapped.
  - `Addition and Remodel` (791 with coordinates) is a separate work_class and is NOT included: the ruling
    named "Addition". Including it is a one-word change if wanted.
  - Rights: cleared by R7 (2026-10-04) for the ZIP pages; `report-rights.json` is unchanged (246 sources).
- **Map 1 classification** (`docs/n5-tx-sources-classified-2026-10-20.sql`, applied 2026-10-20 as migration
  `n5_tx_sources_classified_20261020`): a source with no `geo.n5_accepted_source` row is frozen UNCLASSIFIED
  and Map 1 draws none of its records. 12 ZIP-mode sources had no row, 11 of them Texas.
  - `austin-issued-construction-permits` -> PROVEN (publisher points only).
  - `denton-city-projects-*` (7 layers) -> RECOVERY: 127 keys on 15 Denton pages had **0** Map 1 members
    (control `denton-county-dev-permits`, same pages: 20,422 of 20,422). The layers are polygons on
    maps.cityofdenton.com with identity `Project_ID` (basis `source_id:case_number`), the shape of
    fort-worth-zoning-cases and dallas-specific-use-permits, which are RECOVERY.
  - Not changed: harris-county-permits, harris-county-plats, houston-plat-applications,
    san-antonio-prelim-plan-review (no records on any page today) and baltimore-city-housing-permits
    (Maryland, 258 keys, 0 members; outside this Texas scope).
  - Takes effect with the next N5 generation; the ACTIVE `n5-national-2026-10-20` is unchanged.
- **Round Rock `Current_Developments_View/2` — HELD (ruling).** Probed 2026-10-20 for a date to unlock it:
  - The layer declares editor tracking (`CreationDate` / `EditDate`, last data edit 2026-09-10), but the public
    view withholds both fields: asking for them returns `PROJ_NAME` only. No relationship, no related table.
  - `CASE_ID` encodes a year (`SDP2301-0003` = 2023-01, `SDP26-00021` = 2026) on most rows, but some read
    `TBD` or carry two IDs; a filing date derived from an ID pattern would be inferred, not published.
  - `TRAKiTPermits_FinalData_v2` (same org) is a fee-payment extract last edited 2022-08-10: no join source.
  - `Public_Notices_Public_View/1` (same org) is CURRENT (941 notices, last edit 2026-10-14; City Council,
    Planning and Zoning Commission, Zoning Board of Adjustments; `Meeting_Date_Converted`, `Posted_Date_Converted`,
    `Doc_Share_URL`) but carries no case-ID field, so it cannot date the projects. It is a lead for Round Rock's
    GOVERNMENT tile (ingest), not for this layer.
  - Unlock path: the city exposing `CreationDate`/`EditDate` (or a filed date) in the public view.

---

## OREGON EXPANSION (2026-11-01, #2487) — five city sources, three rejections, and why Portland pages go stale

**Wired** (all probed live through `pg_net`; founder cleared all five for reports, R7 250 → 255):
`tigard-or-active-building-permits` + `tigard-or-active-planning-cases` (Tigard's own EnerGov-backed MapServer,
per-record links) · `beaverton-or-site-development-permits` (SDCOMM + SDSUB only) ·
`portland-neighborhood-contact-applications` (Portland layer 1298, pre-application notices) ·
`eugene-or-current-capital-projects` (Lane County's first local source). N5 rows applied
(`docs/n5-oregon-sources-classified-2026-11-01.sql`). Pre-snapshot estimate, same definitions as the baseline
(control: the estimator reproduces the served local count, 53 = 53): ZIPs with Map 1 development 97 → 104,
with local permit sources 53 → 66; dark → lit 97006, 97007, 97008, 97208, 97225, 97404, 97405. Confirm on the
first N5 generation opened after 2026-11-01 18:15Z.

**Rejected, with receipts — do not re-probe:**
- **Lane County** `lcmaps.lanecounty.org/.../Permits/PermitsWithMilestones/MapServer/0`: rich Accela schema
  (ACADeepLinkUrl, milestones), but `returnCountOnly` = 0 and `OBJECTID>0` returns no features. Published, empty.
- **Mid-Willamette Valley COG** `Permits_online/PermitsSince1998`: residential units by YEAR (max `Year` 2025-01-01,
  i.e. data through 2024); year-granular and stale.
- **Gresham** `DevelopmentMap`: 45 points, last edited 2017, no dates.
- **Beaverton** `SD_Permits_Data` FRUT / COBUT / ST / STSK / OAB / SDGA rows: right-of-way, utility and grading
  workflow; `Project_Phase_Name` is often a private person's name. Only SDCOMM/SDSUB are read.
- **Salem** `Land_Use_Applications` (fresh, 2026-11-01): not wired yet. `CASENUMBER` is null on new cases and
  `DESC_DISPLAY` is comma-joined multi-values, so a type_map needs its own enumeration. Salem ZIPs are already lit.

**Why Portland pages go stale (P0, measured):** portlandmaps.com resets connections when several of our refreshes
ask at once. On 2026-10-31 15:52–16:30Z it reset 13 Portland ZIPs in one burst; the write guard kept their cached
records (correct), and the 53 h rotation had not revisited them. Re-firing them on 2026-11-01: 8 ZIPs at once →
3 reset; 4 at once → 1–3 reset; 2 at once → 0. Since #2487 each Portland-area ZIP makes TWO requests to that host
(layers 89 and 1298). A per-host concurrency limit in the engine is the durable fix; until then re-fire Portland
ZIPs at most 2–4 at a time. Separately, layer 89's own newest `ISSUEDATE` is 2026-10-01: the city has not
published newer residential permits, which is not an ingest fault.

## SOURCE REPLACEMENTS AFTER A NATIONAL STUCK-PAGE AUDIT (2026-11-05)

**Why:** 690 of 12,744 ZIP development reports were more than 7 days old and 74 more than 30, all retried in the last
72 h. The refresh refuses to replace stored records with nothing when a source fails, so one dead source froze each
whole page. Blocked pages per source (`dev_refresh_source_failures`, last 72 h, pages >7 days old):
caltrans-sb1-projects 483 · fairfax-recent-building-permits 64 · kcmo-building-permits 49 ·
fairfax-active-site-construction 47 · sd-stip-structures 26 · chattanooga-permits-archive 26 ·
huntsville-building-permits 25. All probes below via pg_net, 2026-11-05.

| source | old answer | replacement | evidence |
|---|---|---|---|
| caltrans-sb1-projects | `SB1/BuildingCA_Projects` → 499 Token Required | Caltrans ArcGIS Online org `8CpMUd3fdw6aXef7` (owner DRISI.SB1), `Infrastructure_Project_Point_Prod/FeatureServer/0` | same fields (ProjectTitle, ProjectStatus, Category, CityName, ProjectID), multipoint, last edit 2026-10; ProjectStatus Completed 15,965 · In Progress 7,814 · Planned 3,840 · To be announced 4,401 (excluded by the existing `extra_where`) |
| kcmo-building-permits | `All_BuildingPermits_2020_to_2025` → Token Required | same org, `Building_Permits_2020__to_2025_Q3/FeatureServer/0` | identical `USER_*` schema, 101,622 rows, newest `USER_Issue_Date` 2025-06-30 (a snapshot, as before) |
| chattanooga-permits-archive | `.../FeatureServer/0` → Invalid URL | same service, layer **25** `z_permits_Chatt` | same fields, 44,289 rows |
| sd-stip-structures | layer 0 → Layer not found | layer **10** "Local Structure Projects" | SDDOT renumbered the service; layer 0 "Structures" is gone and its 25 stored PCNs are in no current layer; layer 10 has 23 PCNs, 0 shared with wired layers 1,2,3,4,6,9 |
| fairfax-active-site-construction | `LDS/DevelopmentTracker/FeatureServer/1` → Token Required (also the county's public proxy: 403) | `LDS/PLUSApprovedSiteRecords/FeatureServer/0` | same Accela field names incl. per-record `LINK_URL`; 132k records, newest approval 2026-11-04; polygon (centroid). It holds every approved record, not only active ones, so `recency_days: 730` on `SUBMITTED_DATE`: 1,104 records of the kept plan types in that window (Approved 584 · Revised 245 · Closed 206 · Pending Customer 66 unmapped, fail closed) |

| fairfax-recent-building-permits | `LDS/DevelopmentTracker/FeatureServer/4` → Token Required | `gisint1/rest/services/PLUS/PLUSGISRecords/FeatureServer/8` "PLUS Building Records" (lead from the founder) | 675,588 rows, newest issue 2026-11-05, per-record `LINK_URL`, parcel polygons; no status, name or address column, so title = APPTYPEALIAS, status_const Issued → approved, file_date ISSUEDATE; the four kept types (Residential/Commercial New, Addition/Alteration) total 9,463 in 365 days vs 11,325 in the old layer. Fairfax PLUS is down 2026-11-05 17:00 – 11-09 07:00 ET (Accela move): a failure then is not a removal |

**Not replaced:** huntsville-building-permits (the server fails at the
connection, HTTP/2 framing error from pg_net and "error sending request" from the engine; same URL, so pages recover
when it answers).

**Follow-up, same day (after deploy, live refreshes of one stuck page per source):** Fairfax 20109 24 permits ·
Chattanooga 37302 44 · Caltrans 90265 10 · Huntsville 35613 still failing, its 132 records carried forward ·
sd-stip-structures failed with "Failed to execute query" because the entry's `out_fields` named `HwyNbr`, which layer 10
does not have (it has `RouteNbr`); removed (pg_net 24497 without it returns rows, 24498 with it returns the same error).
**kcmo-building-permits answers but has nothing to show:** its `recency_days` is 365 and the city's layer ends at
2025-06-30, so ZIP 64101 now drops its old Kansas City permits. Kansas City publishes no current public permit layer
found so far.

**Kansas City replaced, same day (founder lead):** the city publishes **City Issued Permits** on its Socrata portal
(`data.kcmo.org` `w8jz-wjgn`, attribution "City of Kansas City, Missouri", provenance official). `kcmo-building-permits`
now reads it. Measured through pg_net (requests 24526–24534, 24544–24547, 24594–24595):
- 42,661 permits issued 2025-11-05..2026-11-05, newest 2026-11-02. The dataset carries bad future dates (up to 3036),
  so freshness was read inside a bounded window, never as an unbounded max.
- Kept: `permit_type` starting `CPPU - Building` or `CPPU - Demolition` (the old entry's scope: new construction,
  demolition, additions/alterations/repairs), pushed down as `extra_where` so a new subtype arrives as unclassified
  instead of being dropped. 4,108 in the window, newest 2026-10-30, 4,108 with both address lines, 1,064 with a project name.
- No coordinates. Each permit is placed by geocoding its own street address (`geocode_assemble`, fenced on the
  filed ZIP and distance). The ZIP is only in `main_address_line2` ("Kansas City, MO 64156"), so the connector gained
  `zip_text_suffix` (socrata.ts): `(upper(col) like '% <zip>' OR upper(col) like '% <zip>-%')`. The exact clause
  returns 9 permits for 64101 and 306 for 64155, equal to a group-by of the same window.
- 13 status values in the window, all mapped; no per-record public link, so `record_url_precision` is dataset.
- Map 1 treatment stays PROVEN (`geo.n5_accepted_source`), so the next generation draws the fenced points.
- Test: `test/socrata-zip-text-suffix.test.ts` (live rows, mutation-checked).

**Fairfax building permits, coverage check (same day).** The 24 records on 20109 all come from
`fairfax-recent-building-permits`, i.e. PLUSGISRecords layer 8 (building records), not the site-records layer.
The change history (`dev_change_project`) holds the old layer's 4,120 permit IDs, last seen 2026-08-27; 3,527 were filed on
or after 2025-11-06. A random sample of 180 of those, looked up by RECORDID on layer 8 (pg_net 24605–24607):
**180 of 180 found, one row each** (no duplicates from parcel polygons). On 20109 itself: all 10 old in-window permits are
on the new page, plus 14 the old page never had (mostly issued after 2026-08-27; a few filed before the window and issued
inside it, since the old layer dated by filing and layer 8 dates by issue). The county's PLUS downtime runs 2026-11-05 to
11-09; a failure in that window is not a permanent access change.

## SOURCE FIXES, 2026-11-06 (Austin, MoDOT; FDOT and Huntsville measured, not changed)

- **austin-issued-construction-permits**: failing on every ZIP since 2026-10-21 with HTTP 400. Replaying the
  connector's own URL returned `Type mismatch for upper, is number`: `original_zip` became a number column. Set
  `zip_numeric: true`; the same filters with `original_zip=78747` return 6 rows, newest applieddate 2026-08-20 (pg_net 30644/30645).
- **modot-stip-locations-accepted**: `DRAFT_STIP_Locations` was removed from MoDOT's ArcGIS Online org (layer answers
  "Invalid URL", failing since 2026-11-06 15:30Z). MoDOT's own public STIP map reads
  `mapping.modot.org/arcgis/rest/services/BusinessInt/STIP/MapServer/0`: 3,533 features, SFY 2027-2031, fields JOB_NO,
  SFY, DESCRIPTION, ROUTE, BEGIN_COUNTY_NAME, ESTIMATED_COST. 54 of a random 60 previously stored job numbers are present.
  No status column, so `status_const` "Programmed in STIP 2027-2031" (approved bucket). Not used: the org's STIP_26_30 /
  MapSTIP (2026-2030 program, status is an undocumented integer code) and `mapping.modot.mo.gov` TMS_SIMS_STIP (Token Required).
- **fdot-active-construction-projects**: not changed. `gis.fdot.gov` answered 502 (Azure Application Gateway) to the layer,
  its metadata and a count on 2026-11-06 17:49Z; every FDOT web map found on ArcGIS Online reads the same server, and the only
  other copy is a 2019 WFS. Its stored records are carried forward while it fails.
- **huntsville-building-permits**: the server is alive; HTTP/2 is what breaks. pg_net gets "Stream error in the HTTP/2
  framing layer" and the engine "error sending request", while a GitHub runner's HTTP/1.1 request (homesignal-ingest
  recon-fetch run 42265451897) returns count 19,015 and a newest issue date of 2026-10-17. The arcgis connector gains
  `http1_only` (sources/http1.ts: `Deno.createHttpClient({ http2: false })`); if the runtime cannot make that client the
  fetch fails with "http1_only: ..." rather than using HTTP/2. Test: `test/arcgis-http1-only.test.ts`.
  - **Corrected after the deploy, 2026-11-06 18:25Z: HTTP/2 was not the cause.** With `http1_only` live (deploy run
    42270013209), the engine made the HTTP/1.1 client and still failed on 35801 and 35806: "Connection reset by peer"
    from 204.29.185.113:443 (pg_net 30910, 30913). The server drops connections from Supabase's network whatever the
    protocol, while a GitHub runner is answered. Not worked around. Its stored records are carried forward while it fails.
    `http1_only` stays on the entry; it is harmless and the reason it fails is now the server's own reset.

## TILLAMOOK COUNTY LAND-USE CASES (county_cases connector, 2026-11-16)

`sources/county-cases.ts`, registry key `county_cases`, entry `tillamook-county-land-use-cases`. The county publishes planning cases only as an
HTML index (`/1098/Land-Use-Applications`) and case pages; it has no case-level GIS layer. A case is pinned ONLY by joining the township / range /
section / tax lots its own request text names to the county's public Taxlots FeatureServer (`MapTaxlot`, e.g. `5S1124AB01300`).
- **Every named lot must resolve** (`min_found_share` 1) and the parcels must lie within 1.5 km of each other; otherwise the case is quarantined and
  has no pin. A partial match is never a verified footprint. Real receipt 2026-11-16: the campground (851-26-000190-PLNG) resolves to one 65.4-acre
  parcel `5S11130000202`; Sahhali South (851-25-000549/000548-PLNG) names 13 lots in 5S1124AB, of which 3 were confirmed by hand.
- **The pin is a parcel centroid** (`location_basis: parcel_centroid`, `location_approx: true`), not a construction site.
- **Status is the county's own word.** Only hearing-stage statuses map to `proposed`. "Appeal Period" and other post-decision words are excluded
  because they do not say which decision was made. The case page's "Status Update" text is kept verbatim (`status_history`).
- **Significance** is `significant_if` minus `routine_if` (partitions, resource zone exceptions, variances, lot-line, accessory, single dwellings).
  Cases that share a tax lot are ONE project and one marker (`related_cases`).
- **ZIP scope** is the canonical polygon (`zip_scope_members`), never the neighbourhood name.
- **Terms checked 2026-11-16.** The Taxlots service is public, query-only, with no license or copyright text. The county's GIS Data Access page says
  GIS information is available for free public access over the internet and is also SOLD for commercial purposes (tax lot shapefile $1,500, ORS 190.050);
  its map disclaimer says the data is for context only and may not reflect the latest information. No written prohibition on commercial use of the
  service was found. The connector reads only the lot key and centroid for the few lots a case names (no owner or mailing fields, no bulk copy).
  robots.txt: the `*` group sets Crawl-delay 10 and does not disallow the case pages, so requests to the county host are spaced 10 s apart.

## BOULDER COUNTY ACCELA APPLICATIONS (2026-11-19) — `boulder-county-accela-applications` prepared (NOT deployed)

Boulder County's own ArcGIS Server, `PLANNING/OP_Accela_Point` MapServer layer 0 (point, WGS84): 277,404 rows, newest ApplicationDate 2026-11,
Planning 81,301 + Building 146,438 rows. **UNINCORPORATED Boulder County only. It is not a municipal feed** for Longmont, Lafayette, Louisville,
Superior, Broomfield or the City of Boulder, and the registry label says so. Whether the layer holds any municipal-jurisdiction rows is unverified
(sampled rows were unincorporated addresses).
- **Scope:** a 28-value `DocketType` whitelist (new residences and commercial buildings, additions, ADUs, deconstruction, site-plan, special-use,
  subdivision, variance, floodplain and grading cases, small-cell wireless). Roofing, mechanical, electrical, plumbing and window permits are out.
- **Vocabulary:** `DocketType` and `ApplicationStatus` are verbatim live groupBy output (pg_net, Planning + Building rows since 2025-11-19). 71 statuses
  are bucketed; those whose meaning the county does not state (Mapped, Final Balance Due, Post Approval, Transfer to Building) are `exclude`.
- **Record link:** `Link` (Accela CapDetail) per record; planning cases also carry `DocketLink`. Not HTTP-fetched.
- **Not yet done:** a dry run through the deployed engine; the county's terms of use / copyright text for the service (the read was not completed); an
  Accela-portal check of the status meanings. Test: `test/boulder-county-accela-connector.test.mjs` (real captured rows in `fixtures/boulder-county/`).

**Other Colorado sources probed 2026-11-19 (none wired):**
- **CDOT:** `dtdapps.coloradodot.info` answered HTTP 522 from Postgres (pg_net); an ArcGIS Hub search found no CDOT project layer. Needs a runner probe.
- **Louisville:** `Planning/Current_Case_Tracking` (26 cases) is stale, newest hearing 2018. `Energov/Energov_View` is address points only.
- **Lafayette:** the city's ArcGIS org lists no permit or planning layer. **Superior:** only zoning and future-land-use layers (Willdan org).
- **Longmont, Broomfield:** no official permit layer found in a Hub search; the guessed GIS hosts did not resolve or timed out. Needs a rendered-portal probe.

### Boulder County Accela: dry run, report path and the 365-day window (2026-11-19)
- **Dry run:** the connector's own query for the ZIP 80501 envelope (pg_net against the live layer, 9-docket subset) returned 7 features, every one with a geometry and a per-record `Link`; newest ApplicationDate 2026-09-21; the dockets and statuses in the sample all map. Source terms: the service publishes an empty `copyrightText`, no written restriction was found on the service; the county's GIS disclaimer page was not read.
- **Path to the Development Activity Report:** registry entry → `get-address-report` ZIP refresh (needs a deploy) → `development_reports.sites` → `app_refresh_zip` → `app_projects` (`registry_id`, `record_url` becomes `source_ref`, both required by the report) → N5 generation (daily) → `n5_projects_within_radius` → report. The generated publisher file was stale and is regenerated here, or the report would print no agency for this source.
- **Window finding:** the report keeps an approved or proposed record of any age, but acquisition keeps `ApplicationDate` within 365 days. Measured on the live layer: 364 `New Residence` applications older than a year still read "Permit Issued", and 5,337 whitelisted applications older than a year sit in a proposed- or approved-type status (many are old approvals that are not active). The window needs a founder decision before deploy.
- **Longmont (city's own server):** `pwnrmaps.ci.longmont.co.us/arcgis_public/rest/services/PLANNING/Planning_Map_2025/FeatureServer/10` "Active Developments", 212 polygons, last edited 2026-11-13. Statuses are opaque codes (A, DR, PH, R, UC, W) with no published legend found; `Submittal_Date` is a string; `Website_URL` is mostly null. Not wired until the city's legend is verified.
- **CDOT `open_data_sde` layers 24 (18,625 lines) and 25 (1,315 points):** reachable and standard ArcGIS, but 1,289 of 1,315 points have a blank `SAPPROJECTSTATUS` (the rest "X"), no per-record link, and only edit dates. A lifecycle would have to come from the `CURR_STIP` flag (the KDOT STIP precedent). Not wired; needs a ruling.
- **Louisville:** the "current developments" page links an ArcGIS Experience titled "Louisville Timeline", not an application layer. **Broomfield:** the Planning page links a Google My Map and a Bang-the-Table-style hub, no data service. **Lafayette:** the portal page links only to permit forms. **Superior:** the page answers HTTP 403 to automated requests (not worked around).

### Boulder County Accela: status-based window, rights, and sibling findings (2026-11-19)
- **Window (founder decision, 2026-11-19):** `recency_expr` keeps applications from the last 365 days OR older ones (back to 2021-01-01) whose status is still open or pending (under review, incomplete, public review, BOCC hearing, issued/approved). Withdrawn, void, denied, held, expired and superseded statuses are excluded by `status_to_bucket`. An old "Permit Issued" is Approved, never read as construction under way. The report's 90-day change rule is unchanged.
- **Rights:** Boulder County's Open Data Terms of Use allow copying and adapting with attribution and disclaim warranty; the Map Disclaimer is an accuracy disclaimer. Neither forbids commercial or automated use. Under the national source policy no approval is needed; the dataset is labelled "Boulder County, Colorado (unincorporated areas only; not municipal)".
- **Longmont Active Development Log (layer 10, not yet wired):** the layer's coded-value domain gives DR Development Review, NM Neighborhood Meeting, PH Public Hearing, A Approved, UC Under Construction, W Withdrawn, D Denial, R Resubmittal. Polygon geometry, string `Submittal_Date`; integration is next.
- **CDOT STIP layers 24/25 (not wired):** the meaning of `CURR_STIP` is not documented (no domain, blank descriptions, values only "X" or blank) and the line dataset is listed CC BY-SA 4.0. Not wired until CDOT states the field meaning.

### Update 2026-11-19 (later): no date floor, POST proof, attribution, Longmont wired
- **Boulder County window:** the fixed 2021-01-01 floor is removed. `recency_expr` is "filed in the last 365 days OR status is open/pending"; acquisition is bounded by the ZIP envelope, the verified status list and 1,000-row pagination. The 28-docket query is sent by the connector as a form POST (`arcgis.ts` switches past 1,900 characters); `test/boulder-county-accela-connector.test.mjs` asserts the POST body carries all 28 dockets and the window. The earlier GET failure was only the probe's, not the connector's.
- **Attribution and terms applicability:** `source-attribution.json` + `docs/corporate-output-boulder-county-accela-2026-11-19.md`.
- **Longmont `longmont-active-development` (layer 10):** wired. Codes from the layer's domain: DR/NM/PH/R proposed, A/UC approved, W/D excluded; polygon centroid pins; `Website_URL` is empty on all 212 rows, so the link is the City's Active Development Map page at dataset precision. Test: `test/longmont-active-development-connector.test.mjs`.
- **CDOT:** held (CURR_STIP undefined; CC BY-SA 4.0 ShareAlike unresolved).
- **EPA retrieval failures:** handed to homesignal-ingest#1148.
- **Verification status:** offline (shipped connector, fixtures, registry tests). Production verification needs the `get-address-report` deploy, a ZIP refresh and the next N5 generation; not done, and not deployed.

### City of Boulder permits are a city source, not county coverage (2026-11-19)
- **What changed:** `boulder-construction-permits` now carries a registry `scope_note`, generated into `source-publishers.generated.json` and into every report's coverage note (`coverage.source_scope_notes`, printed by the report view as "Source scope"). The wording is: "This source contains City of Boulder permits only. It does not establish permit coverage for Lafayette, Louisville, Superior, or unincorporated Boulder County. Coverage for those areas, if available, depends on separate sources."
- **What did not change:** the `{CO, Boulder}` coverage gate, the `OriginalZip` ZIP filter, the `jurisdiction` label, routing, adapters and stored records. The statement is not a limitation and does not change a report's coverage state.
- **When it shows:** for any report where the source listed a record, where the spatial read found one of its keys, or where its declared county covers the subject's verified county. So a Lafayette or Louisville ZIP page reads it even though the Boulder source listed nothing there.
- **`docs/decision-evidence-coverage-2026-09-20.json`:** a dated measurement artifact. It records `jurisdiction: "City of Boulder"` and `counties: 1` (the entry's declared county gate), makes no countywide claim, and is deliberately not rewritten. `counties: 1` means one declared county, not countywide permit coverage.
- **Verification level:** local and fixture-based (`test/boulder-permit-scope-note.test.mjs`: shipped engine + shipped view on synthetic inputs for a Boulder ZIP 80302 and a Lafayette ZIP 80026, plus Denver and no-county controls). Live permit extraction, freshness, the deployed engine and production routing are NOT verified. Takes effect only after `get-address-report` is deployed; it must be deployed and confirmed before any BOLO ZIP refresh.

### Coverage limits of the Boulder County and Longmont sources (2026-11-19)
- **Boulder County Accela** covers UNINCORPORATED Boulder County only. It is not municipal coverage for the City of Boulder, Longmont, Lafayette, Louisville, Superior or Broomfield. The registry's county scope ("CO / Boulder") lets the connector run for a ZIP; it does not establish verified countywide permit coverage.
- **Longmont Active Development** covers the City of Longmont's municipal jurisdiction, which spans Boulder and Weld counties (hence both county scopes). Its link is the City's Active Development Map page, labelled dataset-level; no per-record link exists.
- **Limitation:** the existing scope mechanism is the county gate plus the ZIP envelope (`spatial_zip_radius_mi`). ZIP boundaries are not municipal jurisdiction boundaries, so a record is shown only where it has its own pin, and neither source proves coverage of a whole ZIP or city. Authoritative jurisdiction-boundary verification is assigned to Phase 2 of the coverage-policy session.
- **Classification:** both are `local_permit_planning`. `source_class` is deferred to the Phase 1 coverage-policy PR; no new registry field is added here.
- **Post-merge sequence (needs founder approval at each production step):** (1) merge #3052; (2) deploy `get-address-report` (`deploy-edge-functions.yml`, main); (3) refresh the BOLO ZIPs 80301-80305, 80310, 80501, 80503, 80504, 80026, 80027, 80020, 80021, 80023, 80516 through the rolling refresh or a targeted dispatch; (4) let the daily N5 generation complete (`n5_map1_build` healthy, new generation ACTIVE); (5) in real Development Activity Reports, verify Boulder County records (per-record `boco.org` Accela links, unincorporated label, attribution) and Longmont records (dataset-level link, stage words DR/PH/R proposed, A/UC approved), geographic scope and coverage disclosures.

### Boulder County Accela: one rolling 365-day window, no status exception (2026-11-20, founder decision)
- **Supersedes** the "status-based window" described in the 2026-11-19 sections above. Those sections are left as the dated record.
- **Rule:** every Boulder County record is read only when `ApplicationDate` is within the last 365 days (`recency_days: 365` and the engine's default `ApplicationDate >= DATE '{cutoff}'`, cutoff = now - 365 x 86,400,000 ms, UTC date). There is no status-based exception and no fixed historical date. The registry's `recency_expr` was removed.
- **What the rule history was:** the first commits used the 365-day window alone. A later commit added a fixed `2021-01-01` floor (never an established rule; the founder called it unauthorized). The next removed the floor but let a status list bypass the date window entirely, which admitted approved and final decisions of any age (measured in the stored rows for 80301-80305, 80501 and 80503: 5,435 approved rows older than 365 days against 164 recent).
- **Older applications are excluded from this current-activity report, including those with pending statuses. They are not declared inactive or completed.** There is no historical section.
- **Disclosure** (registry `scope_note`, printed by the report as "Source scope"): "Boulder County records shown are applications filed within the last 365 days. Older applications are excluded, including those with pending statuses, so this report is not a complete inventory of ongoing projects. County record statuses do not confirm that construction is underway." Geographic coverage wording is separate and unchanged (the jurisdiction label and the City of Boulder scope note).
- **Stored rows are not changed by this edit.** Rows already saved from the earlier rule stay in `development_reports` / `app_projects` until their ZIP is refreshed under the new rule. Any removal of stored rows, refresh or generation is a separate, founder-approved production step and is not part of this change.
- Tests: `test/boulder-county-accela-connector.test.mjs`, `test/boulder-permit-scope-note.test.mjs`.

## SUBSCRIBER-ZIP PERMIT SOURCE AUDIT (2026-12-03)

Scope: subscriber ZIPs with no working local permit feed. Probed from a GitHub runner (the sandbox has no egress); GET only, no logins.
Wired: **96740 Kailua-Kona (Hawaiʻi County)**, two ArcGIS entries. Nothing else qualified. The source ledger
(`docs/source-ledger/`) is frozen at the 2026-11-19 snapshot, so these findings live here, not in the ledger.

| ZIP | Source | Result |
|---|---|---|
| 96740 | `hawaii-county-special-permits` (Special_Permits FeatureServer/25), `hawaii-county-final-subdivisions` (Final_Subdivisions FeatureServer/10) | WIRED. Connector dry-run on a runner for 96740 (5 mi scope): Special Permits fetched 5 / emitted 5, Final Subdivisions fetched 14 / emitted 14, 0 quarantined, 0 unmapped statuses, 0 missing record links. |
| 07001 | NJ DCA Socrata `w9se-dmra` | ⬆️ SUPERSEDED 2026-12-10: wired as `nj-dca-construction-permits` (block/lot joined to NJOGIS parcels; junk dates are removed by the recency window). Earlier note: not wired, no ZIP or coordinates. |
| 85755 | Pima Development Permits layer / perm_all; Tucson feeds | Not wired: no qualifying records for the ZIP in the window; the ZIP's pinned centre sits at the ZIP edge, so the Tucson 3 mi scope reaches little of it. |
| 46124 | Johnson County IN portals (jcmaps.org, Edinburgh planning page) | Not wired: jcmaps.org unreachable from the runner; no ZIP-matching layer found. |
| 55024 | Dakota County / MN Geospatial Commons, Farmington ePermits | No automatable source (permit search needs a login; not bypassed). |
| 48854 | Mason / Ingham | No automatable source found. |

Caveats on the 96740 entries (unverified or inferred):
- `file_date_kind: "hearing"` for Special Permits is inferred from sibling layers naming the date HEARING_DA; the connector ignores `file_date_label`.
- Special Permit dates are M/D/YYYY text, so the window is applied by PERMIT_NO year prefix (`>= 2025000000`); 85 of 136 in-ZIP rows have unparseable dates and stay dateless.
- Special Permits type is free text (unclassified); Final Subdivisions has an opaque id as title and the generic Development type. No license is stated on either item.

## COLORADO CHIP-COVERAGE PASS (2026-12-03, session 36 follow-up)

Branch `claude/gifted-mccarthy-030wqb`. Registry-only change; no deploy, no production write. Scorecard: `docs/colorado-zip-chip-scorecard-2026-12-03.csv`
(`projected_*` columns are a PROJECTION from live source rows assigned by ZCTA polygon, not a measured serving result).
- **Added (3, none deployed; engine fetch from the edge runtime NOT VERIFIED):** `centennial-active-development-permits` (212 in-window rows),
  `centennial-active-development-plans` (80), `jefferson-county-co-planning-zoning-permits` (607). Receipts are in each entry's `_receipts`.
  Source limits: Centennial = city limits only; Jefferson = unincorporated county only.
- **Probed, not added:** Loveland `High_Value_BPs` (services1.arcgis.com/d4MV7N9xmuHYbLrF, 35 rows, 2023-10-17..2026-10-06, no status field, empty description,
  $1M+ permits only, cadence unverified); Greeley/Evans (published GIS terms, see the leads file); Erie, El Paso County Planning, Arvada (no usable date); El Paso ROW (noise);
  CDOT dtdapps Projects (no status or real dates).
- **Not used (cost/login):** Pikes Peak Regional Building Department tab-delimited permit reports (Premium web account, $19.95/mo) and commercial aggregators (PermitStack, Builty, ContractorRecords). Full lead log: `docs/colorado-source-leads-2026-12-03.md`.
- **No feed found via ArcGIS Online search:** Windsor (only bike/golf-cart/safe-routes layers), Frederick, Larimer County (parcel layers only), school-construction, Colorado DWR.

### COLORADO CHIP-COVERAGE PASS, ROUND 2 (2026-12-03)
- **Added (1, not deployed):** `timnath-development-applications` (25 rows, AppDate dated). `loveland-current-development-activity` was added and then REMOVED 2026-12-04: its own service metadata says "Not for public use outside of the city." Receipts are in each entry's `_receipts`.
- **Jefferson layer terms recorded (2026-12-03):** layer copyrightText empty, service `useLimit` empty, no credit line, no token. The hub's CC BY 4.0 credit request is a courtesy, not a condition.
- **Rejected after a re-look, with reason:**
  - Erie `TOE_Projects_Edit_ViewOnly` (eags.erieco.gov, 61 rows): the only dates are GIS creation and edit timestamps (`creationdate`, `editdate`); `plancommdate` and `bot_date` are null on 61 of 61. 100% undated is the disqualifier (maps-go-live-governance.md, Toledo ruling). Erie `OpenData/11` Residential Development Activity: polygons with no date.
  - El Paso County `PlanningProjectPoints2020Pilot` (463 rows): integer `Year` plus `File_Number` only, no date field. Same class as Toledo `Program_Year`, rejected by precedent.
  - Colorado Springs `PlanDevTracker_PRO` (1,067 rows): no date field; `record_id` carries a 2-digit year (22: 6, 23: 53, 24: 367, 25: 374, 26: 267). An id year is not a date, and the governance doc does not allow approximating dates for an undated source, so no change.
  - Fort Collins `Building_Permits` (2,116 rows): no date field; `B1_PER_ID1` carries the permit year (26: 901, 25: 235, HI: 137). Same decision as Colorado Springs, so no change.
  - Berthoud `Development_Activity_2_view` (48 rows): only Substantial_Completion and warranty dates, null on nearly all rows. Larimer County `LcSubdivisionMajor`: 5,494 historic plats whose dates are GIS update times, not development activity.
  - Johnstown `gis.johnstownco.gov/server` PD and Hosted folders: HTTP 499 Token Required, skipped (login). Windsor: web map holds boundaries and parcels only. Estes Park: no layer found.

### COLORADO CHIP-COVERAGE PASS, ROUND 3 (2026-12-04): Larimer rejected on terms
`larimer.gov/building/activity-reports` publishes monthly issued, applied and certificate-of-occupancy permit PDFs that parse cleanly. Larimer County's legal page (`larimer.gov/bocc/legal`) states: "Re-use, reproduction, or distribution for commercial purposes is prohibited." Registry entries, the `pdf_reports` csv input and its test were removed; recoverable from commit `e6b373f8` only with the county's written permission. Added instead this round: `weld-county-oil-gas-location-assessments`. Rejected with reasons: El Paso EDARP (per-lookup form, no confirmed dates), Colorado Springs Development Tracker/LDRS (no submittal date), Boulder County hub and CivicData (no new ZIPs), Weld Permit Data (no bulk dated table). Scorecards now carry cause `NS` = no usable public source (public data may exist but is undated, restricted, token-gated, or not bulk-accessible) and a `core_chips_backed` column (the 10 chips minus Roads & infrastructure and Civic & public; the 10-chip standard is unchanged).


## PORTLAND COMMERCIAL CONSTRUCTION PERMITS (2026-12-04) — `portland-commercial-construction-permits`

City of Portland BDS, `Public/BDS_Permit_Commercial_Construction/MapServer/15` (portlandmaps.com, ArcGIS). Point layer, 5,123 rows on 2026-12-03, every row `WORK_DESCRIPTION = New Construction`, newest `ISSUED` 2026-11-25. `MaxRecordCount` 4,000: the connector pages by offset (read 5,123 unique rows at 1,000 and at 4,000 per page).
- **Type** is the building occupancy (`TYPE`, 13 values). 12 are mapped; **Utility (1,342 rows) is excluded** at source (`extra_where`): a 30-row sample was trash enclosures, tanks, a monopole and site work, none a dwelling. Assembly maps to Development, which draws as **Other project**.
- **Status:** approved = Issued, Approved to Issue, Under Inspection; operating = Final; proposed = Application, Under Review; excluded = Expired, Abandoned, Admin Hold.
- **Dates:** `ISSUED`, and for a row with no `ISSUED` (457 on 2026-12-03, every one with an `INTAKECOMPLETEDATE`) the intake date, read as a `filed` date (new connector option `file_date_fallback`). Window 730 days, expressed once in `recency_expr`.
- **Case number** is `FOLDERKEY`; the record link is the row's own `PORTLAND_MAPS_URL` (`…/detail/permit/<FOLDERKEY>_did/`, FOLDERKEY in the link on 5,123 of 5,123 rows). **UNVERIFIED:** the portlandmaps.com detail page is a JavaScript shell (the same 26,927-byte page for a real and a made-up id), so it cannot be shown that the link opens the right record.
- **Coverage:** Multnomah and Washington (the layer's own `COUNTY`: Multnomah 5,079, Washington 5, blank 39). Not Clackamas, so 97222 and 97267 (labelled Clackamas) do not run this source; 97267 has no layer point in its bounding box.
- **Known miss, pinned in a test:** a permit the city cancelled can still read `STATUS = Final` (e.g. FOLDERKEY 2454923, "[16-JAN-09] Cancelled by …"); it is emitted as operating.
- **Residential gate (not changed here):** 88% of the in-window Residential-typed rows read UNRESOLVED to the shared gate ("PDOX PS - NEW 31 UNIT APARTMENT BUILDING"), so most would not draw as Residential until a family rule is approved.
- Tests: `test/portland-commercial-construction.test.ts`, `test/portland-commercial-chips.test.mjs`.

## HAWAII COUNTY BUILDING PERMITS EXTRACT (2026-12-04, ZIP 96740)

`hawaii-county-building-permits-extract` (csv, registry 265). The County publishes issued permits only as a monthly xlsx (WebLink folder "Permits Issued", startid 24977, one sub-folder per year, uploaded about the 3rd of the next month). No xlsx connector is added: homesignal-ingest `scripts/hawaii_permits_convert.py` (daily 10:41 UTC) lists the folder, takes the newest file, records its docid and upload date, joins the parent TMK to the County's own parcel layer, collapses unit permits per building, and publishes `email-assets/permits/hawaii-county-building-permits.csv` (the entry's `url`) plus a state object beside it. Name fields are never read. Status: every row is an issued permit, converter writes `Issued`, registry maps it to `approved`. The four trades scopes (Photovoltaic, Electrical Only, Plumbing Only, Solar Water Heater) are dropped at parse by `include_types`. Radius 14 mi because ZIP 96740 reaches about 13 mi from its home point (3 mi = 41% of its permit rows). Rights UNVERIFIED (written request to the County pending); see `docs/source-ledger/registered-since-audit.json`.

## SPOKANE COUNTY PERMIT SPREADSHEET (2026-12-05, subscriber ZIPs in Spokane County WA)

`spokane-county-permits-xls` (csv). Replaces `spokane-county-building-planning-permits` (the utility-hosted ArcGIS layer, retired in `retired-sources.json`: last edited 2025-05-22). The county's own spreadsheet (ArcGIS item 3fcb39ac614d41af9fd22b87af8ff245, `.xls`, daily, CC BY) is converted by a homesignal-ingest runner into `county-permits/spokane/permits.csv` (12-month window by Issued Date, Census batch geocoder, no applicant or owner names, unmatched rows kept with blank coordinates). Types: 108 spellings seen, 59 kept by `include_types`, per `docs/spokane-county-permit-types-2026-12-04.md` and the founder's rulings of 2026-12-05 (Demolition, Grading, Blasting, Solar/Photovoltaic Install and every other grading or land-clearing spelling dropped). Status: 17 spellings, 6 mapped (ISSUED and READY TO ISSUE approved, IN PROCESS proposed, CLOSED and FINALED operating, DENIED denied), 11 excluded. Not live until the bucket exists and the runner has published (bucket SQL `docs/county-permits-bucket.sql` is held).

### COLORADO TERMS REVIEW (2026-12-04)
- **Removed on terms:** `loveland-current-development-activity` (service iteminfo/metadata: "Not for public use outside of the city.") and `weld-county-oil-gas-location-assessments` (Weld County website disclaimer prohibits personal or commercial use of the site's information; reinstating needs written permission).
- **Kept, terms recorded in each entry's `_receipts`:** Jefferson (no commercial bar; all-rights-reserved and accuracy disclaimer), Centennial permits and plans (Website Terms of Use PDF not read), Timnath (disclaimer page HTTP 406, not read).
- **Scorecards recomputed without the two removed sources:** 10-chip standard 270 before, 382 served, 407 projected; core chips 254, 361, 385. Missing chips (served): A 338, B 193, D 83, E 159, F 0, NB 40, NS 245.


## PORTLAND COMMERCIAL DEMOLITION PERMITS (2026-12-04) — `portland-commercial-demolition-permits`
City of Portland BDS, `BDS_Permit_Commercial_Demo/MapServer/15` (point, 2,163 rows). Sibling of the construction entry above, same columns,
same type map, same status map, same 730-day window (ISSUED, else INTAKECOMPLETEDATE as kind `filed`). `WORK_DESCRIPTION` is the single
value "Demolition" on all 2,163 rows, so it leads the title ("Demolition <TYPE> <DESCRIPTION>") and no connector change was needed.
- **Statuses:** Issued, Approved to Issue, Under Inspection -> approved; Final -> operating; Application, Under Review -> proposed; Expired -> excluded.
- **Utility** (228 rows) excluded at source (`TYPE <> 'Utility'`).
- **In window 2026-12-04: 197 rows** (38 dated by the intake fallback). Backing by chip: Commercial 88, Industrial 50, Civic/Public 17, Other project 22.
- **20 Apartments/Condos demolitions are typed Residential and DROPPED by the shared residential gate** (it classes demolition as ROUTINE).
  Founder ruling 2026-12-04: leave them dropped; a demolished apartment building is residential and no other chip would say so.
  No FAMILY_RULES entry was added for this source.
- Terms and record links: same Portland Maps `PORTLAND_MAPS_URL` per-record link as the construction entry.

### Portland commercial permits: Clackamas coverage added (2026-12-07, founder)
Both `portland-commercial-construction-permits` and `portland-commercial-demolition-permits` now declare OR/Clackamas besides Multnomah and Washington.
Why: the City of Portland layers place permits inside ZIP 97222 (Clackamas County), measured 2026-12-07 by testing the layers' own points against the Census ZCTA polygon (1 permit location; 3 construction and 2 demolition records share it). ZIP 97267 holds none (the layers return 0 inside its whole bounding box), so it gains nothing.
Founder rule: any part of a ZIP with Portland permits needs them. The coverage gate now runs these entries for all 24 Clackamas ZIP pages; Map 1 still places a record only by ZCTA polygon membership.

## NEW JERSEY block/lot pass (2026-12-10) — `nj-dca-construction-permits`, platform `block_lot_permits`

Why: ZIP 07001 (Avenel) is a Development-map email subscriber ZIP whose only local source was NJDOT road projects. The
earlier pass rejected the DCA ledger as "no geometry"; the join to the state parcel layer was never tried.

- **Ledger:** `https://data.nj.gov/resource/w9se-dmra.json` (NJ DCA Construction Permit Data; 2,756,725 rows; Public Domain per the dataset page). Columns used: `comu` (municipality code), `block`, `lot`, `permitdate`, `permittypedesc`, `status`, `permitno`, `usegroup(desc)`, `squarefeet`, `constcost`, `certdate`. No address, ZIP, coordinates, owner or applicant column.
- **Parcels:** NJOGIS `Parcels_Composite_NJ_WM/FeatureServer/0` (public ArcGIS layer; `PCL_MUN` + `PCLBLOCK` + `PCLLOT`, polygons). The layer states no licence line; its disclaimer says polygons do not represent legal boundaries.
- **Measured live 2026-12-10:** 60 of 60 newest Woodbridge permits matched a parcel on `comu = PCL_MUN = 1225` + block + lot. 3,259 Woodbridge parcels touch ZIP 07001's boundary; of 5,801 Woodbridge permits since 2025-06-01, **719 fall in 07001** (Alteration 674, Demolition 27, Addition 10, New 8). Newest Woodbridge permit 2026-10-02: the ledger lags about two months.
- **Vocabularies (enumerated, each sums to the row count):** permit type Alteration 2,461,923 / New 115,085 / Demolition 112,836 / Addition 66,881; status P 'Permit' 1,400,255 / C 'Certificate' 1,356,470. Kept New, Addition, Demolition. P -> approved (§7.12a: an issued permit is Approved), C -> operating.
- **Junk dates:** 9,380 rows carry dates from 1113 to 2925; the 540-day window and the today+1 ceiling remove them.
- **How a permit is placed:** the connector asks the parcel layer which municipalities have parcels inside the ZIP's box, reads the in-window New/Addition/Demolition rows for those municipalities, looks each block/lot up, and pins the parcel centroid. A key with no parcel, or several parcels more than 150 m apart (condominium qualifier lots), is quarantined, never placed. Membership in the ZIP is the canonical polygon's verdict (`zip_scope_members`); with no boundary the connector emits nothing. The pin is labelled approximate (`location_basis`).
- **record_url** is the dataset page (dataset precision): the ledger has no per-record page.
- **Not changed:** NJ rows already in the cache stay as they are; records appear as each ZIP refreshes after `get-address-report` is deployed.
- Tests: `test/block-lot-permits.test.ts` (real ledger rows, real parcel answers, the real 07001 polygon; 8 deliberate breaks each caught), plus the coverage-gate pin in `test/zip-scope-members.test.mjs`.
- **First live read, ZIP 07001 (2026-12-10, right after the first deploy): it emitted 0 records and failed closed, which is why the live check exists.** The membership RPC (`zip_scope_members`) refuses more than 1,000 points per call; 701 ledger rows in the ZIP's four municipalities (Woodbridge 368, Linden 221, Rahway 96, Carteret 16) sent several thousand candidate points. Fixed the same day: batches of 900, centroids first, parcel sample points only for permits whose centroid is outside the ZIP. Parcel match rates measured the same day (first 40 rows per municipality): Woodbridge 100%, Rahway 95%, Linden 85%, Carteret 75% (12 of 16). The misses are brand-new lot numbers (for example 21.01, 10.01) that the state parcel layer does not hold yet, so they are correctly quarantined as `no_parcel_for_block_lot`; municipality codes agree between the ledger and the layer.
- **Same-day negative finding, recorded so nobody re-proposes it:** the Pima County rezoning layer (`gisdata.pima.gov` OverlayZoningBase layer 5) intersects ZIP 85755 with 39 polygons but fills `APPL_DATE` on 2 of them (newest 2017-11-03), has `AA_STATUS = ACTIVE` on all 39 and `last_edited_date` no newer than 2024-11-12. It is a zoning base map, not a case tracker. Not wired.

---

## DESCHUTES COUNTY CDD PERMITS — `deschutes-county-cdd-permits` WIRED FOR SIX ZIPs (2026-12-11)

Deschutes County Community Development's own published building-permit export (`webapps.deschutes.org/CDDPermits`, the page's
"Export" link; no login, no robots.txt). One file covers the unincorporated county and the City of Redmond (permit IDs `247-` and
`711-`). Registered under `csv` with new opt-in options (`record_start_pattern`, `zip_from_address`, `require_point_in_zip`,
`dedupe_column`, `zip_allowlist`, and `{today-Nd}` URL date tokens).

- **Scope:** `zip_allowlist` = 97707 Sunriver, 97712 Brothers, 97739 La Pine, 97756 Redmond, 97759 Sisters, 97760 Terrebonne, the six
  Deschutes ZIPs that had pages and no permit feed. The Bend ZIPs (97701/97702/97703) are a separate step; 97709 and the Bend
  radius belong to PR #3306 and are untouched.
- **ZIP rule:** the situs ZIP files the row; the geocoded point must be a polygon member of that ZIP (`deps.zipMembers`) and the
  geocoder's matched ZIP must equal it. Anything else is REJECTED and counted (`rejected.geocode_failed`, `.zip_disagreement`,
  `.zip_not_measured`), never demoted to an area item. A row with no ZIP in the situs cannot be filed and is counted (`file_stats.rejected_no_zip`).
- **Export quality, measured 2026-12-11 (12/1/2024-12/11/2026):** 4,621 physical lines, 4,152 logical records (free-text fields hold raw
  newlines and unescaped quotes), 4,073 parse to exactly 21 fields, 79 rejected as malformed and never repaired, 2 duplicate permit IDs
  (multi-lot permits, first kept), 32 records whose application date is after their issue date (the connector reads only the issue date;
  nothing is repaired). An unusable export (HTML page, missing mapped column, more than 25% malformed) throws `fetch/parse failed:` so the
  collector keeps the previous rows.
- **Privacy:** `name`, `contractorName`, `mapTaxLot`, `subdivision`, `valuation` and `buildingUse` are never mapped, so the column projection
  never reads them. `buildingUse` is free text and one roofing description names a contractor. Tests use invented rows and canary strings.
- **Known limit:** Census range interpolation misses new subdivisions, so only about 39% of new single-family/multi-family permits geocode
  (191 of 485 in the last 12 months across five ZIPs; 84-88% for other permits). Those records are rejected, not guessed. The county's own
  tax-lot layer could pin them; that is a separate decision.
- **Rejected sources:** CivicData (datastore inactive, last modified 2026-07-01), Oregon ePermitting (robots.txt disallows).
- Tests: `test/deschutes-cdd-permits.test.ts`.
- **Founder ruling, final (2026-12-11): the feed follows the county's building class.** The county files all 83 multi-family permits
  (81 New, 1 Alteration, 1 Replacement; 2024-12 to 2026-12 export) under its Commercial class, so they are Commercial. No `type_override`,
  no retyping, no registry or connector change for it; PR #3329 was closed unmerged. Recorded in CLAUDE.md §7.12k-1.
- **Tax-lot fallback (2026-12-11, opt-in `taxlot_fallback`, `sources/csv-taxlot.ts`).** A permit whose street address the Census geocoder
  could not match is pinned from its OWN tax lot in the county's Taxlots layer (`services1.arcgis.com/znO8Hz1SuVVohYhZ/.../Taxlots/FeatureServer/0`,
  key `TAXLOT`, the export's `mapTaxLot`), only when: the key has the county's shape (placeholders such as `00-00-0000-00000` are not lots);
  the layer returns exactly one parcel; the point is an interior point of THAT parcel's own polygon (shared `county-cases.parcelSamplePoints`,
  not a second implementation); and the point is a member of the report ZIP's polygon. Anything else is counted as unresolved
  (`taxlot.{invalid_key,no_parcel,not_unique,no_interior_point,layer_unavailable,zip_disagreement,zip_not_measured}`), never guessed, and never
  recorded as evidence against the permit. The point is labelled `location_basis: parcel_interior_point`, `location_approx: true`. It is never
  written to the shared address-text geocode cache. Measured 2026-12-11 on the 422 in-scope permits Census failed on: 361 of 364 distinct lots
  match exactly one parcel and all 361 have an interior point inside their own polygon; 384 permits have a parcel in their situs ZIP, 3 do not
  (rejected), 35 have no parcel (placeholder lots). Tests: `test/deschutes-taxlot-fallback.test.ts` (2 mutations killed).


## COLORADO CHIP-COVERAGE SOURCES: §8 CHECKLIST (2026-12-12)

The 13 Colorado sources wired for the Map 1 Type/Stage chips (#3184, #3244, #3249, #3250) had registry entries but no section here;
section 8 step 2 asks for one. Read from `jurisdiction-registry.json` on 2026-12-12, not from memory.
- **Coverage scope:** every entry declares `coverage: [{state, county}]`. Seven are statewide datasets (DWR, three USFS layers, COR4,
  two ECMC files) and declare `{state: "CO"}` with no county, the statewide form the registry contract allows (UDOT, ADOT, NDOT precedent).
- **`record_url`:** every emitted site carries one. Where a source has no per-record column or template, the connector falls back to the
  entry's `dataset_url` (`record_url_precision: dataset`), so no site is emitted without a link.
- **Counts bucket:** the registry has no per-entry counts key; the connector records are `development`, and the engine adds them to
  `counts.development` (never `counts.facilities`). All 13 are `development`.
- **`file_date_kind`** is the registry's own value, shown below. `none` means the entry maps no file date.

| registry_id | platform | coverage | record_url | file_date_kind |
|---|---|---|---|---|
| `centennial-active-development-permits` | arcgis | CO/Arapahoe | column `Permit_Link` (record) | none |
| `centennial-active-development-plans` | arcgis | CO/Arapahoe | column `Plan_Link` (record) | none |
| `jefferson-county-co-planning-zoning-permits` | arcgis | CO/Jefferson | dataset page fallback (`dataset_url`) (dataset) | none |
| `timnath-development-applications` | arcgis | CO/Larimer | column `Link` (dataset) | filed |
| `colorado-dwr-well-permits` | socrata | CO (statewide) | dataset page fallback (`dataset_url`) (dataset) | issued |
| `mhfd-projects` | arcgis | CO/Adams, CO/Arapahoe, CO/Boulder, CO/Broomfield, CO/Denver, CO/Douglas, CO/Jefferson | dataset page fallback (`dataset_url`) (dataset) | none |
| `denver-capital-projects` | arcgis | CO/Denver | column `INFORMATION_LINK` (dataset) | none |
| `usfs-timber-harvest-co` | arcgis | CO (statewide) | dataset page fallback (`dataset_url`) (dataset) | completed |
| `usfs-silviculture-tsi-co` | arcgis | CO (statewide) | dataset page fallback (`dataset_url`) (dataset) | completed |
| `usfs-hazardous-fuels-co` | arcgis | CO (statewide) | dataset page fallback (`dataset_url`) (dataset) | completed |
| `colorado-cor4-construction-stormwater` | csv | CO (statewide) | dataset page fallback (`dataset_url`) (dataset) | issued |
| `colorado-ecmc-approved-permits` | csv | CO (statewide) | template (record) | issued |
| `colorado-ecmc-pending-permits` | csv | CO (statewide) | template (record) | filed |

### Layers with no date field, read live 2026-12-12 (real-dates rule)
Both layers were read from their own endpoints (`?f=json`), and each has no date-typed field:
- `fort-collins-building-permits` (Building_Permits FeatureServer/0, "Current Building Permits"): no field of type `esriFieldTypeDate`;
  `timeInfo` and `editFieldsInfo` are empty. The service has one layer and no tables.
- `colorado-springs-planning-applications` (PlanDevTracker_PRO MapServer/0, "Planning_Applications"): fields are exactly `OBJECTID`, `SHAPE`,
  `record_id`, `record_type`, `record_name`, `record_description`, `record_status`, `record_address`. Layer 1 ("City Limits") has
  `created_date` and `last_edited_date`, but those describe the city boundary, not a case.
Neither entry can map `file_date` from its publisher layer. They stay registered and served (backlog "Priority 6").
