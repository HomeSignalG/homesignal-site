# Source coverage for the 9 subscriber ZIPs (2026-12-11)

Which automatic sources reach each ZIP that has a real Bluesky MAPS subscriber, how fresh they are, and whether their records carry a link.
A record is "automatic" only when HomeSignal reads it by itself, with nobody contacted, no login, no payment and no records request.
This file is a measurement with a date. It is not a standing fact: re-run the queries below before quoting it.

## How this was measured

**The 9 ZIPs** (real subscribers; test sign-ups are excluded by `bsky_maps_priority_classification`):

```sql
select c.zip, count(*) subscribers, cm.name, cm.county, cm.state
from public.bsky_maps_priority_classification c
left join public.communities cm on cm.level='zip' and cm.zip_codes @> array[c.zip::text]
where c.class='eligible' group by 1,3,4,5 order by 1;
```

Result: 07001 Avenel NJ (Middlesex) · 46124 Edinburgh IN (Johnson) · 48854 Mason MI (Ingham) · 55024 Farmington MN (Dakota) · 64166 Kansas City MO (Clay) · 85083 Phoenix AZ (Maricopa) · 85755 Tucson AZ (Pima) · 96740 Kailua Kona HI (Hawaii) · 98684 Vancouver WA (Clark). One subscriber each.

**Records, newest date and links** come from each ZIP's cached report (`development_reports.sites`), every site that is not an EPA facility, grouped by the source that produced it:

```sql
select r.zip, coalesce(s->>'source_registry_id','(government notice: '||coalesce(s->>'src','?')||')') source, count(*) records,
  max(nullif(s->>'file_date','')) newest_file_date,
  count(*) filter (where coalesce(s->>'record_url','')<>'') with_link,
  max(s->>'record_url_precision') link_precision, max(r.refreshed_at)::date report_refreshed
from public.development_reports r, jsonb_array_elements(r.sites) s
where r.zip in ('07001','46124','48854','55024','64166','85083','85755','96740','98684')
  and (s->>'registry_id') is null
group by 1,2 order by 1,3 desc;
```

Run 2026-12-11. Every ZIP's report was refreshed 2026-12-11 except 98684 (2026-12-09).

**Scope** is the registry entry's declared `coverage` (state, or state plus county). A ZIP only receives a record whose point lies inside the ZIP's own boundary; scope says where the source can run, not what it adds to a ZIP.

**Update frequency.** The registry does not record a publisher cadence, so none is invented. The column gives what is evidenced: the layer's own last-edit date where the publisher exposes one (read from the layer's `editingInfo` on 2026-12-11), the publisher's own wording where it states a cadence, and otherwise the newest record date in our cache. A layer whose service publishes no edit date says so.

**Link.** `with_link / records` is the number of cached sites with a `record_url`. Precision `record` opens that record's own page; `dataset` opens the publisher's dataset or search page (the publisher gives no per-record page).

## Per ZIP

### 07001 Avenel, NJ (Middlesex County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `nj-dca-construction-permits` (NJ Dept. of Community Affairs construction permits, placed through NJOGIS parcels) | state ledger, pinned at the parcel centroid | 2026-10-02 (45 records) | ledger lags about two months: newest Woodbridge permit 2026-10-02 when read 2026-12-10; publisher cadence not stated | 45/45, dataset |
| `nj-stip-projects` (NJDOT improvement program) | state | 2015-01-21 (2 records) | layer last edited 2026-11-19; the two records here are old | 2/2, dataset |

Government notices: Middlesex County, 45 area-scope items (no coordinates, no `record_url` on the cached item).

### 46124 Edinburgh, IN (Johnson County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `indot-spms-active-projects` (INDOT active letting projects) | state, road projects | 2028-08-09 (a scheduled date; 4 records) | service publishes no edit date | 4/4, dataset |

**Permit source: none found.**

### 48854 Mason, MI (Ingham County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `mdot-stip-projects` (MDOT improvement program) | state, road projects | 2027-07-09 (5 records) | service publishes no edit date | 5/5, dataset |

Government notices: Ingham County Board of Commissioners, 24 area-scope items. **Permit source: none found.**

### 55024 Farmington, MN (Dakota County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `mndot-stip-roadway-projects` (MnDOT 2026-2035 capital highway investment) | state, road projects | no date stated (1 record) | layer last edited 2026-12-02 | 1/1, dataset |

Government notices: Dakota County, 85 area-scope items. **Permit source: none found.**

### 64166 Kansas City, MO (Clay County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `kcmo-development-cases` (KCMO development cases) | city (declared for Jackson, Clay, Platte and more) | 2026-11-24 (69 records) | service publishes no edit date | 69/69, dataset |
| `kcmo-capital-projects` (KCMO capital projects) | city | 2026-05-14 (13 records) | service publishes no edit date | 13/13, dataset |
| `kcmo-building-permits` (City Issued Permits, Socrata) | city (Jackson, Clay, Platte) | 2026-09-03 (2 records in this ZIP) | publisher metadata `rowsUpdatedAt` 2026-12-08, read 2026-12-10 | 2/2, dataset |
| `modot-stip-locations-accepted` (MoDOT improvement program) | state, road projects | no date stated (5 records) | service publishes no edit date | 5/5, dataset |

Government notices: Clay County, 47 area-scope items.

### 85083 Phoenix, AZ (Maricopa County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `phoenix-building-permits` (City of Phoenix permits) | city | 2026-12-10 (2,068 records) | newest record is one day old; service publishes no edit date | 2,068/2,068, dataset |
| `phoenix-proposed-zoning` (City of Phoenix proposed zoning) | city | 2026-07-29 (3 records) | service publishes no edit date | 3/3, dataset |
| `adot-tip-fy2026-2030` (ADOT improvement program) | state, road projects | no date stated (1 record) | layer last edited 2025-06-25 | 1/1, dataset |

Government notices: Maricopa County, 20 area-scope items.
**Not wired yet:** Arizona DEQ construction stormwater notices (see the stormwater section of the 2026-12-11 report; pending a status-display decision).

### 85755 Tucson (Oro Valley area), AZ (Pima County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `adot-tip-fy2026-2030` (ADOT improvement program) | state, road projects | no date stated (1 record) | layer last edited 2025-06-25 | 1/1, dataset |

Government notices: Pima County Planning & Zoning Commission, 33 area-scope items.

**Permit source: none found.** Checked:
- `tucson-commercial-building-permits` and `tucson-residential-building-permits` are registered for Pima County, but no record from either is in 85755's cached report (the query above returns none): the ZIP lies outside the City of Tucson.
- Pima County rezoning layer (`OverlayZoningBase/MapServer/5`), tested 2026-12-10: 39 polygons intersect the ZIP, but the application-date field is filled on 2, the newest of them 2017-11-03, every status reads ACTIVE, and the layer's last edit is 2024-11-12. Not usable; not wired.
- Town of Oro Valley: no public structured permit endpoint found.
- Arizona DEQ construction stormwater notices exist for this ZIP and are not yet wired.

### 96740 Kailua Kona, HI (Hawaii County)

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `hawaii-county-building-permits-extract` (County Building Division) | county | 2026-11-25 (274 records) | the publisher's own title says "monthly Building Permits Extract" | 274/274, dataset |
| `hawaii-county-final-subdivisions` (County Planning) | county | 2026-10-26 (14 records) | layer last edited 2026-12-10 | 14/14, record |
| `hawaii-county-special-permits` (County Planning) | county | 2026-11-17 (4 records) | layer last edited 2026-12-07 | 4/4, record |
| `hdot-active-design-projects` (HDOT) | state, road projects | no date stated (8 records) | layer last edited 2025-09-04 | 8/8, dataset |

Government notices: Hawaii County, 136 area-scope items.

### 98684 Vancouver, WA (Clark County)

Report refreshed 2026-12-09.

| Source | Scope | Newest record | Update evidence | Record link |
|---|---|---|---|---|
| `clark-county-active-dev-permits` (Clark County) | county | 2026-09-17 (37 records) | service publishes no edit date | 37/37, record |
| `wsdot-project-delivery-plan-proposed` / `-under-construction` / `-complete` (WSDOT) | state, road projects | 2027-02-16 / 2026-08-17 / 2025-10-24 (1 / 1 / 9 records) | service publishes no edit date | 11/11, dataset |
| `wa-ecology-sepa-register` (WA Dept. of Ecology SEPA register) | state | 2026-08-12 (1 record) | service is a Socrata dataset; cadence not stated | 1/1, record |

Government notices: Clark County, 32 area-scope items.

## "None found" ZIPs: what was checked

46124, 48854 and 55024 have a state road-program source only, no building-permit or planning-case source that HomeSignal can read automatically.
Checked 2026-12-10 by web research; several `.gov` hosts could not be reached from the research environment, so a host that could not be read is "could not verify", never "does not exist" (the individual hosts were not recorded):

What the research found across the three (the per-ZIP split was not recorded at the time, so it is not claimed here):
- Planning agendas and packets are PDFs only.
- The permit systems found are vendor portals the county or city controls (BS&A is the one named); reading them needs a login or a request, so they are not automatic.
- Dakota County's GIS layer 32 carries a year and a use code only, with no date or status per record (55024).
- Met Council's housing survey gives city totals, not records (55024).

## Not a source for any of the 9

FAA Digital Obstacle File (towers and cranes only), Census Building Permits Survey (monthly city totals, no records), USACE Regulatory (no usable public feed), EPA ECHO (already read as the regulated-facility plane).
