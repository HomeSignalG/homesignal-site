#!/usr/bin/env python3
"""Generate one crawlable HTML document per canonical ZIP geography.

ARCHITECTURE (founder decision, 2026-09-04). One shared implementation
(`lib/community-page.js` + the template in this file) plus a data-driven build produces
ZIP-specific DOCUMENTS that exist ONLY in the GitHub Pages deployment artifact. Nothing
generated here is ever committed. Adding or removing a canonical ZIP requires no
hand-created HTML and no per-ZIP engineering - that is CLAUDE.md 0's actual invariant.

A ZIP IS AN AREA, NOT A POINT (certified 6d9ce37). Nothing in this file reads an address,
a HOME, a lat/lng, a centroid, a radius, a distance or a nearest-point relationship.
Applicability comes from ZIP membership (`app_changes.zip`) and the jurisdiction chain
(`communities.parent_id`), exactly as the shipped pipelines already decide it. Enforced by
test/zip-pages-no-point.test.mjs, which fails on any such symbol appearing here.

WHY EVERY CANONICAL ZIP GETS A DOCUMENT, not just the Rule F passers: a canonical ZIP URL
must never 404 or fall through to a generic shell, an honest-empty page is a correct
terminal state that must still say so truthfully, and a ZIP crossing the Rule F boundary in
either direction must change only its ROBOTS directive - never its existence. Whether a
document exists and whether it may be indexed are separate decisions.

Rule F (unchanged): >= 3 legitimate non-weather Alerts items across Local News journalism,
Government Notices and forward-dated Upcoming Meetings. Weather displays but never counts.

Rule D: >= 3 publishable Development entities from the compact ingest plane
(`data/development_seo_plane.json`). The site does not re-decide materiality. A ZIP
absent from the plane is not eligible. INDEX = Rule F OR Rule D.
"""
import argparse, hashlib, html, json, os, re, subprocess, sys, tempfile, time, unicodedata, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

# Loaded by path in some tests (importlib spec_from_file_location), where this directory is not
# on sys.path; the sibling module is the page-semantics authority and is imported by name.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import page_semantics as ps  # noqa: E402
import development_pages as dvp  # noqa: E402
import fact_check_pages as fcp  # noqa: E402
import dev_seo_projects as dsp  # noqa: E402
import map_zip_summary as mzs  # noqa: E402

SUPA = "https://qwnnmljucajnexpxdgxr.supabase.co"
BASE = ps.BASE   # one origin, from the brand contract
STEP = 1000

# What the document renders. LN_CAP matches lib/community-page.js::LOCAL_NEWS_CAP so the
# SSR list and the hydrated list agree in LENGTH. Measured 2026-09-07: at a cap of 6, 665
# ZIPs lost at least one DISTINCT authorized topic (872 topic-cells); at 20, 30 ZIPs / 37
# cells. Display-only: rule_f is computed from the FULL p["ln"] above this slice, so the
# cap can never move robots or indexability.
#
# ONE DIVERGENCE REMAINS, DELIBERATELY: ln_show strips weather (journalism-only, which is
# what Rule F counts), while HS.data.news() returns the whole Local News population
# including weather. Same cap, different populations - the SSR list is a subset.
LN_CAP, GN_CAP, UM_CAP = 20, 10, 12
RULE_F_MIN = 3                               # >= 3 legitimate non-weather items
RULE_D_MIN = 3                               # >= 3 publishable Development entities
# Production freshness: a missing or stale plane must fail the Pages build, never
# silently treat Rule D as empty (that would noindex the 776 Development pages
# while the job stayed green). Fixtures may opt out with --allow-missing-dev-plane.
RULE_D_PLANE_MAX_AGE_HOURS = 36
# A manual identity-only cutover dispatch may accept an older plane (pages.yml `plane_max_age_hours`); never longer than this.
RULE_D_PLANE_MAX_AGE_CEILING_HOURS = 336
# Data-center listings on the ZIP document (docs/zip-dc-listing.sql). A ZIP's stored row is
# used only when it was checked within this many hours and the reader did not truncate it.
DC_LISTING_MAX_AGE_HOURS = 48
DC_LISTING_CAP = 12                          # listings printed; the rest are named, with a map link
SIB_CAP = 10                                 # sibling ZIP links per page (see link_siblings)
WEATHER_AGENCY = "api.weather.gov"
GN_CATEGORIES = ("Government & civic", "Planning & zoning")

# ZIPs that span more than one county while the page's sources come from ONE county's government
# (founder, 2026-11-26). The page must not say the records "apply to the whole of" the ZIP, and its sibling
# list must not imply the ZIP belongs only to that county. Data is untouched: no county ownership, feed or
# source is changed here. Keyed by ZIP so another ZIP needs its own measured entry (80021: about 69%
# Jefferson / 31% Broomfield by ZCTA area, founder-stated).
ZIP_PARTIAL_COUNTY_NOTES = {
    "80021": {
        "disclosure": ("ZIP 80021 spans Jefferson and Broomfield counties. The government notices and meetings "
                       "currently shown are from Jefferson County and may not cover the entire ZIP code."),
        "sibling_heading": "Other ZIP codes with Jefferson County coverage",
    },
}
ZIP_RE = re.compile(r"^[0-9]{5}$")

# A build that HANGS is worse than a build that fails: the job burns its whole
# timeout-minutes budget and reports nothing. Two consecutive runs stalled inside this
# fetch after several full-corpus pulls in quick succession (throttling), so every request
# now has a short timeout, bounded retries with exponential backoff, and the whole fetch
# phase has a hard deadline that exits non-zero with the row count reached.
REQ_TIMEOUT = 45          # seconds per request
FETCH_BUDGET = 900        # seconds for the entire fetch phase
DEADLINE = [float("inf")]  # set in main(); a list so fetch_all can read it without a global


# ---------------------------------------------------------------- fetch (network half)
def _anon_key():
    cfg = open(os.path.join(os.path.dirname(__file__), "..", "config.js"), encoding="utf-8").read()
    m = re.search(r"SUPABASE_ANON_KEY:\s*'([^']+)'", cfg)
    if not m:
        sys.exit("ERROR: could not read SUPABASE_ANON_KEY from config.js")
    return m.group(1)


def fetch_all(path, key, select, extra="", keyset="id"):
    """KEYSET pagination, not OFFSET. PostgREST silently caps an unbounded select at 1000
    rows, and the rows it drops are the newest - so every read must page. It must page on a
    KEY, though: `offset=132000` against app_changes makes Postgres walk 132,000 rows to
    throw them away, which turned this build into an 11-minute job. Same lesson the live
    verifiers already learned. The keyset column is always in `select` so the cursor exists.
    """
    cols = select if keyset in select.split(",") else f"{keyset},{select}"
    out, last = [], None
    while True:
        cur = f"&{keyset}=gt.{urllib.parse.quote(str(last))}" if last is not None else ""
        url = (f"{SUPA}/rest/v1/{path}?select={cols}{extra}{cur}"
               f"&order={keyset}.asc&limit={STEP}")
        req = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
        page = None
        for attempt in range(5):
            if time.time() > DEADLINE[0]:
                sys.exit(f"ERROR: fetch deadline exceeded on {path} after {len(out)} rows - "
                         "failing loudly rather than hanging the job")
            try:
                with urllib.request.urlopen(req, timeout=REQ_TIMEOUT) as r:
                    page = json.loads(r.read().decode("utf-8"))
                break
            except Exception as e:                     # transient: throttle, reset, timeout
                if attempt == 4:
                    sys.exit(f"ERROR: {path} failed after 5 attempts at offset {len(out)}: {e}")
                back = 2 ** attempt
                print(f"  retry {attempt+1}/4 on {path} after {type(e).__name__}: {e} "
                      f"(sleeping {back}s)", flush=True)
                time.sleep(back)
        if not page:
            return out
        out.extend(page)
        last = page[-1][keyset]
        if len(page) < STEP:
            return out


# ---------------------------------------------- the upcoming-meetings boundary ----
# THE BUILD-TIME HALF OF ONE DECISION. The live page's half is
# lib/data.js::upcomingCutoffIso, which carries the full receipt; the short version is
# that `meetings.meeting_date` is semantically a DATE (96.3% of upcoming rows sit at
# exactly 06:00:00Z or 07:00:00Z - midnight MDT / MST-PDT), so comparing it against a
# full `now` TIMESTAMP dropped a meeting from "upcoming" at local midnight on the day it
# happens. The cutoff is the calendar DATE, never the instant.
#
# The date-only string is also what makes the line-213 assertion correct under plain
# string comparison: "<today>T06:00:00+00:00" >= "<today>" is True (equal prefix, longer
# string sorts after) while "<yesterday>T06:00:00+00:00" >= "<today>" is False.
#
# Pinned against the JS half by test/meetings-upcoming-window.test.mjs.
def meeting_cutoff(now_iso):
    return (now_iso or "")[:10]


COVERAGE_PATH = os.path.join(os.path.dirname(__file__), "..", "lib", "zip-coverage.json")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_zip_coverage as zcov   # the model's own validator (one definition of its invariants)


def load_zip_coverage(path=COVERAGE_PATH):
    """The ZIP coverage model (lib/zip-coverage.json, founder 2026-10-03). A missing or
    malformed model is an error, never an empty one: an empty model would silently turn every
    one of these ZIPs back into a standard page that claims a map it does not have."""
    try:
        doc = json.load(open(path, encoding="utf-8"))
        zcov.validate_public(doc)
    except (OSError, ValueError, KeyError) as e:
        sys.exit(f"ERROR: cannot use the ZIP coverage model {path}: {e}")
    if not doc["zips"]:
        sys.exit(f"ERROR: {path} holds no ZIPs")
    return doc


def fetch_data(key, now_iso):
    d = {}
    d["zips"] = [r["zip"] for r in fetch_all("canonical_zip_registry", key, "zip", keyset="zip")]
    d["meta"] = fetch_all("app_community_meta", key,
                          "zip,name,county,state,data_quality,indexable,updated_at", keyset="zip")
    d["changes"] = fetch_all("app_changes", key,
                             "id,zip,community_id,category,title,source_ref,occurred_at")
    # ONE CONSISTENT SET PER ZIP (issue #3158). The scan above is ~195 separate requests and
    # app_refresh_zip deletes and re-inserts a ZIP's rows with new uuids, so a refresh that
    # commits between two pages can leave a ZIP with some old and some new rows.
    d["changes"] = reread_moved_zips(key, d["meta"], d["changes"])
    # alerts_public, not alerts: anon SELECT on alerts was revoked 2026-09-26
    # (phase3_revoke_anon_alerts_after_site_swap). Same rows for local_news, measured.
    d["agency"] = fetch_all("alerts_public", key, "id,source_url,agency_name",
                            "&category=eq.local_news")
    # keyset MUST be unique: `gt.` on a non-unique column skips the rest of a tied group
    # the moment a page fills. alert_id is one row per retraction; community_id is not.
    d["retractions"] = fetch_all("local_news_geo_retractions", key,
                                 "alert_id,community_id,source_url", "&active=is.true",
                                 keyset="alert_id")
    d["communities"] = fetch_all("communities", key, "id,name,parent_id,level,zip_codes")
    # every city community the ZIP lists (>= 1% of its land, or the town it is named for) — the set form of
    # public.zip_government_bodies (docs/zip-government-bodies.sql), read by the page too
    d["gov_links"] = fetch_all("zip_government_city_links", key, "link_id,zip,community_id,name",
                               keyset="link_id")
    # is_cancelled is a PostgREST computed field (public.is_cancelled(public.meetings), SQL of
    # record homesignal-ingest supabase/migrations/20261019190000_meetings_is_cancelled.sql) -
    # the ONE cancelled decision. A cancelled meeting stays listed, marked "Cancelled".
    d["meetings"] = fetch_all("meetings", key,
                              "id,community_id,title,meeting_date,category,source_url,is_cancelled",
                              f"&meeting_date=gte.{urllib.parse.quote(meeting_cutoff(now_iso))}")
    d["dc_listings"] = fetch_dc_listings(key)
    return d


# ------------------------------------------------ one consistent notice set per ZIP --
# app_refresh_zip rewrites a ZIP's app_changes rows (delete, then insert with new uuids) and
# upserts that ZIP's app_community_meta row (updated_at = now()) in ONE transaction. The
# builder reads app_changes in keyset pages over several minutes, with no shared snapshot
# (PostgREST cannot hold one across requests), so a refresh that commits between pages can
# leave a ZIP with old rows read before it and new rows read after it. This is what put 4 of
# 9 notices on live ZIP 80021 after run #3566.
#
# THE FIX IS PER ZIP, AND THAT IS ENOUGH. Every output built from these rows (the ZIP page,
# Rule F, the family sitemaps, the Rule F evidence list) is a per-ZIP value; nothing combines
# app_changes across ZIPs. A single request `app_changes?zip=eq.<zip>` is one statement, so it
# sees all-old or all-new rows for that ZIP, never a mix.
#
# HOW A MOVED ZIP IS FOUND. The meta read at the top of fetch_data is the "before" read; one
# more read after the scan is the "after" read. A ZIP whose updated_at differs (exact value
# compare, no tolerance) was refreshed while the scan was running, so its rows are fetched
# again in one request and replace whatever the scan collected for it. A refresh after the
# "after" read cannot matter: the scan is already over.
MOVED_ZIP_CEILING = 500     # re-reads allowed in one build; above it the build fails


def moved_zips(before, after):
    """ZIPs whose app_community_meta.updated_at differs between the two reads. A ZIP present in
    only one read counts as moved. Both inputs are lists of {"zip", "updated_at"} rows."""
    b = {r["zip"]: r.get("updated_at") for r in before}
    a = {r["zip"]: r.get("updated_at") for r in after}
    return sorted(z for z in set(b) | set(a) if (z not in b) or (z not in a) or b[z] != a[z])


def reread_moved_zips(key, meta_before, changes):
    after = fetch_all("app_community_meta", key, "zip,updated_at", keyset="zip")
    # incomplete read: a row with no updated_at key is a schema/response fault, never "unchanged"
    bad = [r.get("zip") for r in after if "updated_at" not in r]
    if bad or not after:
        sys.exit("ERROR: the second app_community_meta read is incomplete "
                 f"({len(after)} rows, {len(bad)} without updated_at) - failing the build rather "
                 "than trusting an unchecked notice set")
    moved = moved_zips(meta_before, after)
    if len(moved) > MOVED_ZIP_CEILING:
        sys.exit(f"ERROR: {len(moved)} ZIPs were refreshed while app_changes was being read "
                 f"(ceiling {MOVED_ZIP_CEILING}) - failing the build instead of re-reading that many; "
                 "run it again when the refresh sweep is quieter, or raise MOVED_ZIP_CEILING on purpose")
    print(f"  app_changes consistency: {len(moved)} ZIP(s) re-read after the scan"
          + (f"; first 10: {', '.join(moved[:10])}" if moved else ""), flush=True)
    if not moved:
        return changes
    gone = set(moved)
    kept = [c for c in changes if c.get("zip") not in gone]
    for z in moved:
        rows = fetch_all("app_changes", key,
                         "id,zip,community_id,category,title,source_ref,occurred_at",
                         f"&zip=eq.{urllib.parse.quote(z)}")
        stray = [r for r in rows if r.get("zip") != z]
        if stray:
            sys.exit(f"ERROR: re-reading app_changes for ZIP {z} returned {len(stray)} row(s) for "
                     "another ZIP - failing the build rather than mixing ZIPs")
        kept.extend(rows)
    return kept


def fetch_dc_listings(key):
    """Data-center listings stored per ZIP (docs/zip-dc-listing.sql): what
    public.map1_dc_zip_members returns as 'member' for each ZIP, refreshed by pg_cron. Only ZIPs
    with at least one listing are read. A table that is not there yet (HTTP 404) means "print no
    listings" and is said in the log; any other failure stops the build like every other read."""
    url = f"{SUPA}/rest/v1/zip_dc_listing?select=zip&limit=1"
    req = urllib.request.Request(url, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=REQ_TIMEOUT):
            pass
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print("  data-center listings: zip_dc_listing not found (HTTP 404) - none printed",
                  flush=True)
            return None
    except Exception:
        pass                                    # transient: fetch_all retries or fails loudly
    return fetch_all("zip_dc_listing", key,
                     "zip,listings,member_count,truncated,checked_at",
                     "&member_count=gt.0", keyset="zip")


# ---------------------------------------------------------------- assemble (pure half)
def esc(s):
    """Every value below is source-controlled text (publisher headlines, government notice
    titles, jurisdiction names). All of it is untrusted for HTML purposes."""
    return html.escape("" if s is None else str(s), quote=True)


def place_label(name, st, z):
    """The page's place for a sentence that already prints the ZIP. ZIP page names are
    "<place> (<ZIP>)", so "{z} · {name}, {st}" read "99827 · Haines (99827), AK". Only an exact
    trailing " (<this ZIP>)" is removed; any other name is kept as it is. Same rule as
    lib/templates.js HS.placeOnly (test/zip-heading-place.test.mjs runs both on one table)."""
    n = "" if name is None else str(name)
    tail = f" ({z})"
    if n.endswith(tail) and len(n) > len(tail):
        n = n[:-len(tail)]
    return f"{n}, {st}" if st else n


def safe_url(u):
    """Only http(s) may become an href. A javascript:/data: value is dropped, not escaped -
    escaping a hostile scheme still leaves a working hostile link."""
    if not u or not isinstance(u, str):
        return None
    try:
        p = urllib.parse.urlparse(u.strip())
    except ValueError:
        return None
    return u.strip() if p.scheme in ("http", "https") and p.netloc else None


def annotate_dev_plane(path):
    """Run the ONE site Type/lifecycle authority over the raw ingest plane.

    lib/project-type.js owns canonical Development Type and lifecycle labels.
    This helper only invokes that file through scripts/annotate-dev-seo-ssr.mjs.
    It does not copy classifier rules into Python.
    """
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    adapter = os.path.join(root, "scripts", "annotate-dev-seo-ssr.mjs")
    authority = os.path.join(root, "lib", "project-type.js")
    if not os.path.isfile(adapter):
        sys.exit("ERROR: missing scripts/annotate-dev-seo-ssr.mjs")
    if not os.path.isfile(authority):
        sys.exit("ERROR: missing lib/project-type.js")
    # Written to a temp file, never beside the input: the input sits in the repo tree
    # (data/ in production, test/fixtures/ in tests) and a generated file there can be
    # committed by accident. load_dev_plane() deletes it after reading.
    fd, out = tempfile.mkstemp(prefix="dev_seo_plane_", suffix=".ssr.json")
    os.close(fd)
    try:
        r = subprocess.run(
            ["node", adapter, "--in", path, "--out", out],
            capture_output=True, text=True, timeout=120,
        )
    except FileNotFoundError:
        sys.exit("ERROR: node is required to annotate Rule D cards via lib/project-type.js")
    if r.returncode != 0:
        sys.exit(f"ERROR: annotate-dev-seo-ssr failed: {(r.stderr or r.stdout).strip()}")
    if not os.path.isfile(out) or os.path.getsize(out) == 0:
        sys.exit("ERROR: annotate-dev-seo-ssr wrote nothing")
    return out


def _plane_age_hours(generated_at, now=None):
    """Hours since generated_at. None if the stamp is missing or unparseable."""
    raw = str(generated_at or "").strip()
    if not raw:
        return None
    try:
        stamp = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    now = now or datetime.now(timezone.utc)
    return (now - stamp.astimezone(timezone.utc)).total_seconds() / 3600.0


def _merge_side_docs(path, side_docs, required):
    """City pages' and project pages' data are published as their own objects (ingest:
    seo/development-seo-cities.json, seo/development-seo-projects.json) because one object
    would sit near the bucket's size cap. Each belongs to exactly one plane: a document from
    another run is refused, never mixed in. `side_docs` is [(doc_path, field, what)].
    Returns (path to read, temp path to delete or None)."""
    present = []
    for doc_path, field, what in side_docs:
        if not doc_path or not os.path.isfile(doc_path):
            if required and doc_path:
                sys.exit(f"ERROR: {what} pages' data file missing — refusing to silently drop "
                         f"every {what} page")
            continue
        present.append((doc_path, field, what))
    if not present:
        return path, None
    with open(path, encoding="utf-8") as fh:
        plane = json.load(fh)
    for doc_path, field, what in present:
        if field == "projects":
            # One document or a manifest plus shards; the reader returns the one-document shape.
            try:
                doc = dsp.load_projects_doc(doc_path)
            except dsp.ProjectsDocError as exc:
                sys.exit(f"ERROR: {what} data: {exc}")
        else:
            with open(doc_path, encoding="utf-8") as fh:
                doc = json.load(fh)
        if (doc.get("generated_at") != plane.get("generated_at")
                or doc.get("identity") != plane.get("identity")):
            sys.exit(f"ERROR: {what} data generated_at {doc.get('generated_at')!r} does not match "
                     f"the plane's {plane.get('generated_at')!r} — refusing to mix two runs")
        if not isinstance(doc.get(field), dict):
            sys.exit(f"ERROR: {what} data has no {field} object")
        plane[field] = doc[field]
    fd, merged = tempfile.mkstemp(prefix="dev_seo_plane_merged_", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(plane, fh)
    return merged, merged


def load_dev_plane(path, *, required=True, now=None, cities_out=None, cities_path=None,
                   projects_out=None, projects_path=None, max_age_hours=None):
    """Read the compact Development SEO plane.

    Production (required=True): a missing, unreadable, unstamped or stale plane
    is a hard error. It must never become {} — that would silently drop Rule D
    indexability while Pages stayed green. Fixtures may pass required=False to
    exercise the no-plane case explicitly.

    cities_out: a dict to fill with the plane's validated city section (SEO plan
    step 9). In production the section must be present: a plane without it would
    silently remove every city page while the build stayed green.
    """
    if not path or not os.path.isfile(path):
        if required:
            sys.exit("ERROR: Rule D plane missing — refusing to silently drop "
                     "Development indexability")
        return {}
    side = [(cities_path, "cities", "city")]
    if projects_out is not None:
        side.append((projects_path, "projects", "project"))
    src, merged = _merge_side_docs(path, side, required)
    try:
        annotated = annotate_dev_plane(src)
    finally:
        if merged:
            os.remove(merged)
    try:
        with open(annotated, encoding="utf-8") as fh:
            raw = json.load(fh)
    finally:
        os.remove(annotated)
    if required:
        age = _plane_age_hours(raw.get("generated_at"), now=now)
        if age is None:
            sys.exit("ERROR: Rule D plane has no parseable generated_at — "
                     "refusing to treat an undated snapshot as current")
        limit = RULE_D_PLANE_MAX_AGE_HOURS if max_age_hours is None else max_age_hours
        if not (0 < limit <= RULE_D_PLANE_MAX_AGE_CEILING_HOURS):
            sys.exit(f"ERROR: plane max age {limit}h is outside (0, {RULE_D_PLANE_MAX_AGE_CEILING_HOURS}]")
        if age > limit:
            sys.exit(f"ERROR: Rule D plane is stale ({age:.1f}h > "
                     f"{limit:g}h) — refusing to silently "
                     "drop Development indexability")
    if raw.get("ssr_authority") != "lib/project-type.js":
        sys.exit("ERROR: annotated plane is not from lib/project-type.js")
    zips = raw.get("zips") or {}
    out = {}
    for z, rec in zips.items():
        if not ZIP_RE.match(str(z)) or not isinstance(rec, dict):
            continue
        if rec.get("held") or rec.get("geography_outcome") == "not_measured":
            out[z] = {"rule_d": False, "count": None, "entities": []}
            continue
        ents = []
        for e in (rec.get("representative_entities") or [])[:RULE_D_MIN]:
            if not isinstance(e, dict):
                continue
            name = str(e.get("name") or "").strip()
            url = safe_url(e.get("source_url"))
            if not name or not url:
                continue
            item = {"title": name, "url": url,
                    "type": str(e.get("type_label") or "").strip(),
                    "lifecycle": str(e.get("lifecycle_label") or "").strip(),
                    "date": "", "key": str(e.get("key") or "")}
            day = str(e.get("date") or "")[:10]
            if re.match(r"^\d{4}-\d{2}-\d{2}$", day):
                item["date"] = day
            ents.append(item)
        count = rec.get("meaningful_entity_count")
        ok = (rec.get("rule_d") is True
              and isinstance(count, int) and count >= RULE_D_MIN
              and len(ents) >= RULE_D_MIN)
        out[z] = {"rule_d": ok, "count": count if isinstance(count, int) else 0,
                  "entities": ents if ok else []}
    if cities_out is not None:
        raw_cities = raw.get("cities")
        if raw_cities is None and required:
            sys.exit("ERROR: Rule D plane has no cities section — refusing to silently "
                     "drop every city page")
        cities_out.update(parse_cities(raw_cities or {}, out))
    if projects_out is not None:
        raw_projects = raw.get("projects")
        if raw_projects is None and required:
            sys.exit("ERROR: Rule D plane has no projects section — refusing to silently "
                     "drop every project page")
        projects_out.update(parse_projects(raw_projects or {},
                                           plane_day=str(raw.get("generated_at") or "")[:10]))
    return out


CITY_KEY_RE = re.compile(r"^([a-z]{2})/([a-z0-9]+(?:-[a-z0-9]+)*)$")
CITY_MIN_RULE_D_ZIPS = 2                     # the producer's bar, re-asserted here
CITY_REP_CAP = 12


def parse_cities(raw_cities, zips_plane):
    """Validate the plane's city section against the ZIP half of the SAME plane.

    The site does not decide which cities exist — the producer does, from the same
    entities Rule D counts. What the site does refuse is an inconsistent plane: a city
    that names a ZIP as a Rule D pass which the ZIP half says is not, is a producer
    defect, and the build fails rather than publishing a page it cannot vouch for.
    """
    cities = {}
    for key, c in sorted(raw_cities.items()):
        m = CITY_KEY_RE.match(str(key))
        if not m or not isinstance(c, dict):
            sys.exit(f"ERROR: malformed city key or record in the plane: {key!r}")
        st, slug = m.group(1).upper(), m.group(2)
        if str(c.get("state") or "") != st or str(c.get("slug") or "") != slug:
            sys.exit(f"ERROR: city {key} state/slug disagree with its key")
        place = str(c.get("place") or "").strip()
        zips = [z for z in (c.get("zips") or []) if ZIP_RE.match(str(z))]
        rule_d_zips = [z for z in (c.get("rule_d_zips") or []) if ZIP_RE.match(str(z))]
        held = [z for z in (c.get("held_zips") or []) if ZIP_RE.match(str(z))]
        n = c.get("meaningful_entity_count")
        if not place or not zips or not isinstance(n, int) or n < 1:
            sys.exit(f"ERROR: city {key} lacks a place, ZIPs or a count")
        if len(rule_d_zips) < CITY_MIN_RULE_D_ZIPS:
            sys.exit(f"ERROR: city {key} has {len(rule_d_zips)} Rule D ZIPs "
                     f"(< {CITY_MIN_RULE_D_ZIPS}) — the producer's bar was not met")
        for z in rule_d_zips:
            if z not in zips or not (zips_plane.get(z) or {}).get("rule_d"):
                sys.exit(f"ERROR: city {key} counts {z} as Rule D but the ZIP plane does not")
        facts_total = c.get("facts_total")
        if facts_total != n:
            sys.exit(f"ERROR: city {key} mix covers {facts_total} projects, count says {n}")
        mixes = {}
        for mk in ("type_mix", "lifecycle_mix"):
            mix = [{"label": str(x.get("label") or "").strip(), "n": x.get("n")}
                   for x in (c.get(mk) or []) if isinstance(x, dict)]
            if not mix or any(not x["label"] or not isinstance(x["n"], int) for x in mix):
                sys.exit(f"ERROR: city {key} has a malformed {mk}")
            if sum(x["n"] for x in mix) != n:
                sys.exit(f"ERROR: city {key} {mk} sums to {sum(x['n'] for x in mix)}, not {n}")
            mixes[mk] = mix
        reps = []
        for e in (c.get("representative_entities") or [])[:CITY_REP_CAP]:
            if not isinstance(e, dict):
                continue
            name = str(e.get("name") or "").strip()
            url = safe_url(e.get("source_url"))
            if not name or not url:
                continue
            day = str(e.get("date") or "")[:10]
            reps.append({"title": name, "url": url,
                         "type": str(e.get("type_label") or "").strip(),
                         "lifecycle": str(e.get("lifecycle_label") or "").strip(),
                         "date": day if re.match(r"^\d{4}-\d{2}-\d{2}$", day) else "",
                         "zip": e.get("zip") if ZIP_RE.match(str(e.get("zip") or "")) else "",
                         "key": str(e.get("key") or "")})
        cities[key] = {"key": key, "state": st, "slug": slug, "place": place, "zips": zips,
                       "rule_d_zips": rule_d_zips, "held_zips": held, "count": n,
                       "type_mix": mixes["type_mix"], "lifecycle_mix": mixes["lifecycle_mix"],
                       "reps": reps}
    return cities


# ---------------------------------------------------------------- project pages (plan step 12)
# Identity is base_project_key = source_key|source_seq (docs/project-identity-audit-2026-09-28.md).
# source_key is what the connector wrote: arcgis:<registry_id>:<case>, or
# <socrata|ckan|carto|csv>:<host>:<dataset>:<case>. The producer reads the case out of it; the
# site only checks the key ends with that case.
# The producer (ingest) decides which projects get a page: FEATURED projects only (a card on a
# Rule D ZIP page or a city page) whose key is durable. The site re-checks the record is
# consistent with its own key and builds the URL; it never decides membership.
PROJECT_KEY_RE = re.compile(r"^(arcgis|socrata|ckan|carto|csv):(.+)\|([0-9]+)$", re.S)
REGISTRY_ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
PROJECT_PATH_RE = re.compile(r"^/project/[a-z0-9]+(?:-[a-z0-9]+)*/(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?[0-9a-f]{8}/$")
PROJECT_SLUG_MAX = 60
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# The human name of each source's publisher ("City of Austin"), from the connector registry
# the engine reads. A source missing from it is shown by its id, never guessed.
REGISTRY_FILE = os.path.join(os.path.dirname(__file__), "..", "supabase", "functions",
                             "get-address-report", "jurisdiction-registry.json")
_SOURCE_NAMES = {}


def source_name(registry_id):
    if not _SOURCE_NAMES:
        with open(REGISTRY_FILE, encoding="utf-8") as fh:
            reg = json.load(fh)
        for k, v in reg.items():
            if k.startswith("_") or not isinstance(v, list):
                continue
            for e in v:
                if isinstance(e, dict) and e.get("registry_id") and e.get("jurisdiction"):
                    _SOURCE_NAMES[str(e["registry_id"])] = str(e["jurisdiction"]).strip()
        _SOURCE_NAMES.setdefault("", "")
    return _SOURCE_NAMES.get(str(registry_id), "") or str(registry_id)


def project_slug(case):
    """The case number, lower-cased, non-alphanumerics collapsed to '-'. Never the name:
    names drift between copies of one project (audit section 1)."""
    s = unicodedata.normalize("NFKD", str(case or "")).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:PROJECT_SLUG_MAX].strip("-")


def project_path(registry_id, case, key):
    """/project/<registry_id>/<case-slug>-<h8>/. h8 = first 8 hex of sha256(key): two cases
    that slug identically (punctuation only) stay apart."""
    h8 = hashlib.sha256(str(key).encode("utf-8")).hexdigest()[:8]
    slug = project_slug(case)
    return f"/project/{registry_id}/{slug + '-' if slug else ''}{h8}/"


def parse_projects(raw_projects, plane_day=""):
    """Validate the projects section. A record that disagrees with its own key, or two keys
    that would share a URL, is a producer defect: the build fails rather than publishing a
    page nobody can vouch for.

    Kept pages (founder, 2026-09-28): a project keeps its page after it leaves the cards.
    `tracked` is false once it has left HomeSignal's data too; its facts are then the last
    ones seen, on `as_of`. `as_of` is the day the status was read; `changed_on` the day the
    page's facts last changed (the sitemap's lastmod). Both default to the plane's own day,
    so a projects document written before these fields existed builds unchanged."""
    projects, by_path = {}, {}
    for key, r in sorted(raw_projects.items()):
        m = PROJECT_KEY_RE.match(str(key))
        if not m or not isinstance(r, dict):
            sys.exit(f"ERROR: malformed project key or record in the plane: {key!r}")
        reg, case = str(r.get("registry_id") or ""), str(r.get("case") or "")
        if not REGISTRY_ID_RE.match(reg) or not case or not m.group(2).endswith(":" + case):
            sys.exit(f"ERROR: project {key!r} registry_id/case disagree with its key")
        name = str(r.get("name") or "").strip()
        url = safe_url(r.get("source_url"))
        zips = [z for z in (r.get("zips") or []) if ZIP_RE.match(str(z))]
        life = str(r.get("lifecycle_label") or "").strip()
        if not name or not url or not zips or not life:
            sys.exit(f"ERROR: project {key!r} lacks a name, an official record, a ZIP or a "
                     "lifecycle label")
        if len(zips) != len(r.get("zips") or []):
            sys.exit(f"ERROR: project {key!r} carries a malformed ZIP")
        day = str(r.get("date") or "")[:10]
        tracked = r.get("tracked", True)
        if not isinstance(tracked, bool):
            sys.exit(f"ERROR: project {key!r} has a non-boolean tracked flag")
        as_of = str(r.get("as_of") or plane_day)[:10]
        changed_on = str(r.get("changed_on") or as_of)[:10]
        # verified_on: the day the project's official source was last READ SUCCESSFULLY for this record.
        # It is the ONLY date shown as "Last updated". as_of is the plane's own run day (bookkeeping) and is
        # never shown; a record with no verified_on shows no date (nothing is inferred or substituted).
        verified_on = str(r.get("verified_on") or "")[:10]
        for label, v in (("as_of", as_of), ("changed_on", changed_on), ("verified_on", verified_on)):
            if v and not DAY_RE.match(v):
                sys.exit(f"ERROR: project {key!r} has a malformed {label} {v!r}")
        path = project_path(reg, case, key)
        if not PROJECT_PATH_RE.match(path):
            sys.exit(f"ERROR: project {key!r} built an unsafe path {path!r}")
        if path in by_path:
            sys.exit(f"ERROR: projects {by_path[path]!r} and {key!r} share the URL {path}")
        by_path[path] = key
        projects[key] = {
            "key": key, "path": path, "registry_id": reg, "case": case, "title": name,
            "url": url, "zips": zips,
            "type": str(r.get("type_label") or "").strip(), "lifecycle": life,
            "date": day if re.match(r"^\d{4}-\d{2}-\d{2}$", day) else "",
            "date_kind": str(r.get("date_kind") or "").strip(),
            "held": r.get("held") is True,
            "address": str(r.get("address") or "").strip(),
            "tracked": tracked, "as_of": as_of, "changed_on": changed_on, "verified_on": verified_on,
            "source": source_name(reg),
            "status": str(r.get("status") or "").strip(),
            **parse_project_history(key, r),
        }
    return projects


HISTORY_KINDS = ("first_detected", "status_changed")
HISTORY_MAX = 20


def parse_project_history(key, r):
    """The status history the producer attached from the change ledger (ingest
    bluesky/lib/project-record-history.mjs). Absent fields stay absent: a record whose
    ledger was not read says nothing about changes. A malformed entry fails the build."""
    out = {"history": [], "history_total": 0, "history_read": r.get("history_read") is True,
           "agency_status": str(r.get("agency_status") or "").strip()[:80],
           "watched_since": ""}
    ws = str(r.get("watched_since") or "")[:10]
    if ws:
        if not DAY_RE.match(ws):
            sys.exit(f"ERROR: project {key!r} has a malformed watched_since {ws!r}")
        out["watched_since"] = ws
    hist = r.get("history")
    if hist is None:
        return out
    if not isinstance(hist, list) or len(hist) > HISTORY_MAX:
        sys.exit(f"ERROR: project {key!r} carries a malformed history")
    for ev in hist:
        if (not isinstance(ev, dict) or ev.get("kind") not in HISTORY_KINDS
                or not DAY_RE.match(str(ev.get("day") or ""))):
            sys.exit(f"ERROR: project {key!r} carries a malformed history event {ev!r}")
        out["history"].append({k: str(ev.get(k) or "").strip()[:80] for k in
                               ("day", "kind", "from_stage", "to_stage", "from_label", "to_label")})
    total = r.get("history_total", len(out["history"]))
    out["history_total"] = total if isinstance(total, int) and total >= len(out["history"]) else len(out["history"])
    return out


def completed_road_label(projs):
    """Wording for the "projects on record" link on a ZIP page whose every project is a
    completed road project, so it is not read as a current development record. None for
    any other mix: those pages keep "All N projects on record". "state" is said only when
    every source names a state Department of Transportation. Read from the plane's own
    type, lifecycle and source fields; nothing is typed per ZIP."""
    if not projs:
        return None
    for o in projs:
        if o["type"] != "Roads & infrastructure" or o["lifecycle"] != "Operating / built":
            return None
    n = len(projs)
    state = all(re.search(r"\bState\b.*Department of Transportation|Department of Transportation.*\bState\b",
                          o["source"] or "") for o in projs)
    years = sorted({o["date"][:4] for o in projs if o["date"]})
    span = (f" ({years[0]})" if len(years) == 1 else f" ({years[0]}\u2013{years[-1]})") if years else ""
    return f'{n} completed {"state " if state else ""}road project{"s" if n != 1 else ""}{span}'


def link_projects(pages, cities, projects):
    """Point each ZIP and city card at its project page, list every project page on its ZIP
    pages' project lists, and prove every project page is linked from a page this build
    writes. Kept pages (a project that has left the cards) are linked from those lists
    only, so a page never loses its last inbound link when a newer project takes its card."""
    inbound = set()
    for p in pages.values():
        for it in p.get("dev_entities") or []:
            pr = projects.get(it.get("key"))
            if pr:
                it["project"] = pr["path"]
                it["updated"], it["updated_live"] = pr["verified_on"], False
                inbound.add(pr["key"])
    for c in cities.values():
        for it in c["reps"]:
            pr = projects.get(it.get("key"))
            if pr:
                it["project"] = pr["path"]
                it["updated"], it["updated_live"] = pr["verified_on"], False
                inbound.add(pr["key"])
    from_cards = len(inbound)
    for k, pr in projects.items():
        for z in pr["zips"]:
            if z in pages:
                pages[z].setdefault("project_list", []).append(k)
                inbound.add(k)
    for p in pages.values():
        lab = completed_road_label([projects[k] for k in p.get("project_list") or [] if k in projects])
        if lab:
            p["project_list_label"] = lab
    orphans = [k for k, pr in projects.items() if not pr["held"] and k not in inbound]
    if orphans:
        sys.exit(f"ERROR: {len(orphans)} project page(s) would have no link from any ZIP or city "
                 f"page, e.g. {orphans[:3]} — the plane and its pages disagree")
    return from_cards


def assemble(d, now_iso):
    """zip -> {name, state, county, dev_indexable, ln[], gn[], um[], counts, rule_f, rule_d}."""
    zips = list(d["zips"])
    meta = {m["zip"]: m for m in d["meta"]}
    agency = {}
    for a in d["agency"]:                                  # one row per url; min() like the SQL
        u, ag = a.get("source_url"), a.get("agency_name") or ""
        if u is not None and (u not in agency or ag < agency[u]):
            agency[u] = ag
    retracted = {(r.get("community_id"), r.get("source_url")) for r in d["retractions"]}

    # UPCOMING MEETINGS — a faithful port of the SHIPPED client read (lib/data.js::meetings),
    # not a second definition of applicability. Same four steps, same order, same caps:
    #   resolveCommunity(zip)  -> the most-specific community CONTAINING the ZIP (zip >
    #                             neighborhood > city > county), by set membership on
    #                             zip_codes. Never by proximity, never by a centroid.
    #   the ancestor CHAIN     -> up to 6 parent_id hops, so a meeting on any ancestor level
    #                             cascades DOWN onto the ZIP page (the county's commission,
    #                             the city's council).
    #   sibling-exclusion      -> a county root carries EVERY city's council as
    #                             "City government (X)". Only this ZIP's own place(s) may
    #                             show, parsed from the community name exactly as the page
    #                             does it. Without this a Provo page headlines Alpine's
    #                             council — and Rule F would count it.
    #   caps                   -> 24 by date, then 12 after scoping. Same as the page.
    # The earlier draft walked DOWN from every meeting-holding community to its ZIP
    # descendants and applied NO sibling-exclusion, so it both over-attached city councils
    # and inflated the Rule F count for every multi-city county. Divergence from the shipped
    # read is the defect; this removes it.
    LEVEL_RANK = {"zip": 0, "neighborhood": 0, "city": 1, "county": 2}
    by_id = {c["id"]: c for c in d["communities"]}
    resolved = {}
    for c in d["communities"]:
        r = LEVEL_RANK.get(c.get("level"), 3)
        for z in (c.get("zip_codes") or []):
            cur = resolved.get(z)
            # deterministic tie-break on id: PostgREST returns no guaranteed order, and a
            # build that reorders its own output is not reproducible.
            if cur is None or (r, str(c["id"])) < (cur[0], str(cur[1]["id"])):
                resolved[z] = (r, c)
    mtgs_by_cid = {}
    for m in d["meetings"]:
        mtgs_by_cid.setdefault(m.get("community_id"), []).append(m)

    gov_links = {}
    for link in d.get("gov_links") or []:
        gov_links.setdefault(link.get("zip"), []).append(link)

    def places_of(community):
        base = re.sub(r"\s*\(\d{5}\)\s*$", "", community.get("name") or "")
        return [x.strip().lower() for x in base.split("/") if x.strip()]

    CITY_RE = re.compile(r"^City government \((.+)\)$")

    def meetings_for(z):
        hit = resolved.get(z)
        if not hit:
            return []
        c = hit[1]
        ids, up, hops = [c["id"]], c, 0
        while up and up.get("parent_id") and hops < 6:
            ids.append(up["parent_id"])
            up = by_id.get(up["parent_id"])
            hops += 1
        # EVERY GOVERNMENT COVERING THE ZIP, as the page reads it (lib/data.js::meetings via
        # zipGovernment): a city whose land overlaps the ZIP publishes on its own community.
        extra_names = []
        for link in gov_links.get(z, []):
            if link["community_id"] not in ids:
                ids.append(link["community_id"])
            extra_names.append((link.get("name") or "").strip().lower())
        rows = []
        for cid in ids:
            # FORWARD-DATED ONLY, asserted here rather than trusted from the fetch. The
            # network read already filters `meeting_date >= now`, but a fixture, a cached
            # payload or a future refactor of fetch_data would not - and a past meeting
            # rendered under "Upcoming public meetings" is a false statement about a public
            # body, not a display nit. Caught by the fixture, which carries a 2020 row.
            rows.extend(m for m in mtgs_by_cid.get(cid, [])
                        if (m.get("meeting_date") or "") >= meeting_cutoff(now_iso))
        rows.sort(key=lambda m: (m.get("meeting_date") or "", str(m.get("id"))))
        pl = places_of(c) + extra_names
        gov_name = {link["community_id"]: link.get("name") for link in gov_links.get(z, [])}
        keep = []
        for m in rows[:24]:                      # the page's own .limit(24)
            city = CITY_RE.match(m.get("category") or "")
            if city and city.group(1).strip().lower() not in pl:
                continue                          # another town's council — not this ZIP's
            keep.append(dict(m, government=gov_name[m.get("community_id")])
                        if m.get("community_id") in gov_name else m)
        return keep[:UM_CAP]                      # the page's own .slice(0, 12)

    plane = d.get("_dev_plane") or {}
    pages = {}
    for z in zips:
        mt = meta.get(z, {})
        rec = plane.get(z) or {}
        pages[z] = {"zip": z, "name": mt.get("name") or z, "state": mt.get("state") or "",
                    "county": mt.get("county") or "", "dev_indexable": bool(mt.get("indexable")),
                    "ln": [], "gn": [], "um": [],
                    "rule_d": bool(rec.get("rule_d")),
                    "rule_d_count": rec.get("count") if rec.get("count") is not None else 0,
                    # What the plane says about this ZIP's count (scripts/map_zip_summary.py): counted,
                    # held (not measured: count null) or absent (measured, below the Rule D bar, omitted).
                    "dev_plane_state": ("absent" if not rec else
                                        "held" if rec.get("count") is None else "counted"),
                    "dev_entities": list(rec.get("entities") or [])}
        # THE COUNTY-EQUIVALENT IS THE ROOT COMMUNITY, NAMED AS ITSELF. The short `county` field
        # is a join key, not a name: "Baltimore" is both Baltimore city and Baltimore County (two
        # governments), Alaska has boroughs and census areas, Louisiana parishes. Appending
        # " County" to it told Baltimore city residents they live in Baltimore County. Walk the
        # resolved community up parent_id to its level='county' root and use that row's name;
        # only a ZIP with no resolvable root falls back to "<county> County".
        hit = resolved.get(z)
        up, hops = (hit[1] if hit else None), 0
        while up and up.get("level") != "county" and up.get("parent_id") and hops < 6:
            up = by_id.get(up["parent_id"])
            hops += 1
        root = up if up and up.get("level") == "county" else None
        pages[z]["root_id"] = str(root["id"]) if root else ""
        pages[z]["county_label"] = ((root.get("name") or "").strip() if root else "") or (
            f"{pages[z]['county']} County" if pages[z]["county"] else "")
    for c in d["changes"]:
        p = pages.get(c.get("zip"))
        if p is None:                                      # off-registry (e.g. removed 80249)
            continue
        cat, title = c.get("category"), c.get("title") or ""
        if cat == "Local News":
            if (c.get("community_id"), c.get("source_ref")) in retracted:
                continue                                   # effective corpus, not raw
            p["ln"].append({"title": title, "url": c.get("source_ref"),
                            "date": (c.get("occurred_at") or "")[:10],
                            "weather": agency.get(c.get("source_ref"), "") == WEATHER_AGENCY})
        elif cat in GN_CATEGORIES and not title.startswith("Public meeting"):
            p["gn"].append({"title": title, "url": c.get("source_ref"),
                            "date": (c.get("occurred_at") or "")[:10], "cat": cat})
    for z in pages:
        pages[z]["um"] = meetings_for(z)
    attach_dc_listings(pages, d.get("dc_listings"), now_iso)

    for p in pages.values():
        # The url is the final tie-break. app_changes is deleted and reinserted on every ZIP
        # refresh, so two rows with the same day and title (two NWS "Flood Warning"s) can come back
        # in the other order; without a total order the page would "change" with no change.
        p["ln"].sort(key=lambda x: (x["date"], x["title"], x["url"] or ""), reverse=True)
        p["gn"].sort(key=lambda x: (x["date"], x["title"], x["url"] or ""), reverse=True)
        journalism = [x for x in p["ln"] if not x["weather"]]
        p["n_ln_journalism"], p["n_gn"] = len(journalism), len(p["gn"])
        p["n_um"] = min(len(p["um"]), UM_CAP)
        p["rule_f_count"] = p["n_ln_journalism"] + p["n_gn"] + p["n_um"]
        p["rule_f"] = p["rule_f_count"] >= RULE_F_MIN
    link_siblings(pages)
    return pages


LISTING_STATUS_ORDER = {"Proposed": 0, "Approved": 1, "Operating": 2}


def attach_dc_listings(pages, rows, now_iso):
    """Put each ZIP's stored data-center listings on its page record (p["dc_listings"]).

    The rows are map1_dc_zip_members' own 'member' rows for that ZIP (docs/zip-dc-listing.sql);
    nothing is decided here. A row older than DC_LISTING_MAX_AGE_HOURS, truncated, or not for a
    page is skipped, and that means "not printed", never "no data centers"."""
    now = datetime.fromisoformat(now_iso.replace("Z", "+00:00")) if now_iso else None
    if now is not None and now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    used = stale = trunc = 0
    for r in rows or []:
        p = pages.get(r.get("zip"))
        if p is None:
            continue
        age = _plane_age_hours(r.get("checked_at"), now)
        if age is None or age > DC_LISTING_MAX_AGE_HOURS:
            stale += 1
            continue
        if r.get("truncated") is True:
            trunc += 1
            continue
        items = [x for x in (r.get("listings") or [])
                 if isinstance(x, dict) and x.get("project_name") and safe_url(x.get("source_url"))]
        items.sort(key=lambda x: (LISTING_STATUS_ORDER.get(x.get("map_status"), 3),
                                  str(x.get("project_name")).lower(), str(x.get("source_key"))))
        if items:
            p["dc_listings"] = items
            used += 1
    if rows is not None:
        print(f"  data-center listings: {used} ZIP pages, {stale} skipped as older than "
              f"{DC_LISTING_MAX_AGE_HOURS}h, {trunc} skipped as truncated", flush=True)


def link_siblings(pages):
    """Give every ZIP page a deterministic set of in-county sibling links.

    THE PROBLEM THIS SOLVES: every one of the ~12,722 generated documents was an
    ORPHAN. Measured before this change - 78617 and 01002 each carried ZERO links to
    another /community/ page, and the only anchors in the initial HTML were outbound
    rel="nofollow" source records. A corpus that large, reachable only by sitemap, is
    the classic way a site never gets fully crawled: a sitemap is a hint, an internal
    link is the actual crawl path, and orphan pages are routinely left unindexed.

    IT IS A RING, NOT A "TOP N", AND THAT IS THE WHOLE POINT. Listing the first N ZIPs
    of each county would make those N hubs and leave every other ZIP exactly as
    orphaned as before - the same defect, wearing a fix. Sorting the county's ZIPs and
    giving each one the NEXT SIB_CAP entries with wraparound makes the county a single
    strongly-connected cycle, so every page has in-degree >= 1 and a crawler entering
    anywhere reaches all of it.

    Grouped on (state, county) rather than county alone: county names repeat across
    states (Benton, Washington, Montgomery), and merging them would link residents to
    another state's pages - the same wrong-geography error the ingest side keeps
    hitting. A ZIP whose meta carries no county gets NO siblings: absent stays absent,
    never guessed.

    Deterministic by construction (sorted input, positional slice), because the build
    is asserted byte-identical across two runs.
    """
    groups = {}
    for z, p in pages.items():
        # Grouped by the ROOT community, never by (state, county name): Baltimore city and
        # Baltimore County share the name "Baltimore" and are different governments.
        if p["county"] and p["state"]:
            groups.setdefault((p["state"], p.get("root_id") or p["county"]), []).append(z)
    for zs in groups.values():
        zs.sort()
        n = len(zs)
        for i, z in enumerate(zs):
            ring = [zs[(i + k) % n] for k in range(1, min(SIB_CAP, n - 1) + 1)]
            pages[z]["siblings"] = [{"zip": s, "name": pages[s]["name"]} for s in ring]


# ---------------------------------------------------------------- render
def _card_updated(it):
    """' · Last updated: <day>' for a card whose project has a page (the plane's as_of)."""
    lu = last_updated(it.get("updated"), True, bool(it.get("updated_live")))
    return f' <span class="quiet">{lu}</span>' if lu else ""


def _card_title(it, t, u):
    """A card with a project page links its name there (a real, crawlable link); the
    official record stays one click away beside it. Without a page, the name links to the
    record, as before."""
    if it.get("project"):
        return f'<a href="{esc(it["project"])}">{t}</a>'
    return f'<a href="{esc(u)}" rel="nofollow noopener">{t}</a>'


def _card_source(it, u):
    if it.get("project"):
        return f' <a href="{esc(u)}" rel="nofollow noopener">official record</a>'
    return ""


def _dev_items(items):
    """Rule D cards. Omitted entirely when the plane did not qualify the ZIP —
    this function never invents an absence sentence."""
    if not items:
        return ""
    li = []
    for it in items:
        t, u = esc(it.get("title") or ""), safe_url(it.get("url"))
        if not t or not u:
            continue
        bits = [x for x in (it.get("type"), it.get("lifecycle")) if x]
        when = esc(it.get("date") or "")
        inner = _card_title(it, t, u)
        if bits:
            inner += f' <span class="quiet">{esc(" · ".join(bits))}</span>'
        if when:
            inner += f" <time>{when}</time>"
        inner += _card_updated(it) + _card_source(it, u)
        li.append(f"<li>{inner}</li>")
    if not li:
        return ""
    return f'<section class="zsec"><h2>Development</h2><ul>' + "".join(li) + "</ul></section>"


# ── DATA-CENTER LISTINGS (2026-11-14) ─────────────────────────────────────────────────────
# The words below are lib/templates.js's (listingSourceWord, browsingStatusLabel for a listing,
# listingLinkNote, thirdPartyListingNote). test/zip-page-dc-listings.test.mjs runs both on the same
# rows and fails if they differ. A listing is its publisher's own record, not an official filing.
def listing_source_word(x):
    w = str(x.get("raw_status") or x.get("normalized_status") or "").strip()
    return re.sub(r"\s+", " ", re.sub(r"_+", " ", w)).lower()


def listing_status_label(x):
    raw = str(x.get("map_status") or "").strip()
    word = listing_source_word(x)
    same = bool(word) and word.lower() == raw.lower()
    return (raw + " · " if raw else "") + ("listed as " + word if word and not same else "third-party listing")


def listing_link_host(href):
    try:
        h = urllib.parse.urlparse(href).hostname or ""
    except ValueError:
        return ""
    return re.sub(r"^www\.", "", h)


def listing_link_note(x, href):
    host = listing_link_host(href)
    if not host:
        return ""
    src = str(x.get("source_name") or "").strip()
    return "Opens " + host + (", the page " + src + " cites" if src else "")


def listing_note(x):
    src = str(x.get("source_name") or "a third-party source").strip()
    lic = ", " + str(x.get("source_licence")).strip() if x.get("source_licence") else ""
    st = listing_source_word(x) or str(x.get("map_status") or "").strip().lower()
    dev = x.get("developer_or_operator")
    return (("Listed as " + st + " by ") if st else "Listed by ") + src + lic + ", a third-party source." \
        + " Not an official application, approval or permit; no official filing has been verified." \
        + (" Developer or operator named by the source: " + str(dev).strip() + "." if dev else "")


def _dc_listing_items(items, z):
    """The ZIP's data-center listings, as Map 1 draws them. Omitted when there are none or the
    stored row was not usable: this function never prints an absence sentence. Its own class
    beside zsec, and a lead paragraph before the list, so the live proof
    (scripts/prove-zip-pages-live.mjs) never counts it as an Alerts section."""
    li = []
    for x in items[:DC_LISTING_CAP]:
        u = safe_url(x.get("source_url"))
        name = esc(x.get("project_name") or "")
        if not u or not name:
            continue
        note = listing_link_note(x, u)
        li.append(f'<li><a href="{esc(u)}" rel="nofollow noopener">{name}</a>'
                  f' <span class="quiet">{esc(listing_status_label(x))}</span>'
                  + (f' <span class="quiet">{esc(note)}</span>' if note else "")
                  + f'<br><span class="quiet">{esc(listing_note(x))}</span></li>')
    if not li:
        return ""
    more = len(items) - len(li)
    tail = (f'<p class="quiet"><a href="/map/{esc(z)}/">{more} more data-center listing'
            f'{"s" if more != 1 else ""} on the development map for {esc(z)}</a></p>' if more > 0 else "")
    return ('<section class="zsec zdcl"><h2>Data-center listings</h2>'
            '<p class="quiet">Data centers that third-party sources list in this ZIP, as drawn on the '
            'development map. These are the sources\' own listings, not official filings.</p>'
            '<ul>' + "".join(li) + '</ul>' + tail + '</section>')


# A weather alert's stored URL is the NWS API (raw GeoJSON, and a 404 once the API forgets the alert), so the
# crawlable list opens the readable NWS forecast page for the page's own ZIP instead - the same rule, host and page
# as lib/templates.js (recordHref); test/card-link-kinds.test.mjs fails if the two drift. The stored source_ref is
# untouched. A page worded as the alert would be false: the NWS ZIP page shows the ZIP's CURRENT hazards, which are
# not necessarily this alert, so the link carries a plain note saying what it opens.
WEATHER_ZIP_PAGE = "https://forecast.weather.gov/zipcity.php?inputstring="
WEATHER_NOTE = "Weather.gov forecast for this ZIP (may not list this alert)"


def _weather_host(u):
    """The same test lib/templates.js applies (the PARSED host, lower-cased, trailing dot dropped): a stored
    api.weather.gov URL is a weather alert whatever the alerts table calls its agency."""
    try:
        pu = urllib.parse.urlparse((u or "").strip())
        h = (pu.hostname or "").lower().rstrip(".")
    except ValueError:
        return False
    return pu.scheme in ("http", "https") and h == WEATHER_AGENCY


# ---- Government notices on the ZIP page (what is listed, and in what order) --------------------------
# A notice is left out only when the SAME item is already listed under Upcoming public meetings (same
# record link AND same title). A county that files every calendar event as both a meeting and a notice
# otherwise fills the notices list with copies of the meetings list. Distinct notices that happen to
# share a generic link keep their own titles, so they stay.
def _norm_title(t):
    return re.sub(r"\s+", " ", (t or "").strip().lower())


def _held_case_ids():
    """Case ids the connector holds as unverified (registry county_cases[].hold_cases), the SAME list the
    map path reads, so a held case is never shown as a current proposal through the notice path either.
    The stored notice rows stay; only this display leaves them out."""
    try:
        reg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "supabase", "functions", "get-address-report", "jurisdiction-registry.json")))
    except (OSError, ValueError):
        return ()
    return tuple(h["case_id"].lower() for e in reg.get("county_cases") or [] for h in e.get("hold_cases") or [] if h.get("case_id"))


def gn_for_display(gn, um_items, today):
    """-> (shown, rest). `date` on a notice is the record's own date: a publication date for most, the event
    date for a calendar event, so a future date is never treated as a publication date. Order shown:
    notices dated within the next 30 days (soonest first), then notices already dated (newest first).
    Everything else, including hearings and deadlines further out, is `rest` and is listed under a
    "Show all" control, so nothing eligible is unreachable."""
    held = _held_case_ids()
    shown_um = {(it.get("url") or "", _norm_title(it.get("title"))) for it in um_items}
    elig = []
    for x in gn:
        blob = f'{x.get("title") or ""} {x.get("url") or ""}'.lower()
        if any(h in blob for h in held):
            continue
        if (x.get("url") or "", _norm_title(x.get("title"))) in shown_um:
            continue
        elig.append(x)
    horizon = (datetime.strptime(today, "%Y-%m-%d") + timedelta(days=30)).strftime("%Y-%m-%d")
    near = sorted((x for x in elig if today < (x.get("date") or "") <= horizon), key=lambda x: (x["date"], x["title"], x.get("url") or ""))
    past = sorted((x for x in elig if (x.get("date") or "") <= today), key=lambda x: (x["date"], x["title"], x.get("url") or ""), reverse=True)
    far = sorted((x for x in elig if (x.get("date") or "") > horizon), key=lambda x: (x["date"], x["title"], x.get("url") or ""))
    first = near + past
    if not first:                      # only far-out items: still list them, never "no notices"
        return far[:GN_CAP], far[GN_CAP:]
    return first[:GN_CAP], first[GN_CAP:] + far


def _items(items, heading, empty, kind, zip_code="", rest=None):
    if not items:
        return f'<section class="zsec"><h2>{esc(heading)}</h2><p class="quiet">{esc(empty)}</p></section>'
    li = [_item_li(it, kind, zip_code) for it in items]
    more = ""
    if rest:
        more = (f'<details class="zall"><summary>Show all {len(items) + len(rest)} {esc(heading.lower())}</summary><ul>'
                + "".join(_item_li(it, kind, zip_code) for it in rest) + "</ul></details>")
    return (f'<section class="zsec"><h2>{esc(heading)}</h2><ul>' + "".join(li) + "</ul>" + more + "</section>")


def _item_li(it, kind, zip_code=""):
    t, u = esc(it["title"]), safe_url(it.get("url"))
    note = ""
    if kind == "wx" or _weather_host(it.get("url")):
        u = WEATHER_ZIP_PAGE + zip_code if re.fullmatch(r"[0-9]{5}", zip_code or "") else None
        note = f' <span class="quiet">{esc(WEATHER_NOTE)}</span>' if u else ""
    when = esc(it.get("date") or "")
    inner = f'<a href="{esc(u)}" rel="nofollow noopener">{t}</a>{note}' if u else t
    badge = ' <span class="mtg-cancelled">Cancelled</span>' if it.get("cancelled") is True else ""
    return f'<li>{inner}{badge}{f" <time>{when}</time>" if when else ""}</li>'


OG_IMAGE = f"{BASE}/og-default.png"
# ONE stylesheet tag for every generated page type (ZIP and city), so its cache key is
# written once and test/lib-cache-keys.test.mjs keeps seeing exactly one generator tag.
APP_CSS_LINK = ('<link rel="stylesheet" href="/layout.css?v=0a9f8b10">\n'
                '<link rel="stylesheet" href="/app.css?v=409c0e59">\n')


# The static pages (city, project, project list, guide and area hub) load no script, so they
# carry the site's own header and footer as plain HTML, taken from partials/shell.html by
# development_pages.site_chrome() (the dossier pages use the same copy). Share stays hidden
# (no script to run it); Sign in is a plain link back to this page. Founder, 2026-11-15: the
# guide page Google showed had no header, no footer and no page width.
# Developer comments in partials/shell.html are left out: they carry dates and notes that are
# not page content and would ship in ~26,000 pages.
_NO_COMMENTS = re.compile(r"\s*<!--.*?-->", re.S)
STATIC_HEADER = _NO_COMMENTS.sub("", dvp.SITE_HEADER)
STATIC_FOOTER = _NO_COMMENTS.sub("", dvp.SITE_FOOTER.split('\n<div class="overlay"', 1)[0])
STATIC_CSS_TEXT = (
    dvp.CHROME_CSS
    + 'body{margin:0;background:var(--bg,#f4f6f4)}\n'
    '#hs-ssr{box-sizing:border-box;max-width:860px;margin:0 auto;padding:28px 20px 48px;'
    'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;'
    'font-size:16px;line-height:1.6;color:var(--ink,#16211c)}\n'
    '#hs-ssr h1{font-size:30px;line-height:1.2;margin:4px 0 12px}\n'
    '#hs-ssr h2{font-size:21px;line-height:1.3;margin:0 0 8px}\n'
    '#hs-ssr h3{font-size:16px;margin:18px 0 6px}\n'
    '#hs-ssr p{margin:0 0 10px}\n'
    '#hs-ssr ul{margin:0 0 10px;padding-left:22px}\n'
    '#hs-ssr li{margin:3px 0}\n'
    '#hs-ssr a{color:var(--green-deep,#1f6b45)}\n'
    '#hs-ssr .eyebrow{font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;'
    'color:var(--ink-3,#83918a);margin:0 0 6px}\n'
    '#hs-ssr .zsec{margin:28px 0 0}\n'
    '#hs-ssr .quiet{border:0;padding:0;margin:0;background:none;'
    'font-size:13px;color:var(--ink-3,#83918a)}\n'
    '#hs-ssr p.quiet{margin-top:28px}\n'
    '#hs-ssr dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:0}\n'
    '#hs-ssr dt{font-weight:600;color:var(--ink-2,#4a5a52)}#hs-ssr dd{margin:0}\n'
    '#hs-ssr form label{font-weight:600;margin-right:6px}\n'
    '#hs-ssr input{font:inherit;padding:8px 10px;border:1px solid var(--line,#e4e8e4);'
    'width:9em;max-width:100%}\n'
    '#hs-ssr button{font:inherit;font-weight:600;padding:8px 14px;border:0;'
    'background:var(--green-deep,#1f6b45);color:#fff;cursor:pointer}\n'
    '@media (max-width:620px){#hs-ssr{padding:20px 16px 40px}#hs-ssr h1{font-size:25px}}\n')
# One shared, content-addressed file (not inlined): inlined, these rules added ~11 KB to each of
# ~26,000 project pages and pushed the artifact past the Pages budget. guides/ is a generated tree.
STATIC_CSS_PATH = f"guides/page.{hashlib.sha256(STATIC_CSS_TEXT.encode('utf-8')).hexdigest()[:8]}.css"
STATIC_CSS = f'<link rel="stylesheet" href="/{STATIC_CSS_PATH}">\n'


def write_static_css(out_dir):
    path = os.path.join(out_dir, STATIC_CSS_PATH)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(STATIC_CSS_TEXT)


def static_body(nav, path, body):
    """<body> of a static page: the site header, the page, the site footer."""
    header = STATIC_HEADER.replace(dvp.RETURN_TOKEN, urllib.parse.quote(path, safe=""), 1)
    return (f'<body data-nav="{nav}">\n{header}\n{body}\n{STATIC_FOOTER}\n'
            '</body>\n</html>\n')


def coverage_panel(p):
    """The coverage panel for a ZIP with no Census-drawn area. Same words as shell.js
    HS.zipCoveragePanelHTML (both read lib/zip-coverage.json's copy); test/zip-coverage.test.mjs
    fails if the two ever differ. No count, no '0 projects', no empty-search sentence."""
    cov, z = p["coverage"], p["zip"]
    c = cov["copy"]
    # The nearby link is absolute on purpose: the document sets <base href="/">, so a bare
    # "#zip-nearby" would resolve to the HOME page and leave this one.
    sub = lambda t: t.replace("{zip}", z)
    return (f'<section class="zcov" id="hs-zip-coverage" data-zip-coverage="{esc(cov["mode"])}" data-zip="{esc(z)}">'
            f'<h2>{esc(sub(c["title"]))}</h2>'
            + "".join(f'<p style="margin:10px 0 0">{esc(sub(t))}</p>' for t in c["body"])
            + f'<p class="zcov-cta"><a class="inlinebtn" id="zcovAddress" href="/?near={esc(z)}#homeSearch">{esc(c["primary_cta"])}</a> '
              f'<a class="inlinebtn" id="zcovNearby" href="/community/{esc(z)}/#zip-nearby">{esc(c["secondary_cta"])}</a></p></section>')


def render(p, built):
    z, name, st = p["zip"], p["name"], p["state"]
    label = f"{name}, {st}" if st else name
    plabel = place_label(name, st, z)
    if p["rule_f"]:
        title = f"{label} — local government notices, meetings & news | HomeSignal"
        desc = (f"Government notices, upcoming public meetings and local news for ZIP {z} "
                f"({plabel}): {p['n_gn']} notices, {p['n_um']} upcoming meetings, "
                f"{p['n_ln_journalism']} local news items on record.")
    elif p.get("rule_d"):
        title = f"{label} — development records | HomeSignal"
        desc = (f"Development records on file for ZIP {z} ({plabel}): "
                f"{p.get('rule_d_count') or len(p.get('dev_entities') or [])} "
                f"distinct projects compiled from official sources.")
    else:
        title = f"{label} — local government notices, meetings & news | HomeSignal"
        desc = (f"HomeSignal tracks government notices, public meetings and local news for "
                f"ZIP {z} ({plabel}). No qualifying records on file yet — checks repeat "
                f"automatically.")
    # INDEX-ALL POLICY (founder, 2026-10-26): every generated ZIP document is index-eligible. Rule F and
    # Rule D still decide what the page SAYS (title, description, which lens leads) and which
    # measurement sitemap lists it; they never decide whether it may be indexed.
    robots = "index, follow"
    canon = f"{BASE}/community/{z}/"
    ln_show = [x for x in p["ln"] if not x["weather"]][:LN_CAP]
    wx = [x for x in p["ln"] if x["weather"]][:3]
    um_show = p["um"][:UM_CAP]
    um_items = [{"title": ((m.get("government") + ": ") if m.get("government") else "") + (m.get("title") or ""),
                 "url": m.get("source_url"),
                 "date": (m.get("meeting_date") or "")[:10],
                 "cancelled": m.get("is_cancelled") is True} for m in um_show]

    gn_shown, gn_rest = gn_for_display(p["gn"], um_items, datetime.now(timezone.utc).strftime("%Y-%m-%d"))

    county_bit = f" in {esc(p['county_label'])}" if p.get("county_label") else ""
    lead = ("Development records, government notices, public meetings and local news"
            if p.get("rule_d") else
            "Government notices, public meetings and local news")
    cov = p.get("coverage")
    if cov:
        # A ZIP with no Census-drawn area (lib/zip-coverage.json). Title and description are the
        # founder's patterns; robots stays the usual Rule F decision (never noindex merely for
        # lacking a ZCTA). Nothing here claims a ZIP-wide map, a ZIP-wide count or a ZIP-wide
        # search: the records below are what the governments and publishers that cover this ZIP
        # have posted, and the panel says what this page cannot show.
        title = cov["copy"]["page_title"].replace("{zip}", z)
        desc = cov["copy"]["meta_description"].replace("{zip}", z)
        lead = ("Government notices, public meetings and local news from the governments and "
                "publishers that cover")
    # Usable links in the INITIAL HTML (Step 12). Internal, crawlable, no JavaScript: the
    # ZIP's own development/map page and the site root. Deliberately NOT the legacy
    # community.html?zip= URL — that page canonicalises here, so linking to it from here
    # would re-create the duplicate-identity ambiguity this unit removes.
    links = (f'<nav class="zsec"><a href="/map/{esc(z)}/">'
             f'Development &amp; permits map for {esc(z)}</a> · '
             f'<a href="/">HomeSignal home</a> · '
             f'<a href="/how-it-works.html">How HomeSignal works</a></nav>')
    if cov:
        # No ZIP map exists for this ZIP, so no link to one; the address search is the way in.
        links = (f'<nav class="zsec"><a href="/?near={esc(z)}#homeSearch">Search an address near {esc(z)}</a> · '
                 f'<a href="/">HomeSignal home</a> · '
                 f'<a href="/how-it-works.html">How HomeSignal works</a></nav>')
    # The sibling block goes AFTER that nav and carries a DIFFERENT class, deliberately.
    # scripts/prove-zip-pages-live.mjs scrapes `<nav class="zsec">[\s\S]*?</nav>` and takes
    # the FIRST match to assert the page's usable internal links; a second zsec nav placed
    # above would steal that match and redden the daily production monitor. And
    # `<section class="zsec"><h2>` is how the control classifier counts real content
    # sections - reusing it here would let an empty Alerts page satisfy that proof
    # vacuously, weakening a check rather than adding one.
    sibs = p.get("siblings") or []
    if sibs:
        where = f"{esc(p['county_label'])}, {esc(st)}" if st else esc(p["county_label"])
        items = "".join(f'<li><a href="/community/{esc(s["zip"])}/">{esc(s["name"])}</a></li>'
                        for s in sibs)
        nearby_id = ' id="zip-nearby"' if cov else ""
        sib_note = ZIP_PARTIAL_COUNTY_NOTES.get(z)
        sib_head = esc(sib_note["sibling_heading"]) if sib_note else f"More ZIP codes in {where}"
        links += (f'<nav class="zsib"{nearby_id} aria-label="More ZIP codes in this county">'
                  f'<h2>{sib_head}</h2><ul>{items}</ul></nav>')
    elif cov:
        # The panel's "Search nearby ZIPs" link needs somewhere to land even when the county
        # offers no sibling ZIP.
        links += ('<nav class="zsib" id="zip-nearby" aria-label="Search nearby ZIPs">'
                  '<h2>Search nearby ZIPs</h2><p><a href="/#homeSearch">Search another ZIP code or an address</a></p></nav>')
    # UP to the city page (SEO plan step 10: City -> ZIP -> Project). Only a city page
    # that exists is linked; its own class, for the same reason as zsib above.
    cts = p.get("cities") or []
    if cts:
        items = "".join(
            f'<li><a href="{esc(city_path(c))}">Development across {esc(c["place"])}, '
            f'{esc(c["state"])}</a> <span class="quiet">{c["count"]} projects in '
            f'{len(c["zips"])} ZIP codes</span></li>' for c in cts)
        links += (f'<nav class="zcity" aria-label="City development pages">'
                  f'<h2>City development</h2><ul>{items}</ul></nav>')
    # Every project page on this ZIP, including ones that have left the cards above. Its
    # own class: the first `zsec` nav is the one prove-zip-pages-live.mjs reads.
    npl = len(p.get("project_list") or [])
    if npl:
        lab = p.get("project_list_label")
        text = (f'{esc(lab)} on record in {esc(z)}' if lab
                else f'All {npl} project{"s" if npl != 1 else ""} on record in {esc(z)}')
        links += (f'<nav class="zproj" aria-label="Projects on record"><a href="'
                  f'{project_list_path(z)}">{text}</a></nav>')
    # Development dossiers that touch this ZIP (reviewed, published; scripts/development_pages.py).
    dvs = p.get("dossiers") or []
    if dvs:
        links += ('<nav class="zdev" aria-label="Developments"><h2>Developments HomeSignal follows here</h2><ul>'
                  + "".join(f'<li><a href="{esc(u)}">{esc(n)}</a></li>' for n, u in dvs) + '</ul></nav>')
    body = (
        f'<main id="hs-ssr"><header><p class="eyebrow">Activity</p>'
        f'<h1>{esc(z)} · {esc(plabel)}</h1>'
        + (f'<p>{lead} ZIP {esc(z)}{county_bit}.</p></header>' + coverage_panel(p)
           if cov else
           (f'<p>{lead} for ZIP {esc(z)}.</p>'
            f'<p class="quiet zspan">{esc(ZIP_PARTIAL_COUNTY_NOTES[z]["disclosure"])}</p></header>'
            if z in ZIP_PARTIAL_COUNTY_NOTES else
            f'<p>{lead} that apply to the whole of '
            f'ZIP {esc(z)}{county_bit}.</p></header>'))
        + ("" if cov else _dev_items(p.get("dev_entities") or []))
        + ("" if cov else _dc_listing_items(p.get("dc_listings") or [], z))
        + _items(gn_shown, "Government notices",
                 "No government notices on file for this ZIP yet.", "gn", rest=gn_rest)
        + _items(um_items, "Upcoming public meetings",
                 "No upcoming public meetings on file for this ZIP yet.", "um")
        + _items(ln_show, "Local news",
                 "No qualifying local news on file for this ZIP yet.", "ln")
        + (_items(wx, "Weather alerts", "", "wx", z) if wx else "")
        + f'<p class="quiet">Compiled from official public records on '
          f'<time datetime="{esc(built)}">{esc(built)}</time>. Every item links to its '
          f'source record{", except weather alerts, which link to the National Weather Service forecast for this ZIP" if wx else ""}; '
          f'nothing on this page is generated or inferred.</p>'
        + links
        + '</main>')

    return (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n"
        '<meta charset="UTF-8">\n'
        # The document lives at /community/<zip>/, two levels deep, while the shared app
        # resolves several URLs RELATIVELY - shell.js fetches 'partials/shell.html' and
        # HS.navHref emits bare 'development-map.html?zip='. Without a base those resolve
        # under /community/<zip>/ and 404, which crashed hydration with
        # "Cannot read properties of null (reading 'addEventListener')" when the shell
        # partial came back as a 404 page. One <base> fixes every relative URL at once and
        # is scoped to the generated documents. The only href="#" in partials/shell.html
        # carries onclick=...return false, so it never navigates and is unaffected.
        '<base href="/">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        f'<meta name="robots" content="{robots}" id="robots-meta">\n'
        f"<title>{esc(title)}</title>\n"
        f'<meta name="description" content="{esc(desc)}">\n'
        f'<link rel="canonical" href="{esc(canon)}">\n'
        # SHARING. The homepage carried Open Graph tags and the generated ZIP documents did
        # not, so every link a resident pasted into Messages, Slack, Facebook or LinkedIn
        # rendered bare — on the 8,180 pages the whole service is meant to spread through.
        # og:image is ABSOLUTE because social crawlers do not resolve relative URLs (and do
        # not read <base>); it is same-origin, so the document's own img-src 'self' is
        # unaffected. og:type is "website", not "article": these documents are standing
        # per-ZIP pages that are rewritten every build, not dated posts.
        f'<meta property="og:type" content="website">\n'
        f'<meta property="og:site_name" content="HomeSignal">\n'
        f'<meta property="og:locale" content="en_US">\n'
        f'<meta property="og:title" content="{esc(title)}">\n'
        f'<meta property="og:description" content="{esc(desc)}">\n'
        f'<meta property="og:url" content="{esc(canon)}">\n'
        f'<meta property="og:image" content="{esc(OG_IMAGE)}">\n'
        f'<meta name="twitter:card" content="summary_large_image">\n'
        f'<meta name="twitter:title" content="{esc(title)}">\n'
        f'<meta name="twitter:description" content="{esc(desc)}">\n'
        f'<meta name="twitter:image" content="{esc(OG_IMAGE)}">\n'
        '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; base-uri \'self\'; '
        "object-src 'none'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; "
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; connect-src 'self' "
        'https://qwnnmljucajnexpxdgxr.supabase.co wss://qwnnmljucajnexpxdgxr.supabase.co; '
        # frame-src/child-src 'self': the ZIP page's map is a same-origin iframe of
        # development-map.html, shown to every visitor since 2026-10-02 (it was signed-in
        # only before). lib/map.js and the Esri/jsDelivr widening PCM-4 added are both gone.
        'frame-src \'self\'; child-src \'self\'; '
        'form-action \'self\'">\n'
        + APP_CSS_LINK + '</head>\n'
        # data-nav="explore": this document loads the shared shell, and the public ZIP page
        # is an Explore child (founder navigation plan v3), the same identity community.html
        # declares. The city/project/project-list/guide families below carry no shell.
        # data-explore="activity": it is the Activity page in the Explore dropdown, as
        # community.html is (founder, 2026-10-02).
        f'<body data-nav="explore" data-zip="{esc(z)}" data-explore="activity">\n{body}\n'
        '<template id="hs-content"><div class="page" id="commPage"></div></template>\n'
        '<script src="/config.js"></script>\n<script src="/seed/delvalle.js"></script>\n'
        '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3" integrity="sha384-dl/4LkSyQ4uEucc48NM6VDZLAjLLq9yMzZ5JLXumBq7Ld33XBof73hseOqPhO89+" crossorigin="anonymous"></script>\n'
        # zip-authoritative.js is the CANONICAL OWNER of ZIP geography semantics and this
        # document is its second consumer: lib/data.js::rpcAllRows classifies
        # app_projects_for_zip's {unavailable, zip_geography_status} envelope through
        # HS.zipAuthOutcome, and the Development section renders HS.zipAuthUnmeasuredFact
        # instead of an absence sentence. Same parity rule as gov-notice-copy.js below —
        # both hosts run ONE runtime, so a dependency added to community.html alone breaks
        # this one. Fails CLOSED if absent (outcome 'unavailable', no absence claim).
        '<script src="/lib/zip-authoritative.js?v=20261029a"></script>\n'
        '<script src="/lib/data.js?v=a09f47cd"></script>\n<script src="/lib/topic-prefs.js?v=d6564e56"></script>\n'
        '<script src="/lib/generated/source-notes.js?v=d664d5de"></script>\n<script src="/lib/templates.js?v=142b24fd"></script>\n<script src="/lib/impact.js"></script>\n'
        # lib/project-type.js: the canonical Development Type (pure — no DOM, no map runtime).
        # The Development & Growth Type badge reads HS.canonicalProjectType from it. Same parity
        # rule as the files around it: both hosts run ONE runtime. lib/map.js stays OFF (§5a).
        '<script src="/lib/project-type.js?v=3d3751bf"></script>\n'
        # gov-notice-copy.js MUST load before community-page.js: the shared runtime calls
        # HS.govNoticeCopy.build() for a ZIP with no notices, and this document is the other
        # host of that same runtime. It was added to community.html alone, so every generated
        # page threw "Cannot read properties of undefined (reading 'build')" the moment a
        # sampled ZIP had zero notices - which is what turned the Pages build gate red
        # (run 33929420398, ZIPs 01001 and 01002). Parity with community.html is asserted by
        # test/zip-page-shared-runtime.test.mjs so the next shared dependency cannot ship to
        # one host only.
        '<script src="/lib/premium-waitlist.js?v=3cb9baaf"></script>\n'
        '<script src="/lib/community-request.js?v=e1d9c7d7"></script>\n'
        '<script src="/shell.js?v=92aa00b7"></script>\n'
        '<script src="/lib/gov-notice-copy.js"></script>\n'
        '<script src="/lib/coverage-copy.js"></script>\n'
        '<script src="/lib/water-rights.js?v=add4200a"></script>\n'
        '<script src="/lib/project-page-link.js?v=20261126a"></script>\n'
        '<script src="/lib/community-page.js?v=99d04724"></script>\n'
        "</body>\n</html>\n")


# ---------------------------------------------------------------- city pages (plan step 9)
def city_path(c):
    return f"/city/{c['state'].lower()}/{c['slug']}/"


def link_cities(pages, cities):
    """Attach each city page to the ZIP pages it groups (the ZIP -> city up-link)."""
    for key in sorted(cities):
        c = cities[key]
        for z in c["zips"]:
            if z in pages:
                pages[z].setdefault("cities", []).append(c)


def _mix(items, heading):
    li = "".join(f"<li>{esc(x['label'])} <span class=\"quiet\">{x['n']}</span></li>"
                 for x in items)
    return f'<section class="zsec"><h2>{esc(heading)}</h2><ul>{li}</ul></section>'


def render_city(c, pages, built):
    """One city Development page. Static HTML, no scripts: everything it says is in the
    plane, and every project links to its official source record."""
    place, st, n = c["place"], c["state"], c["count"]
    label = f"{place}, {st}"
    nz = len(c["zips"])
    # A held ZIP (no Census boundary, so it can never be measured; Fix 4) is named on the page
    # but never counted, so the sentences say how many ZIP codes the count actually covers.
    counted = nz - len([z for z in c["held_zips"] if z in c["zips"]])
    across = (f"the {nz} ZIP codes named {place}" if counted == nz else
              f"{counted} of the {nz} ZIP codes named {place}")
    top = ", ".join(f"{x['label'].lower()} {x['n']}" for x in c["type_mix"][:3])
    title = f"Development in {label} — {n} projects on record | HomeSignal"
    desc = (f"{n} development projects on file across {counted} ZIP codes in {label}, "
            f"compiled from official records ({top}).")
    canon = f"{BASE}{city_path(c)}"
    reps = []
    for it in c["reps"]:
        bits = [x for x in (it.get("type"), it.get("lifecycle")) if x]
        inner = _card_title(it, esc(it["title"]), it["url"])
        if bits:
            inner += f' <span class="quiet">{esc(" · ".join(bits))}</span>'
        if it.get("date"):
            inner += f' <time>{esc(it["date"])}</time>'
        inner += _card_updated(it) + _card_source(it, it["url"])
        if it.get("zip") and it["zip"] in pages:
            inner += f' <a href="/community/{esc(it["zip"])}/">ZIP {esc(it["zip"])}</a>'
        reps.append(f"<li>{inner}</li>")
    zli = []
    for z in c["zips"]:
        pg = pages.get(z)
        if not pg:
            continue
        note = ""
        if z in c["held_zips"]:
            note = ' <span class="quiet">no mapped area — not counted</span>'
        elif pg.get("rule_d"):
            note = f' <span class="quiet">{pg.get("rule_d_count")} projects</span>'
        zli.append(f'<li><a href="/community/{esc(z)}/">{esc(pg["name"])}</a>{note}</li>')
    body = (
        f'<main id="hs-ssr"><header><p class="eyebrow"><a href="/">HomeSignal</a> · '
        f'City development</p>'
        f'<h1>Development in {esc(label)}</h1>'
        f'<p>{n} distinct development projects on file across {esc(across)}. A project '
        f'that appears in more than one of these ZIP codes is counted once.</p></header>'
        + _mix(c["type_mix"], "Project types")
        + _mix(c["lifecycle_mix"], "Where projects stand")
        + (f'<section class="zsec"><h2>Recent projects</h2><ul>{"".join(reps)}</ul></section>'
           if reps else "")
        + f'<nav class="zsib" aria-label="ZIP codes in {esc(place)}">'
          f'<h2>ZIP codes in {esc(label)}</h2><ul>{"".join(zli)}</ul></nav>'
        + f'<p class="quiet">ZIP codes are grouped by the place name on their HomeSignal '
          f'page, which follows the postal name and can differ from city limits. Compiled '
          f'from official public records on <time datetime="{esc(built)}">{esc(built)}</time>. '
          f'Every project links to its source record; nothing on this page is generated '
          f'or inferred.</p>'
        + '<nav class="zsec"><a href="/">HomeSignal home</a> · '
          '<a href="/how-it-works.html">How HomeSignal works</a> · '
          f'<a href="{GUIDE_WHAT}">What is being built near me?</a></nav>'
        + '</main>')
    return (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n"
        '<meta charset="UTF-8">\n<base href="/">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        '<meta name="robots" content="index, follow">\n'
        f"<title>{esc(title)}</title>\n"
        f'<meta name="description" content="{esc(desc)}">\n'
        f'<link rel="canonical" href="{esc(canon)}">\n'
        f'<meta property="og:type" content="website">\n'
        f'<meta property="og:site_name" content="HomeSignal">\n'
        f'<meta property="og:locale" content="en_US">\n'
        f'<meta property="og:title" content="{esc(title)}">\n'
        f'<meta property="og:description" content="{esc(desc)}">\n'
        f'<meta property="og:url" content="{esc(canon)}">\n'
        f'<meta property="og:image" content="{esc(OG_IMAGE)}">\n'
        f'<meta name="twitter:card" content="summary_large_image">\n'
        '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; '
        "base-uri 'self'; object-src 'none'; img-src 'self' data:; font-src 'self'; "
        "style-src 'self' 'unsafe-inline'; script-src 'none'; form-action 'self'\">\n"
        + APP_CSS_LINK + STATIC_CSS + '</head>\n'
        + static_body("city", city_path(c), body))


def build_cities(cities, pages, out_dir, built, state=None):
    written = 0
    for key in sorted(cities):
        c = cities[key]
        if not CITY_KEY_RE.match(key):
            sys.exit(f"ERROR: city key refused: {key!r}")
        missing = [z for z in c["zips"] if z not in pages]
        if missing:
            sys.exit(f"ERROR: city {key} names non-canonical ZIPs {missing[:5]}")
        d = os.path.join(out_dir, "city", c["state"].lower(), c["slug"])
        os.makedirs(d, exist_ok=True)
        doc = render_city(c, pages, ps.BUILD_DAY_TOKEN)
        if state is not None:
            state.add(city_path(c), doc)
        open(os.path.join(d, "index.html"), "wb").write(doc.replace(ps.BUILD_DAY_TOKEN, built).encode("utf-8"))
        written += 1
    return written


def _head(title, desc, canon, og_type="website", robots="index, follow", ld=None):
    return (
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n"
        '<meta charset="UTF-8">\n<base href="/">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        f'<meta name="robots" content="{robots}">\n'
        f"<title>{esc(title)}</title>\n"
        f'<meta name="description" content="{esc(desc)}">\n'
        f'<link rel="canonical" href="{esc(canon)}">\n'
        f'<meta property="og:type" content="{og_type}">\n'
        f'<meta property="og:site_name" content="HomeSignal">\n'
        f'<meta property="og:locale" content="en_US">\n'
        f'<meta property="og:title" content="{esc(title)}">\n'
        f'<meta property="og:description" content="{esc(desc)}">\n'
        f'<meta property="og:url" content="{esc(canon)}">\n'
        f'<meta property="og:image" content="{esc(OG_IMAGE)}">\n'
        f'<meta name="twitter:card" content="summary_large_image">\n'
        '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; '
        "base-uri 'self'; object-src 'none'; img-src 'self' data:; font-src 'self'; "
        "style-src 'self' 'unsafe-inline'; script-src 'none'; form-action 'self'\">\n"
        + (_ld_json(ld) if ld else "")
        + APP_CSS_LINK + STATIC_CSS + '</head>\n')


def _ld_json(obj):
    """Structured data for search engines. A JSON data block is never executed, so the
    page still ships no script (CSP script-src 'none' stays). '<' is escaped so no value
    can close the element."""
    body = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    body = body.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return f'<script type="application/ld+json">{body}</script>\n'


MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def human_day(day):
    """2026-09-28 -> Sep 28, 2026. Anything else is returned unchanged."""
    if not DAY_RE.match(str(day or "")):
        return str(day or "")
    y, m, d = day.split("-")
    return f"{MONTHS[int(m) - 1]} {int(d)}, {y}"


LAST_UPDATED_LABEL = "Last updated"


def last_updated(day, tag=False, live=False):
    """THE one way a project's verification date is worded on every generated page:
    'Last updated: Sep 28, 2026' (a <time> element when tag=True). `day` is the project plane's
    `as_of`, the day the record was last read from its official source. It is frozen when the
    source cannot be read, so it is never the build, deploy or attempt date. Empty when unknown.
    Mirror: HS.lastUpdated in lib/templates.js (test/last-updated-standard.test.mjs)."""
    if not DAY_RE.match(str(day or "")):
        return ""
    try:
        datetime.strptime(day, "%Y-%m-%d")
    except ValueError:
        return ""
    shown = human_day(day)
    mark = ' data-lu="live"' if live else ""
    v = f'<time datetime="{esc(day)}"{mark}>{esc(shown)}</time>' if tag else esc(shown)
    return f"{LAST_UPDATED_LABEL}: {v}"


def project_list_path(z):
    return f"/community/{z}/projects/"


RELATED_CAP = 6


def related_projects(pr, pages, projects, cap=RELATED_CAP):
    """Other project pages on the same ZIP page(s), for "More projects in ...". ZIP
    membership is the site's geography (never a distance: the project data carries no
    coordinates, and generated pages make no distance claim). Tracked projects first, then
    newest date on record, then key, so the list is deterministic."""
    seen, out = {pr["key"]}, []
    for z in pr["zips"]:
        for k in (pages.get(z) or {}).get("project_list") or []:
            if k in seen or k not in projects:
                continue
            seen.add(k)
            out.append(projects[k])
    out.sort(key=lambda o: o["key"])
    out.sort(key=lambda o: o["date"], reverse=True)
    out.sort(key=lambda o: 0 if o["tracked"] else 1)
    return out[:cap], len(out)


def render_project(pr, pages, built, projects=None, neutral_related=False):
    """One project page. Static HTML; its only script element is inert structured data.
    Everything it states is in the plane: the source's own name, address, record number,
    date and status, labelled by lib/project-type.js, and the official record it came from.
    Location is the ZIP pages the project is on. `as_of` is the day the status was read;
    a project whose source can no longer be read keeps its last status and its Last updated day."""
    zips = [z for z in pr["zips"] if z in pages]
    first = pages[zips[0]]
    where = f"{first['name']}, {first['state']}" if first.get("state") else first["name"]
    kind = pr["type"] or "Development project"
    year = pr["date"][:4] if pr["date"] else ""
    addr = pr["address"]
    named = pr["title"]
    if addr and addr.lower() not in named.lower():
        named = f"{named}, {addr}"
    title = f"{named} — {kind} in {where}" + (f" ({year})" if year else "") + " | HomeSignal"
    when = f" Date on record: {pr['date']}" + (f" ({pr['date_kind']})" if pr["date_kind"] else "") \
        + "." if pr["date"] else ""
    at = f" at {addr}" if addr else ""
    desc = (f"{pr['title']}: {kind.lower()}{at} in {where}, "
            f"{pr['lifecycle'].lower()}.{when} "
            f"Linked to its source record.")
    canon = f"{BASE}{pr['path']}"
    as_of = human_day(pr["verified_on"])
    as_of_el = (f'<time datetime="{esc(pr["verified_on"])}">{esc(as_of)}</time>' if pr["verified_on"] else "")
    facts = []
    if addr:
        facts.append(("Address", esc(addr)))
    if pr["type"]:
        facts.append(("Type", esc(pr["type"])))
    stands = esc(pr["lifecycle"])
    if pr.get("status") == "Decided":
        # A decided application browses as Proposed (lib/project-type.js); say a decision exists.
        stands += ' <span class="quiet">(a decision is on record; see the agency\'s own status)</span>'
    facts.append(("Where it stands", stands))
    if pr.get("agency_status"):
        facts.append(("Agency's own status", esc(pr["agency_status"])))
    if as_of_el:
        facts.append((LAST_UPDATED_LABEL, as_of_el))
    if pr["date"]:
        d = f'<time datetime="{esc(pr["date"])}">{esc(pr["date"])}</time>'
        if pr["date_kind"]:
            d += f' <span class="quiet">({esc(pr["date_kind"])})</span>'
        facts.append(("Date on record", d))
    facts.append(("Record number", esc(pr["case"])))
    src_id = (f' <span class="quiet">({esc(pr["registry_id"])})</span>'
              if pr["source"] != pr["registry_id"] else "")
    facts.append(("Source", esc(pr["source"]) + src_id))
    facts.append(("Official record",
                  f'<a href="{esc(pr["url"])}" rel="nofollow noopener">View the source record</a>'))
    dl = "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in facts)
    zli = "".join(f'<li><a href="/community/{esc(z)}/">{esc(pages[z]["name"])}</a></li>'
                  for z in zips)
    seen, cli, city_crumb = set(), [], None
    for z in zips:
        for c in pages[z].get("cities") or []:
            if c["key"] in seen:
                continue
            seen.add(c["key"])
            if city_crumb is None:
                city_crumb = (f'{c["place"]}, {c["state"]}', city_path(c))
            cli.append(f'<a href="{city_path(c)}">Development across '
                       f'{esc(c["place"])}, {esc(c["state"])}</a>')
    city_nav = (f'<nav class="zcity" aria-label="City development">{" · ".join(cli)}</nav>'
                if cli else "")
    # Home > City > ZIP > Project, the same path the page's own links follow.
    crumbs = [("HomeSignal", "/")]
    if city_crumb:
        crumbs.append(city_crumb)
    crumbs.append((first["name"], f"/community/{zips[0]}/"))
    crumbs.append((pr["title"], pr["path"]))
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList",
          "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n,
                               "item": f"{BASE}{u}"} for i, (n, u) in enumerate(crumbs)]}
    crumb_nav = ('<nav class="zcrumb" aria-label="Breadcrumb">'
                 + " › ".join(f'<a href="{esc(u)}">{esc(n)}</a>' for n, u in crumbs[:-1])
                 + '</nav>')
    status_line = f'<p>{esc(kind)} · {esc(pr["lifecycle"])}' + (
        f' <span class="quiet">{last_updated(pr["verified_on"], True)}</span>' if as_of_el else "") + '</p>'
    # A reviewed development dossier that links this record (scripts/development_pages.py).
    status_line += "".join(f'<p>Part of <a href="{esc(u)}">{esc(n)}</a></p>' for n, u in (pr.get("part_of") or []))
    notice = ""   # no tracked/untracked wording is customer-facing; Last updated carries it
    src = esc(pr["source"])
    footer = (f'{last_updated(pr["verified_on"], True)}, from {src}\'s public records. ' if as_of_el else "")
    body = (
        f'<main id="hs-ssr">{crumb_nav}<header><p class="eyebrow"><a href="/">HomeSignal</a> · '
        f'Development project</p>'
        f'<h1>{esc(pr["title"])}</h1>'
        + (f'<p class="addr">{esc(addr)}, {esc(where)}</p>' if addr else "")
        + status_line + '</header>'
        + notice
        + f'<section class="zsec"><h2>On the record</h2><dl>{dl}</dl></section>'
        + _history_section(pr)
        + f'<section class="zsec"><h2>Where it is</h2>'
        f'<p>On the HomeSignal page for {"these ZIP codes" if len(zips) > 1 else "this ZIP code"}:</p>'
        f'<ul>{zli}</ul>'
        f'<p><a href="/map/{esc(zips[0])}/">See it on the Development map</a></p>'
        f'</section>'
        + _related_section(pr, zips, first, pages, projects, neutral_related)
        + city_nav
        + f'<p class="quiet">{footer}The name, address, record number, date '
          f'and status are the source\'s own; nothing on this page is generated or inferred.</p>'
        + '<nav class="zsec"><a href="/">HomeSignal home</a> · '
          '<a href="/how-it-works.html">How HomeSignal works</a> · '
          f'<a href="{GUIDE_CHECK}">How to check proposed development near a house</a></nav>'
        + '</main>')
    return (_head(title, desc, canon, og_type="article", ld=ld)
            + static_body("project", pr["path"], body))


def _history_section(pr):
    """Status history from the change ledger. Each line is dated by the day HomeSignal
    OBSERVED it, which is said on the page: it is not the agency's own decision date. A record
    whose ledger was not read gets no section; one read with no change says only what was seen."""
    if not pr.get("history_read"):
        return ""
    ws = pr.get("watched_since") or ""
    ws_el = f'<time datetime="{esc(ws)}">{esc(human_day(ws))}</time>' if ws else ""
    rows = []
    for ev in pr.get("history") or []:
        d = f'<time datetime="{esc(ev["day"])}">{esc(human_day(ev["day"]))}</time>'
        if ev["kind"] == "first_detected":
            what = "First seen by HomeSignal"
            if ev["to_stage"]:
                what += f'; agency status: <strong>{esc(ev["to_stage"])}</strong>'
            elif ev["to_label"]:
                what += f': {esc(ev["to_label"])}'
        else:
            bits = []
            if ev["from_stage"] or ev["to_stage"]:
                bits.append(f'Agency status changed from <strong>{esc(ev["from_stage"] or "not stated")}</strong> '
                            f'to <strong>{esc(ev["to_stage"] or "not stated")}</strong>')
            if ev["from_label"] != ev["to_label"] and (ev["from_label"] or ev["to_label"]):
                bits.append(f'HomeSignal status {esc(ev["from_label"] or "not stated")} → '
                            f'{esc(ev["to_label"] or "not stated")}')
            if not bits:
                continue
            what = "; ".join(bits)
        rows.append(f"<li>{d}: {what}</li>")
    if not rows and not ws_el:
        return ""
    total = pr.get("history_total") or len(rows)
    more = (f'<p class="quiet">Showing the {len(rows)} newest of {total} recorded changes.</p>'
            if total > len(rows) else "")
    since = (f'<p>HomeSignal has watched this record since {ws_el}.</p>' if ws_el else "")
    body = (f"<ol>{''.join(rows)}</ol>{more}" if rows
            else "<p>No status change recorded since then.</p>")
    return (f'<section class="zsec"><h2>Status history</h2>{since}{body}'
            f'<p class="quiet">Each date is the day HomeSignal saw the change in the agency\'s '
            f'public records, not necessarily the day the agency acted. Not every project moves '
            f'through every stage: an application can be withdrawn, denied, revised or paused, '
            f'and the agency\'s own status word is shown as published.</p></section>')


def _related_section(pr, zips, first, pages, projects, neutral_related=False):
    if not projects:
        return ""
    rel, total = related_projects(pr, pages, projects)
    if not rel:
        return ""
    where = esc(first["name"]) if len(zips) == 1 else "these ZIP codes"
    li = []
    for o in rel:
        bits = [x for x in (o["type"], o["lifecycle"]) if x]
        inner = f'<a href="{esc(o["path"])}">{esc(o["title"])}</a>'
        if o["address"]:
            inner += f' <span class="addr">{esc(o["address"])}</span>'
        if bits:
            inner += f' <span class="quiet">{esc(" · ".join(bits))}</span>'
        if o["date"]:
            inner += f' <time datetime="{esc(o["date"])}">{esc(o["date"])}</time>'
        if o.get("verified_on"):
            inner += f' <span class="quiet">{last_updated(o["verified_on"], True)}</span>'
        li.append(f"<li>{inner}</li>")
    more = ""
    if total > len(rel):
        more = (f'<p><a href="{project_list_path(zips[0])}">All {total + 1} projects on record '
                f'in {esc(zips[0])}</a></p>') if len(zips) == 1 else (
               "<p>" + " · ".join(f'<a href="{project_list_path(z)}">All projects on record in '
                                   f'{esc(z)}</a>' for z in zips) + "</p>")
    return (f'<section class="zsec"><h2>More projects in {where}</h2><ul>{"".join(li)}</ul>'
            f'{more}</section>')


def render_project_list(z, keys, projects, pages):
    """Every project page on one ZIP, newest first. It exists so a project that has left
    the ZIP page's cards keeps a link. INDEX-ALL POLICY (founder, 2026-10-26): it is a public
    page, so it is index-eligible and listed in the project-list family sitemap."""
    p = pages[z]
    label = place_label(p["name"], p.get("state"), z)
    rows = sorted((projects[k] for k in keys), key=lambda pr: (pr["date"], pr["key"]), reverse=True)
    li = []
    for pr in rows:
        bits = [x for x in (pr["type"], pr["lifecycle"]) if x]
        inner = f'<a href="{esc(pr["path"])}">{esc(pr["title"])}</a>'
        if pr["address"]:
            inner += f' <span class="addr">{esc(pr["address"])}</span>'
        if bits:
            inner += f' <span class="quiet">{esc(" · ".join(bits))}</span>'
        if pr["date"]:
            inner += f' <time datetime="{esc(pr["date"])}">{esc(pr["date"])}</time>'
        if pr.get("verified_on"):
            inner += f' <span class="quiet">{last_updated(pr["verified_on"], True)}</span>'
        li.append(f"<li>{inner}</li>")
    title = f"Development projects on record in {z} · {label} | HomeSignal"
    desc = (f"Every development project HomeSignal has a page for in ZIP {z} ({label}), "
            f"newest first, each linked to its official record.")
    body = (f'<main id="hs-ssr"><header><p class="eyebrow"><a href="/">HomeSignal</a> · '
            f'<a href="/community/{esc(z)}/">{esc(z)}</a></p>'
            f'<h1>Development projects on record in {esc(z)} · {esc(label)}</h1>'
            f'<p>{len(rows)} project{"s" if len(rows) != 1 else ""}, newest first.</p></header>'
            f'<section class="zsec"><ul>{"".join(li)}</ul></section>'
            f'<nav class="zsec"><a href="/community/{esc(z)}/">Back to {esc(z)} · {esc(label)}</a> · '
            + (f'<a href="{esc(map_path(z))}">Development map for {esc(z)}</a> · ' if p.get("map_summary") else "")
            + f'<a href="/">HomeSignal home</a></nav></main>')
    return (_head(title, desc, f"{BASE}{project_list_path(z)}", robots="index, follow")
            + static_body("project-list", project_list_path(z), body))


def build_projects(projects, pages, out_dir, built, state=None):
    written, nbytes = 0, 0
    for key in sorted(projects):
        pr = projects[key]
        if not PROJECT_PATH_RE.match(pr["path"]):
            sys.exit(f"ERROR: project path refused: {pr['path']!r}")
        missing = [z for z in pr["zips"] if z not in pages]
        if len(missing) == len(pr["zips"]):
            sys.exit(f"ERROR: project {key!r} names no canonical ZIP ({missing[:5]})")
        d = os.path.join(out_dir, *pr["path"].strip("/").split("/"))
        os.makedirs(d, exist_ok=True)
        doc = render_project(pr, pages, ps.BUILD_DAY_TOKEN, projects)
        if state is not None:
            # changed_on is the project page's own modification day (the existing authority for
            # its sitemap lastmod); it is also the only source-derived time that can seed it.
            # A tracked project's as_of advances daily and is bookkeeping, not a fact (see
            # page_semantics.NEUTRAL_AS_OF): its fingerprint reads the page rendered with it held.
            sem = (render_project({**pr, "as_of": ps.NEUTRAL_AS_OF}, pages, ps.BUILD_DAY_TOKEN, projects, True)
                   if pr["tracked"] and pr["as_of"] else None)
            state.add(pr["path"], doc, pr.get("changed_on") or None, sem)
        h = doc.replace(ps.BUILD_DAY_TOKEN, built).encode("utf-8")
        open(os.path.join(d, "index.html"), "wb").write(h)
        written += 1
        nbytes += len(h)
    zips_with_pages = []
    for z in sorted(pages):
        keys = pages[z].get("project_list")
        if not keys:
            continue
        d = os.path.join(out_dir, *project_list_path(z).strip("/").split("/"))
        os.makedirs(d, exist_ok=True)
        h = render_project_list(z, keys, projects, pages).encode("utf-8")
        open(os.path.join(d, "index.html"), "wb").write(h)
        nbytes += len(h)
        j = json.dumps(project_page_index(z, keys, projects), sort_keys=True,
                       separators=(",", ":")).encode("utf-8")
        open(os.path.join(d, PROJECT_INDEX_FILE), "wb").write(j)
        nbytes += len(j)
        zips_with_pages.append(z)
    # Which ZIPs have a project index. Map 1 reads this first and asks for a ZIP's
    # pages.json only when the ZIP is listed, so it never requests a file that does not
    # exist. It overwrites the committed placeholder (lib/generated/project-page-zips.json,
    # an empty list, which links nothing).
    gd = os.path.join(out_dir, "lib", "generated")
    os.makedirs(gd, exist_ok=True)
    zj = json.dumps({"v": 1, "zips": sorted(zips_with_pages)}, separators=(",", ":")).encode("utf-8")
    open(os.path.join(gd, PROJECT_ZIPS_FILE), "wb").write(zj)
    nbytes += len(zj)
    return written, nbytes


PROJECT_INDEX_FILE = "pages.json"
PROJECT_ZIPS_FILE = "project-page-zips.json"


def project_page_index(z, keys, projects):
    """/community/<zip>/projects/pages.json: which source records on this ZIP have a project
    page, keyed by the record's source_key (the id Map 1's pins carry as zip_project_ref).
    Map 1 links a pin or list row to its page only through this file, so it never guesses a
    URL. Two pages for one source_key (an old seq kept beside a re-keyed one): the tracked
    page wins, then the lower key, so the choice is deterministic."""
    out, upd = {}, {}
    for k in sorted(keys, key=lambda k: (0 if projects[k]["tracked"] else 1, k)):
        sk = k.rsplit("|", 1)[0]
        if sk not in out:
            out[sk] = projects[k]["path"]
            if DAY_RE.match(str(projects[k].get("verified_on") or "")):
                upd[sk] = projects[k]["verified_on"]   # Last updated, same day the project page shows
    return {"v": 1, "zip": z, "pages": out, "updated": upd}


# ---------------------------------------------------------------- guide pages (plan step 13)
# A small, fixed set of pages built around real research questions — never one page per
# keyword or per place (the plan's "avoid doorway-page patterns"). Each gives plain guidance
# and a real HomeSignal lookup path that works with no script: a GET form that opens the
# Development map for a ZIP, and the map's own address search. The lists on them (city pages,
# recent proposals) come from the same plane the city and project pages are built from.
GUIDE_WHAT = "/guides/what-is-being-built-near-me/"
GUIDE_CHECK = "/guides/check-proposed-development-near-a-house/"
GUIDE_RECENT_N = 12


def _zip_form(label_id):
    return (f'<form class="zsec" action="/development-map.html" method="get" role="search">'
            f'<label for="{label_id}">Your ZIP code</label> '
            f'<input id="{label_id}" name="zip" inputmode="numeric" pattern="[0-9]{{5}}" '
            f'maxlength="5" required placeholder="e.g. 78704"> '
            f'<button type="submit">Open the Development map</button></form>'
            f'<p>Have a street address? <a href="/development-map.html">Search it on the Development '
            f'map</a> and choose how far around it to look.</p>')


def _guide_nav(here):
    other = [(GUIDE_WHAT, "What is being built near me?"),
             (GUIDE_CHECK, "How do I check proposed development near a house?")]
    li = "".join(f'<li><a href="{u}">{esc(t)}</a></li>' for u, t in other if u != here)
    return f'<nav class="zsec" aria-label="Guides"><h2>More guides</h2><ul>{li}</ul></nav>'


def _page(title, desc, path, body_html, built):
    body = (body_html
            + f'<p class="quiet">Updated <time datetime="{esc(built)}">{esc(built)}</time>. '
              f'Every project HomeSignal shows links to the official record it came from.</p>'
            + '<nav class="zsec"><a href="/">HomeSignal home</a> · '
              '<a href="/how-it-works.html">How HomeSignal works</a></nav></main>')
    return (_head(title, desc, f"{BASE}{path}", og_type="article")
            + static_body("guide", path, body))


def render_guide_what(cities, built):
    by_state = {}
    for c in sorted(cities.values(), key=lambda c: (c["state"], c["place"])):
        by_state.setdefault(c["state"], []).append(c)
    city_html = ""
    if by_state:
        groups = "".join(
            f'<h3>{esc(st)}</h3><ul>' + "".join(
                f'<li><a href="{city_path(c)}">{esc(c["place"])}</a> '
                f'<span class="quiet">{c["count"]} projects</span></li>' for c in cs) + '</ul>'
            for st, cs in sorted(by_state.items()))
        nc = sum(len(v) for v in by_state.values())
        city_html = (f'<section class="zsec"><h2>Browse development by city</h2>'
                     f'<p>{nc} {"city has" if nc == 1 else "cities have"} enough development '
                     f'on record for a page of {"its" if nc == 1 else "their"} own.</p>'
                     f'{groups}</section>')
    body = (
        '<main id="hs-ssr"><header><p class="eyebrow"><a href="/">HomeSignal</a> · Guide</p>'
        '<h1>What is being built near me?</h1>'
        '<p>Most construction leaves a public record before work starts: a permit application, '
        'a site plan, a zoning case or a public hearing notice. HomeSignal collects those '
        'official records and maps them by ZIP code, so you can see what is proposed, approved '
        'and already built near you.</p></header>'
        + _zip_form("zipWhat")
        + '<section class="zsec"><h2>What you will see</h2>'
          '<p>Each project is sorted by where it stands:</p><ul>'
          '<li><strong>Proposed</strong> — filed, under review, or waiting for a hearing.</li>'
          '<li><strong>Approved</strong> — permitted or approved, and may not be built yet.</li>'
          '<li><strong>Completed (agency record)</strong> — the agency marked the permit or case complete. '
          'This does not confirm that a building is occupied or a business is open. '
          'A data center its source lists as operating shares this colour and reads '
          '<em>Operating (source listing)</em>: that is the source\'s claim, not checked by Jody.</li>'
          '<li><strong>Lifecycle unknown</strong> — the record does not say.</li></ul>'
          '<p>And by what kind of project it is: data center, industrial, residential, roads '
          '&amp; infrastructure, commercial, civic &amp; public, or other. Each one links to the '
          'record it came from, so you can read the details for yourself.</p></section>'
        + '<section class="zsec"><h2>Where the records come from</h2>'
          '<p>City and county building permits, site plans and subdivision plats, zoning and '
          'rezoning cases, planning hearings, and state transportation projects, read from the '
          'governments that publish them.</p></section>'
        + '<section class="zsec"><h2>What the map cannot tell you</h2><ul>'
          '<li>Coverage depends on what your city or county publishes online. An empty map does '
          'not mean nothing is planned.</li>'
          '<li>Records appear after they are filed. A project that is only being discussed will '
          'not be in any record yet.</li>'
          '<li>For anything that matters to a decision, confirm with your city or county '
          'planning department.</li></ul></section>'
        + city_html
        + _guide_nav(GUIDE_WHAT))
    return _page("What is being built near me? Check development by ZIP code | HomeSignal",
                 "Look up proposed, approved and recently built development near you from "
                 "official permits, site plans and zoning cases, mapped by ZIP code.",
                 GUIDE_WHAT, body, built)


def render_guide_check(projects, pages, built):
    recent = sorted((pr for pr in projects.values()
                     if not pr["held"] and pr["lifecycle"] == "Proposed" and pr["date"]),
                    key=lambda pr: (pr["date"], pr["key"]), reverse=True)[:GUIDE_RECENT_N]
    rec_html = ""
    if recent:
        li = []
        for pr in recent:
            z = next((z for z in pr["zips"] if z in pages), None)
            where = f' <span class="quiet">{esc(pages[z]["name"])}, {esc(pages[z]["state"])}</span>' if z else ""
            li.append(f'<li><a href="{pr["path"]}">{esc(pr["title"])}</a>{where} '
                      f'<time>{esc(pr["date"])}</time></li>')
        rec_html = (f'<section class="zsec"><h2>Recently filed proposals</h2><p>A sample of the '
                    f'newest proposed projects on HomeSignal. Each page shows the official record, '
                    f'where the project is and what it is.</p><ul>{"".join(li)}</ul></section>')
    body = (
        '<main id="hs-ssr"><header><p class="eyebrow"><a href="/">HomeSignal</a> · Guide</p>'
        '<h1>How do I check proposed development near a house?</h1>'
        '<p>Before you buy, rent or build, it helps to know what is planned nearby. Five checks '
        'cover most of it.</p></header>'
        + '<section class="zsec"><h2>1. Find out who decides</h2><p>Land inside city limits is '
          'usually governed by the city; land outside them by the county. Their planning and '
          'zoning departments hold the applications, and state transportation departments list '
          'road projects.</p></section>'
        + '<section class="zsec"><h2>2. Look up the address</h2><p>Use HomeSignal\'s '
          'Development map. Start with projects marked Proposed: those are the ones still '
          'being decided.</p>'
        + _zip_form("zipCheck") + '</section>'
        + '<section class="zsec"><h2>3. Read the official record</h2><p>Open each project\'s '
          'record. Look at the status, the dates, what is being built and how big it is. A '
          'rezoning or a site plan says more about what is coming than a single building '
          'permit.</p></section>'
        + '<section class="zsec"><h2>4. Look for hearings and comment windows</h2><p>Many '
          'proposals go before a planning commission or council, with public notice beforehand. '
          'HomeSignal ZIP pages list government notices and upcoming public meetings where your '
          'local government publishes them. A hearing is where residents can speak.</p></section>'
        + '<section class="zsec"><h2>5. Ask the planning department</h2><p>Plans that have not '
          'been filed will not be in any record. The city or county planning desk can tell you '
          'about pre-application meetings, the future land-use map and what the zoning allows '
          'on nearby lots.</p></section>'
        + rec_html
        + _guide_nav(GUIDE_CHECK))
    return _page("How to check proposed development near a house | HomeSignal",
                 "Five checks for what is planned near a home: who decides, the address lookup, "
                 "the official record, public hearings, and the planning department.",
                 GUIDE_CHECK, body, built)


def area_hub_path(a):
    return f"/guides/{a['slug']}/"


def render_area_hub(a, members, pages, cities, built):
    """One page per marketing focus area (data/seo-focus-areas.json): every index-eligible ZIP page
    of the area, grouped by county, and the city pages inside it. It states only what the build
    knows (which ZIP pages exist); it makes no claim about how much development a ZIP holds."""
    mset = set(members)
    by_county = {}
    for z in members:
        by_county.setdefault(pages[z].get("county_label") or "", []).append(z)
    groups = ""
    for county, zs in sorted(by_county.items()):
        head = f"<h3>{esc(county)}</h3>" if len(by_county) > 1 and county else ""
        groups += head + "<ul>" + "".join(
            f'<li><a href="/community/{z}/">{esc(pages[z]["name"])}</a></li>' for z in zs) + "</ul>"
    cs = sorted((c for c in cities.values() if c["state"].upper() == a["state"].upper()
                 and mset & set(c["zips"])), key=lambda c: c["place"])
    city_html = ""
    if cs:
        city_html = ('<section class="zsec"><h2>Cities</h2><ul>' + "".join(
            f'<li><a href="{city_path(c)}">{esc(c["place"])}</a></li>' for c in cs) + '</ul></section>')
    n = len(members)
    name = esc(a["name"])
    body = (
        f'<main id="hs-ssr"><header><p class="eyebrow"><a href="/">HomeSignal</a> · Guide</p>'
        f'<h1>Development and public records in {name}</h1>'
        f'<p>HomeSignal collects official government notices, public meetings, local news and '
        f'development records for {n} ZIP {"code" if n == 1 else "codes"} in {name}. Choose your '
        f'ZIP code to see what is on record there. Each item links to the official source it came '
        f'from.</p></header>'
        + _zip_form("zipArea")
        + f'<section class="zsec"><h2>ZIP codes in {name}</h2>{groups}</section>'
        + city_html
        + '<section class="zsec"><h2>What a ZIP page does not tell you</h2>'
          '<p>Coverage depends on what your city or county publishes online, and a page with no '
          'items does not mean nothing is planned. For anything that matters to a decision, '
          'confirm with your local planning department.</p></section>'
        + _guide_nav(area_hub_path(a)))
    return _page(f"{a['name']}: development, public records and notices by ZIP code | HomeSignal",
                 f"Government notices, public meetings, local news and development records for "
                 f"{n} ZIP codes in {a['name']}, from official sources.",
                 area_hub_path(a), body, built)


def build_guides(cities, projects, pages, out_dir, built, state=None, areas=(), indexable=()):
    written = []
    idx = set(indexable)
    docs = [(GUIDE_WHAT, render_guide_what(cities, ps.BUILD_DAY_TOKEN)),
            (GUIDE_CHECK, render_guide_check(projects, pages, ps.BUILD_DAY_TOKEN))]
    for a in areas:
        eligible = focus_members(a, pages)   # INDEX-ALL POLICY: every member ZIP page is index-eligible
        if eligible:   # an area with no page at all gets no hub
            docs.append((area_hub_path(a), render_area_hub(a, eligible, pages, cities, ps.BUILD_DAY_TOKEN)))
    for path, html_ in docs:
        d = os.path.join(out_dir, *path.strip("/").split("/"))
        os.makedirs(d, exist_ok=True)
        if state is not None:
            state.add(path, html_)
        open(os.path.join(d, "index.html"), "wb").write(html_.replace(ps.BUILD_DAY_TOKEN, built).encode("utf-8"))
        written.append(path)
    return written


# ---------------------------------------------------------------- sitemap (in-artifact)
SITEMAP_LEGACY_RE = re.compile(
    r"[ \t]*<url>\s*<loc>[^<]*community\.html\?zip=\d{5}</loc>.*?</url>\s*", re.S)

# The development half. Measured 2026-09-19 against production: every one of these URLs
# serves the SAME document, because GitHub Pages selects content by PATH and ignores the
# query string entirely (docs/crawler-ground-truth-2026-09-03.md).
#   ?zip=78617 -> 309,689 bytes, md5 0282424d481b23d738a8dc038c0b7ee2
#   ?zip=84302 -> 309,689 bytes, md5 0282424d481b23d738a8dc038c0b7ee2   <- identical
# Both ship `noindex, nofollow` in their initial HTML and both canonicalise to the
# ZIP-LESS https://homesignal.net/development-map.html. development-map.html flips its own
# robots-meta client-side from app_community_meta.indexable, but never rewrites the
# canonical — so even a rendered crawl consolidates all 11,718 into one URL and not one
# of them can rank for a ZIP. Advertising them is not a no-op: it is 11,718 "submitted
# URL marked noindex" errors in Search Console and 59% of the crawl budget spent on
# duplicates of one page, taken away from the real /community/<zip>/ documents.
SITEMAP_DEV_RE = re.compile(
    r"[ \t]*<url>\s*<loc>[^<]*development-map\.html\?zip=\d{5}</loc>.*?</url>\s*", re.S)


def _url_el(loc, lastmod=None, bare=False):
    """lastmod is when the page's semantic content last changed (a day, or a UTC instant),
    never the build day: a lastmod that moves every day tells a crawler nothing, and it learns
    to ignore it. None means no truthful time is known, and the element is omitted."""
    lm = (f"    <lastmod>{lastmod}</lastmod>\n"
          if lastmod and (DAY_RE.fullmatch(lastmod) or ps.STAMP_RE.fullmatch(lastmod)) else "")
    if bare:   # focus-area sitemaps: no invented changefreq or priority, only a real lastmod
        return f"  <url>\n    <loc>{html.escape(loc)}</loc>\n{lm}  </url>"
    return (f"  <url>\n    <loc>{html.escape(loc)}</loc>\n{lm}"
            f"    <changefreq>daily</changefreq>\n    <priority>0.8</priority>\n  </url>")


SITEMAP_MAX_URLS = 50000        # the sitemaps.org limit for one file
SITEMAP_MAX_BYTES = 52428800    # and its size limit (50 MiB, uncompressed)

# Families listed ONLY in their own family sitemap (declared in robots.txt), never in sitemap.xml.
# The flat master would otherwise pass the 50,000-URL limit (2026-11-09: 50,681 URLs, every pages
# build failed). project-list was the first; project pages followed because they only ever grow
# (a page is kept when its project leaves the cards). Every URL is still advertised exactly once
# per sitemap that lists it: removing a family from the master removes no page from any sitemap.
FAMILY_ONLY = ("project", "project-list")


def reconcile_sitemap(out_dir, indexable, city_paths=(), project_paths=(), guide_paths=(),
                      lastmod=None, map_paths=(), dev_paths=(), fc_paths=()):
    """Rewrite the ARTIFACT's sitemap so the advertised community set is exactly the set of
    documents this build made index-eligible.

    WHY IN THE ARTIFACT AND NOT IN THE REPO. `sitemap.xml` is generated by
    scripts/gen_sitemap.py and COMMITTED, and until the Pages deployment source is switched
    to GitHub Actions that committed file is what production serves. Advertising
    /community/<zip>/ from the repo would advertise 7,000 URLs that do not exist yet — a
    sitemap full of 404s. Rewriting the copy INSIDE the artifact means the sitemap becomes
    correct at exactly the moment the documents it points at start existing, and stays
    untouched if they never do. Same reason the deploy job is gated on main.
    (2026-10-22: the Pages source was switched to GitHub Actions on 2026-09-04, so this
    artifact copy IS what production serves. Nothing regenerates the committed file on a
    schedule any more: sitemap.yml is deleted, because this function discards both ?zip=
    halves of it. Only its static half reaches production; test/sitemap-static-half.test.mjs
    keeps that half equal to gen_sitemap.py STATIC.)

    The development half (`development-map.html?zip=`) is REMOVED, not carried over.

    ⚠️ THIS REVERSES THIS FUNCTION'S ORIGINAL "leave the development half alone
    (page-purpose separation)" RULE, deliberately. That rule was right about page PURPOSE
    and wrong about what was being advertised: page-purpose separation assumes the two
    halves are two sets of documents. They are not. The community half became real
    per-ZIP documents; the development half never did, so all 11,718 of its URLs resolve
    to ONE noindex document that canonicalises away from every ZIP (see SITEMAP_DEV_RE
    above for the measurement). A sitemap entry for a URL whose own robots value says
    noindex is the exact contradiction the committed generator's docstring forbids — it
    was simply never checked on this half.

    This removes the ADVERTISEMENT only. It changes no document, no robots directive, and
    nothing a resident sees: /development-map.html?zip=<zip> keeps working exactly as it
    does today, and stays reachable from the Place pages. Restoring the advertisement is
    the job of making those URLs real documents (`/development/<zip>/`, the pattern
    `/community/<zip>/` already uses), at which point this filter is what should be
    replaced — not reverted.

    `scripts/gen_sitemap.py` still WRITES those URLs into the committed sitemap.xml. That
    is left alone for the same reason its community half is: nothing serves the committed
    file, the artifact is what ships, and retiring the committed generator's halves is a
    separate change (its own docstring already logs that follow-up). (2026-10-22: it is no
    longer run on a schedule; see scripts/gen_sitemap.py.)
    """
    path = os.path.join(out_dir, "sitemap.xml")
    zips = sorted(indexable)
    # lastmod comes from page_semantics.finalize for EVERY family: it moves only when the page's
    # semantic fingerprint moved, and is omitted where no truthful time is known.
    lm = lastmod or {}
    block = "\n".join(_url_el(f"{BASE}/community/{z}/", lm.get(f"/community/{z}/")) for z in zips)
    # City pages (plan step 9) exist only when they qualify, so every one is indexable.
    cps = sorted(city_paths)
    if cps:
        block += "\n" + "\n".join(_url_el(f"{BASE}{cp}", lm.get(cp)) for cp in cps)
    # Project pages (plan step 12) are written only for featured, durable projects: every
    # one is indexable.
    # Project pages (plan step 12) are NOT listed here: they are a FAMILY_ONLY family, advertised
    # in sitemaps/project.xml alone (write_family_sitemaps). project_paths is still taken so the
    # count below can prove none of them leaked in.
    pps = sorted(project_paths)
    gps = sorted(guide_paths)
    if gps:
        block += "\n" + "\n".join(_url_el(f"{BASE}{gp}", lm.get(gp)) for gp in gps)
    # Map 1 per ZIP (/map/<zip>/, 2026-10-22): the real documents SITEMAP_DEV_RE was waiting for.
    # Only the ones whose own robots say index.
    mps = sorted(map_paths)
    if mps:
        block += "\n" + "\n".join(_url_el(f"{BASE}{mp}", lm.get(mp)) for mp in mps)
    # Development dossiers (/development/<st>/<key>/, 2026-10-29): published, reviewed, indexable.
    dps = sorted(dev_paths)
    if dps:
        block += "\n" + "\n".join(_url_el(f"{BASE}{dp_}", lm.get(dp_)) for dp_ in dps)
    # Approved claim checks and their archive (/fact-checks/, Tab 19, 2026-10-30).
    fps = sorted(fc_paths)
    if fps:
        block += "\n" + "\n".join(_url_el(f"{BASE}{fp_}", lm.get(fp_)) for fp_ in fps)
    if not os.path.exists(path):
        print("WARNING: no sitemap.xml staged in the artifact — writing community URLs only")
        body = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + block + "\n</urlset>\n")
        open(path, "w", encoding="utf-8").write(body)
        # No staged sitemap to filter, so nothing was removed from either half. Both keys
        # are stated rather than omitted: main() reads them unconditionally, and a missing
        # key here is a KeyError that kills the whole build on the no-sitemap path only —
        # a branch the SEO suite's happy path never takes.
        return {"removed": 0, "removed_dev": 0, "added": len(zips), "cities": len(cps),
                "projects": 0, "guides": len(gps), "maps": len(mps), "developments": len(dps),
                "fact_checks": len(fps)}
    txt = open(path, encoding="utf-8").read()
    removed = len(SITEMAP_LEGACY_RE.findall(txt))
    txt = SITEMAP_LEGACY_RE.sub("", txt)
    removed_dev = len(SITEMAP_DEV_RE.findall(txt))
    txt = SITEMAP_DEV_RE.sub("", txt)
    if "</urlset>" not in txt:
        sys.exit("ERROR: staged sitemap.xml has no </urlset> — refusing to write a broken sitemap")
    txt = txt.replace("</urlset>", block + "\n</urlset>")
    open(path, "w", encoding="utf-8").write(txt)
    n = len(re.findall(r"<loc>[^<]*/community/(\d{5})/</loc>", txt))
    if n != len(zips):
        sys.exit(f"ERROR: sitemap carries {n} community URLs for {len(zips)} indexable ZIPs")
    nc = len(re.findall(r"<loc>[^<]*/city/[a-z]{2}/[a-z0-9-]+/</loc>", txt))
    if nc != len(cps):
        sys.exit(f"ERROR: sitemap carries {nc} city URLs for {len(cps)} city pages")
    npj = len(re.findall(r"<loc>[^<]*/project/[a-z0-9-]+/[a-z0-9-]+/</loc>", txt))
    if npj:
        sys.exit(f"ERROR: sitemap.xml carries {npj} project URLs; project pages are listed only in "
                 "sitemaps/project.xml")
    ngd = len(re.findall(r"<loc>[^<]*/guides/[a-z0-9-]+/</loc>", txt))
    if ngd != len(gps):
        sys.exit(f"ERROR: sitemap carries {ngd} guide URLs for {len(gps)} guide pages")
    nmp = len(re.findall(r"<loc>[^<]*/map/\d{5}/</loc>", txt))
    if nmp != len(mps):
        sys.exit(f"ERROR: sitemap carries {nmp} map URLs for {len(mps)} indexable map pages")
    ndv = len(re.findall(r"<loc>[^<]*/development/[a-z]{2}/[a-z0-9-]+/</loc>", txt))
    if ndv != len(dps):
        sys.exit(f"ERROR: sitemap carries {ndv} development URLs for {len(dps)} development pages")
    nfc = len(re.findall(r"<loc>[^<]*/fact-checks/(?:[a-z0-9-]+/)?</loc>", txt))
    if nfc != len(fps):
        sys.exit(f"ERROR: sitemap carries {nfc} fact-check URLs for {len(fps)} fact-check pages")
    n_master = len(re.findall(r"<loc>", txt))
    if n_master > SITEMAP_MAX_URLS:
        sys.exit(f"ERROR: sitemap.xml lists {n_master} URLs, over the {SITEMAP_MAX_URLS} limit "
                 "(move a growing family to FAMILY_ONLY)")
    if len(txt.encode("utf-8")) > SITEMAP_MAX_BYTES:
        sys.exit(f"ERROR: sitemap.xml is {len(txt.encode('utf-8'))} bytes, over {SITEMAP_MAX_BYTES}")
    if re.search(r"community\.html\?zip=", txt):
        sys.exit("ERROR: the legacy community.html?zip= URL survived in the artifact sitemap")
    # Every advertised URL must agree with its own robots directive. The development URLs
    # are noindex and canonicalise away from the ZIP, so one surviving here is a defect —
    # and a silent one, because a sitemap full of noindex URLs still parses and still
    # returns 200. Fail the build rather than ship it.
    if re.search(r"development-map\.html\?zip=", txt):
        sys.exit("ERROR: a noindex development-map.html?zip= URL survived in the artifact sitemap")
    return {"removed": removed, "removed_dev": removed_dev, "added": len(zips), "cities": len(cps),
            "projects": 0, "guides": len(gps), "maps": len(mps), "developments": len(dps),
                "fact_checks": len(fps)}


# ---------------------------------------------------------------- family sitemaps (plan step 14)
# Search Console reports indexing per SUBMITTED sitemap, so one sitemap per page family is what
# lets it measure each family separately. Every URL in them is also in sitemap.xml EXCEPT the
# FAMILY_ONLY families (project, project-list), which are listed only in their own sitemap (declared
# in robots.txt) because the flat master would pass the 50,000-URL limit; reconcile_sitemap fails the
# build if the master itself ever exceeds it. The two ZIP families overlap on purpose: a ZIP that passes
# both Rule F and Rule D is in both, so each rule is measured over the whole set of pages it qualifies.
# "zip" lists EVERY community document (index-all policy). zip-alerts and zip-development are kept as
# MEASUREMENT partitions (Search Console already has them submitted); they exclude nothing, because the
# master and the "zip" family list every ZIP.
SITEMAP_FAMILIES = ("zip", "zip-alerts", "zip-development", "city", "project", "guide", "map", "project-list",
                    "development", "fact-check")


def _urlset(elements):
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "".join(e + "\n" for e in elements) + "</urlset>\n")


def _pack(elements, max_urls, max_bytes):
    """Split <url> elements, in order, into the fewest urlsets each within both limits."""
    head = len(_urlset([]).encode("utf-8"))
    out, cur, size = [], [], head
    for e in elements:
        n = len(e.encode("utf-8")) + 1
        if head + n > max_bytes:
            sys.exit("ERROR: one sitemap <url> element is larger than a whole sitemap file")
        if cur and (len(cur) >= max_urls or size + n > max_bytes):
            out.append(cur)
            cur, size = [], head
        cur.append(e)
        size += n
    out.append(cur)
    return out


def write_family_sitemaps(out_dir, families, lastmod=None, max_urls=None, max_bytes=None):
    """One sitemap per family. A family within one file's limits is ONE urlset at
    sitemaps/<name>.xml (every family today). A family past either limit is split, in order, into
    sitemaps/<name>-1.xml .. <name>-N.xml and sitemaps/<name>.xml becomes a sitemap INDEX of them, so
    the URL robots.txt declares and Search Console already has keeps working and every URL is listed
    exactly once. sitemap_locs() reads either shape. The limits are parameters only for tests."""
    max_urls = max_urls or SITEMAP_MAX_URLS
    max_bytes = max_bytes or SITEMAP_MAX_BYTES
    d = os.path.join(out_dir, "sitemaps")
    os.makedirs(d, exist_ok=True)
    counts, parts = {}, {}
    for name in SITEMAP_FAMILIES:
        paths = sorted(families.get(name) or [])
        if len(paths) != len(set(paths)):
            sys.exit(f"ERROR: sitemaps/{name}.xml would list a URL twice")
        els = [_url_el(f"{BASE}{p}", (lastmod or {}).get(p)) for p in paths]
        chunks = _pack(els, max_urls, max_bytes)
        for old in os.listdir(d):    # a rebuild into the same directory never keeps stale chunks
            if re.fullmatch(re.escape(name) + r"-\d+\.xml", old):
                os.remove(os.path.join(d, old))
        if len(chunks) == 1:
            open(os.path.join(d, f"{name}.xml"), "w", encoding="utf-8").write(_urlset(chunks[0]))
        else:
            for i, c in enumerate(chunks, 1):
                open(os.path.join(d, f"{name}-{i}.xml"), "w", encoding="utf-8").write(_urlset(c))
            idx = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                   '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                   + "".join(f"  <sitemap>\n    <loc>{html.escape(f'{BASE}/sitemaps/{name}-{i}.xml')}</loc>\n"
                             "  </sitemap>\n" for i in range(1, len(chunks) + 1))
                   + "</sitemapindex>\n")
            open(os.path.join(d, f"{name}.xml"), "w", encoding="utf-8").write(idx)
        counts[name] = len(paths)
        parts[name] = len(chunks)
    return counts, parts


SITEMAPINDEX_LOC_RE = re.compile(r"<sitemap>\s*<loc>([^<]+)</loc>")
URL_LOC_RE = re.compile(r"<url>\s*<loc>([^<]+)</loc>")


def sitemap_locs(root, rel):
    """Page URLs listed by the sitemap at <root>/<rel>, following a sitemap index to its child files
    (which must be in the same artifact). Used by the build's own gates and the index-all audit."""
    txt = open(os.path.join(root, rel), encoding="utf-8").read()
    if "<sitemapindex" in txt:
        out = []
        for u in SITEMAPINDEX_LOC_RE.findall(txt):
            m = re.match(r"https?://[^/]+/(.+)$", html.unescape(u))
            if not m or "<sitemapindex" in open(os.path.join(root, m.group(1)), encoding="utf-8").read():
                sys.exit(f"ERROR: {rel} names a child sitemap that is not a urlset in this artifact: {u}")
            out += sitemap_locs(root, m.group(1))
        return out
    return [html.unescape(u) for u in URL_LOC_RE.findall(txt)]


# ---------------------------------------------------------------- focus-area sitemaps
# A marketing focus area (data/seo-focus-areas.json) gets its own sitemap so Search Console can
# take it as a separate submission. It is a SUBSET view of sitemap.xml: the members are the
# ZIPs whose page records say state + county, and a member is listed only if it is in the same
# `indexable` set sitemap.xml advertises (Rule F OR Rule D). It never decides eligibility, so it
# cannot disagree with the national sitemap, and it is outside SITEMAP_FAMILIES because it
# overlaps the ZIP families on purpose.
FOCUS_AREAS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "seo-focus-areas.json")
SLUG_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def load_focus_areas(path=FOCUS_AREAS_FILE):
    areas = json.load(open(path, encoding="utf-8"))["areas"]
    for a in areas:
        if not SLUG_RE.fullmatch(a["slug"]) or a["slug"] in SITEMAP_FAMILIES or a["slug"] == "page-state":
            sys.exit(f"ERROR: focus area slug refused: {a['slug']!r}")
    if len({a["slug"] for a in areas}) != len(areas):
        sys.exit("ERROR: duplicate focus area slug")
    return areas


def focus_members(a, pages):
    """ZIPs of a focus area: its state, and its county when the entry names one."""
    return sorted(z for z, p in pages.items()
                  if p.get("state") == a["state"] and (not a.get("county") or p.get("county") == a["county"]))


def write_focus_sitemaps(out_dir, areas, pages, indexable, lastmod=None):
    """Write sitemaps/<slug>.xml per area; return {slug: report} for the manifest and the gate."""
    d = os.path.join(out_dir, "sitemaps")
    os.makedirs(d, exist_ok=True)
    idx, lm, report = set(indexable), lastmod or {}, {}
    for a in areas:
        members = focus_members(a, pages)
        eligible = list(members)   # INDEX-ALL POLICY: every member is index-eligible and listed
        excluded = {}   # INDEX-ALL POLICY: every member is index-eligible, so none is excluded
        if len(eligible) > SITEMAP_MAX_URLS:
            sys.exit(f"ERROR: sitemaps/{a['slug']}.xml would list {len(eligible)} URLs")
        body = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + "".join(_url_el(f"{BASE}/community/{z}/", lm.get(f"/community/{z}/"), bare=True) + "\n"
                          for z in eligible)
                + "</urlset>\n")
        open(os.path.join(d, f"{a['slug']}.xml"), "w", encoding="utf-8").write(body)
        report[a["slug"]] = {"name": a["name"], "expected_zips": a["expected_zips"],
                             "members": members, "eligible": eligible, "excluded": excluded}
    return report


# ---------------------------------------------------------------- build + gates
def build(pages, out_dir, canonical, built, state=None):
    canon = set(canonical)
    written, total, mx, mxz = 0, 0, 0, None
    for z in sorted(pages):
        if not ZIP_RE.match(z):
            sys.exit(f"ERROR: non-numeric ZIP refused: {z!r}")
        if z not in canon:
            sys.exit(f"ERROR: ZIP not in canonical registry refused: {z!r}")
        d = os.path.join(out_dir, "community", z)
        if os.path.abspath(d) != os.path.normpath(os.path.abspath(d)) or ".." in z:
            sys.exit(f"ERROR: path traversal refused: {z!r}")
        os.makedirs(d, exist_ok=True)
        doc = render(pages[z], ps.BUILD_DAY_TOKEN)
        if state is not None:
            state.add(f"/community/{z}/", doc)
        h = doc.replace(ps.BUILD_DAY_TOKEN, built).encode("utf-8")
        open(os.path.join(d, "index.html"), "wb").write(h)
        written += 1
        total += len(h)
        if len(h) > mx:
            mx, mxz = len(h), z
    return {"documents": written, "bytes": total, "avg": total // max(written, 1),
            "max": mx, "max_zip": mxz}


MAP_TEMPLATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "development-map.html")
MAP_ASSET_DIR = "map1"          # the shared runtime of every /map/<zip>/ document, content-addressed


class MapTemplate:
    """Map 1 as ONE shared implementation, rendered once per ZIP (founder, 2026-10-22: the address
    people see is /map/<zip>, and it must be a real page a search engine can list).

    development-map.html stays the only source. The build reads it, moves its two large inline
    blocks (the page <style> and the page runtime <script>) into content-addressed files under
    /map1/, and gives each ZIP a small document with its own title, description, canonical and
    robots. The runtime is byte-identical to the inline one; the page reads its ZIP from the path
    (HS.urlZip, shell.js). Every head replacement must match exactly once, so a change to the
    template that moves one of them fails the build instead of shipping a page with the wrong head.
    """

    def __init__(self, path=MAP_TEMPLATE):
        src = open(path, encoding="utf-8").read()
        s0 = src.index("<style>\n")
        s1 = src.index("</style>\n</head>", s0)
        css = src[s0 + len("<style>\n"):s1]
        j0 = src.rindex("\n<script>\n")
        j1 = src.index("\n</script>\n</body>", j0)
        js = src[j0 + len("\n<script>\n"):j1 + 1]
        if "</script" in js.lower() or "</style" in css.lower():
            sys.exit("ERROR: Map 1 template: an extracted block contains its own closing tag")
        self.css_name = f"page.{hashlib.sha256(css.encode('utf-8')).hexdigest()[:8]}.css"
        self.js_name = f"page.{hashlib.sha256(js.encode('utf-8')).hexdigest()[:8]}.js"
        self.css, self.js = css, js
        doc = (src[:s0] + f'<link rel="stylesheet" href="/{MAP_ASSET_DIR}/{self.css_name}">\n'
               + src[s1 + len("</style>\n"):j0]
               + f'\n<script src="/{MAP_ASSET_DIR}/{self.js_name}"></script>\n'
               + src[j1 + len("\n</script>\n"):])
        # Comments are documentation for this repo, not content; they are most of the markup's bytes.
        # The inline scripts left in the head carry none (checked), so a plain strip is safe.
        for blk in re.findall(r"<script>(.*?)</script>", doc, re.S):
            if "<!--" in blk:
                sys.exit("ERROR: Map 1 template: an inline head script carries an HTML comment")
        self.doc = re.sub(r"<!--.*?-->\n?", "", doc, flags=re.S)
        for needle in self.HEAD + (self.EYEBROW, self.H1):
            if self.doc.count(needle) != 1:
                sys.exit(f"ERROR: Map 1 template: expected exactly one {needle!r}")
        # The landing page's crawlable "About" block belongs to the ZIP-less landing page only. A /map/<zip>/
        # document must not repeat it (it would be the same boilerplate on every ZIP page).
        about = re.compile(r'<section class="hs-map-about" id="hs-map-about".*?</section>\n', re.S)
        if len(about.findall(self.doc)) != 1:
            sys.exit("ERROR: Map 1 template: expected exactly one #hs-map-about block")
        self.doc = about.sub("", self.doc, count=1)
        # The landing source keeps its robots tag at the top of <head>, ahead of the guard script that
        # reads it. Every /map/<zip>/ document has always carried it right after <title>; that order is part
        # of the page's semantic fingerprint (scripts/page_semantics.py), so moving it would re-announce
        # every map page to search engines. Put it back where it was, so the per-ZIP bytes do not move.
        self.doc = self.doc.replace(self.HEAD[1] + "\n", "", 1)
        for rx in (self.SUB_RE, self.PILOT_CARD_RE):
            if len(rx.findall(self.doc)) != 1:
                sys.exit(f"ERROR: Map 1 template: expected exactly one match of {rx.pattern!r}")
        # The share image is the one other absolute URL; it follows the site origin like the canonical.
        if self.doc.count(self.OG_IMAGE) != 2 or "https://homesignal.net" in self.doc.replace(self.OG_IMAGE, "").replace(
                self.HEAD[3], "").replace(self.HEAD[4], ""):
            sys.exit("ERROR: Map 1 template: expected the og:image and twitter:image URLs to be its only other absolute URLs")

    HEAD = (
        "<title>HomeSignal Development Map — What Is Built, Approved and Proposed Near You</title>",
        '<meta name="robots" content="index, follow" id="robots-meta"/>',
        '<meta name="description" content="Search a street address or ZIP code on the HomeSignal Development Map',
        '<link rel="canonical" href="https://homesignal.net/development-map.html"/>',
        '<meta property="og:url" content="https://homesignal.net/development-map.html"/>',
        '<meta property="og:title" content="HomeSignal Development Map — What Is Built, Approved and Proposed Near You"/>',
    )

    OG_IMAGE = "https://homesignal.net/og-default.png"

    # The hero and one hidden card carry the Box Elder pilot's county copy. The runtime rewrites the
    # hero for a ZIP, but a crawler reads the static bytes first, and every user-facing page is a
    # ZIP page, never a county page. Each needle must match exactly once (checked in __init__).
    EYEBROW = '<div class="eyebrow" id="eyebrow">Box Elder County · Utah</div>'
    H1 = "<h1>Development around your home</h1>"
    SUB_RE = re.compile(r'<div class="sub">Enter a Box Elder County address.*?</div>', re.S)
    PILOT_CARD_RE = re.compile(r"built from Box Elder County public\s+parcel records")

    def render(self, p):
        z = p["zip"]
        if not ZIP_RE.match(z):
            sys.exit(f"ERROR: non-numeric ZIP refused: {z!r}")
        name = p.get("name") or f"ZIP {z}"
        st = p.get("state") or ""
        label = f"{name}, {st}" if st else name
        plabel = place_label(name, st, z)
        cov = p.get("coverage")
        # Robots is the rule the page itself applies (app_community_meta.indexable, read again at
        # run time), so the first bytes and the hydrated page agree. A ZIP with no Census-drawn
        # area has no ZIP-wide map: noindex, canonical to its /community/ document, as shell.js
        # does at run time for the same ZIPs.
        # INDEX-ALL POLICY (founder, 2026-10-26): every /map/<zip>/ document is index-eligible and
        # canonical to itself, including a ZIP with no Census-drawn area (its page shows the coverage
        # panel). app_community_meta.indexable is no longer read for SEO.
        robots = "index, follow"
        canon = f"{BASE}{map_path(z)}"
        desc = (f"Development records, permits and regulated facilities on file for ZIP {z} "
                f"({plabel}), each linked to its official public record.")
        out = self.doc
        # ZIP-framed static hero (what a crawler reads before any script runs). Facts come from the
        # same page record the community document uses; nothing is inferred.
        n = p.get("rule_d_count") if p.get("rule_d") else None
        summary = p.get("map_summary_html") or ""
        # With the static summary (map_zip_summary.py) the count lives there, once; the hero inside the
        # template would repeat it after the runtime mounts the page.
        fact = (f" {n} distinct development projects are on record for this ZIP, compiled from "
                f"official sources." if isinstance(n, int) and n > 0 and not summary else "")
        sub = ('<div class="sub">Development records, permits and regulated facilities on file for '
               f'ZIP {esc(z)} ({esc(plabel)}), each linked to its official public record.{fact} '
               'Search an address to see what is built and proposed nearby. '
               f'<a href="/community/{esc(z)}/">Government notices, meetings and local news for '
               f'ZIP {esc(z)}</a>.</div>')
        out = out.replace(self.EYEBROW, f'<div class="eyebrow" id="eyebrow">Development map · ZIP {esc(z)}</div>', 1)
        out = out.replace(self.H1, f"<h1>Development around {esc(name)}</h1>", 1)
        out = self.SUB_RE.sub(lambda m: sub, out, count=1)
        out = self.PILOT_CARD_RE.sub("built from public parcel records", out, count=1)
        for old, new in (
            (self.HEAD[0], f"<title>Development around {esc(name)} — HomeSignal</title>\n"
                           f'<meta name="robots" content="{robots}" id="robots-meta"/>'),
            (self.HEAD[3], f'<link rel="canonical" href="{esc(canon)}"/>'),
            (self.HEAD[4], f'<meta property="og:url" content="{esc(canon)}"/>'),
            (self.HEAD[5], f'<meta property="og:title" content="Development around {esc(label)}"/>'),
        ):
            out = out.replace(old, new, 1)
        out = out.replace(self.OG_IMAGE, f"{BASE}/og-default.png")
        if summary:
            # OUTSIDE the inert <template>: a crawler reads it in the first HTML, and page_semantics
            # fingerprints it, so a change to these records moves the page's lastmod and IndexNow.
            if out.count("</template>\n") != 1:
                sys.exit("ERROR: Map 1 template: expected exactly one </template> to place the ZIP summary after")
            out = out.replace("</template>\n", "</template>\n" + summary, 1)
        out = re.sub(r'<meta name="description" content="[^"]*"/>',
                     lambda m: f'<meta name="description" content="{esc(desc)}"/>', out, count=1)
        return out

    def write_assets(self, out_dir):
        d = os.path.join(out_dir, MAP_ASSET_DIR)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, self.css_name), "w", encoding="utf-8").write(self.css)
        open(os.path.join(d, self.js_name), "w", encoding="utf-8").write(self.js)
        return len(self.css.encode("utf-8")) + len(self.js.encode("utf-8"))


def map_path(z):
    return f"/map/{z}/"


def build_map_pages(pages, out_dir, state=None, template=None):
    """One /map/<zip>/index.html per ZIP that has a community document. Returns (count, bytes,
    indexable ZIPs)."""
    t = template or MapTemplate()
    n, total, idx = 0, t.write_assets(out_dir), []
    for z in sorted(pages):
        doc = t.render(pages[z])
        d = os.path.join(out_dir, "map", z)
        os.makedirs(d, exist_ok=True)
        if state is not None:
            state.add(map_path(z), doc)
        b = doc.encode("utf-8")
        open(os.path.join(d, "index.html"), "wb").write(b)
        n += 1
        total += len(b)
        if ps.is_indexable(doc):
            idx.append(z)
    return n, total, idx


def load_page_state_baseline(path, reseed):
    """The previous live state, or None. None is ONLY for 'there is none' (no path, no file) or an
    explicit reseed. A file that exists but does not validate is a hard error: treating a corrupt
    baseline as 'first run' would swallow a real delta and re-seed over it."""
    if reseed or not path or not os.path.exists(path):
        return None
    try:
        return ps.load_baseline(open(path, encoding="utf-8").read())
    except ps.BaselineError as e:
        sys.exit(f"ERROR: previous page-state baseline is unusable ({e}); dispatch pages with "
                 f"reseed=true after checking {BASE}/sitemaps/page-state.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="_site")
    ap.add_argument("--fixture", help="read data from a JSON fixture instead of the network")
    ap.add_argument("--now", help="ISO instant for the forward-meeting window (determinism)")
    ap.add_argument("--fact-checks", default=None,
                    help="approved claim checks (default: data/fact_checks.json, fetched by pages.yml from "
                         "claim_check_public_export(); a fixture reads a sibling fact_checks.json when present)")
    ap.add_argument("--dev-plane", default=None,
                    help="compact Development SEO plane JSON (Rule D). "
                         "Production: missing/stale is a hard error.")
    ap.add_argument("--dev-cities", default=None,
                    help="city pages' data JSON published beside the plane "
                         "(default: data/development_seo_cities.json). Production: missing, or "
                         "from a different run than the plane, is a hard error.")
    ap.add_argument("--dev-projects", default=None,
                    help="project pages' data JSON published beside the plane "
                         "(default: data/development_seo_projects.json). Production: missing, "
                         "or from a different run than the plane, is a hard error.")
    ap.add_argument("--dev-dossiers", default=None,
                    help="published development dossiers (default: data/development_dossiers.json; "
                         "a fixture reads a sibling development_dossiers.json when present)")
    ap.add_argument("--map-pilot", default=mzs.PILOT_PATH,
                    help="Development Map summary manifest (default: data/seo-map-pilot.json). Tests and "
                         "previews point this at a fixture manifest; production always uses the committed one.")
    ap.add_argument("--zip-coverage", default=COVERAGE_PATH,
                    help="ZIP coverage model JSON (default: lib/zip-coverage.json). Tests point "
                         "this at a fixture model; production always uses the committed one.")
    ap.add_argument("--baseline", default=None,
                    help="the PREVIOUS LIVE sitemaps/page-state.json, captured before this build. "
                         "A missing file seeds the state (nothing is notified); a file that does "
                         "not validate fails the build.")
    ap.add_argument("--reseed", action="store_true",
                    help="ignore the baseline: publish this state as the new baseline, notify nothing")
    ap.add_argument("--delta-out", default=None,
                    help="write the semantic delta (IndexNow notification set) here, outside the artifact")
    ap.add_argument("--build-id", default=os.environ.get("HS_BUILD_ID", ""))
    ap.add_argument("--commit", default=os.environ.get("GITHUB_SHA", ""))
    ap.add_argument("--plane-max-age-hours", type=float, default=None,
                    help="IDENTITY-ONLY CUTOVER: accept a Rule D plane up to this many hours old "
                         f"(ceiling {RULE_D_PLANE_MAX_AGE_CEILING_HOURS}). Default: the 36h guard. Refused with --fixture.")
    ap.add_argument("--allow-missing-dev-plane", action="store_true",
                    help="fixture-only: a missing plane is {} (no Rule D). "
                         "Refused in production.")
    a = ap.parse_args()
    if a.plane_max_age_hours is not None and a.fixture:
        sys.exit("ERROR: --plane-max-age-hours is production-only (fixtures skip the freshness clock)")
    t0 = time.time()
    DEADLINE[0] = t0 + FETCH_BUDGET
    now_iso = a.now or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")

    if a.fixture:
        d = json.load(open(a.fixture, encoding="utf-8"))
    else:
        d = fetch_data(_anon_key(), now_iso)

    if a.allow_missing_dev_plane and not a.fixture:
        sys.exit("ERROR: --allow-missing-dev-plane is fixture-only")
    plane_path = a.dev_plane
    if plane_path is None and a.fixture:
        sibling = os.path.join(os.path.dirname(os.path.abspath(a.fixture)),
                               "development_seo_plane.json")
        if os.path.isfile(sibling):
            plane_path = sibling
    if plane_path is None:
        plane_path = os.path.join(os.path.dirname(__file__), "..", "data",
                                  "development_seo_plane.json")
    # Fixtures skip the freshness clock (their generated_at is pinned). They
    # still annotate through lib/project-type.js when a plane file is present.
    # Production requires a current plane; missing/stale is a hard error.
    plane_required = not a.fixture
    if a.fixture and a.allow_missing_dev_plane:
        plane_required = False
    cities_path = a.dev_cities
    if cities_path is None and a.fixture:
        sibling = os.path.join(os.path.dirname(os.path.abspath(a.fixture)),
                               "development_seo_cities.json")
        if os.path.isfile(sibling):
            cities_path = sibling
    if cities_path is None and not a.fixture:
        cities_path = os.path.join(os.path.dirname(__file__), "..", "data",
                                   "development_seo_cities.json")
    projects_path = a.dev_projects
    if projects_path is None and a.fixture:
        sibling = os.path.join(os.path.dirname(os.path.abspath(a.fixture)),
                               "development_seo_projects.json")
        if os.path.isfile(sibling):
            projects_path = sibling
    if projects_path is None and not a.fixture:
        projects_path = os.path.join(os.path.dirname(__file__), "..", "data",
                                     "development_seo_projects.json")
    cities, projects = {}, {}
    d["_dev_plane"] = load_dev_plane(plane_path, required=plane_required, cities_out=cities,
                                     cities_path=cities_path, projects_out=projects,
                                     projects_path=projects_path, max_age_hours=a.plane_max_age_hours)

    fact_checks_path = a.fact_checks
    if fact_checks_path is None and a.fixture:
        sibling = os.path.join(os.path.dirname(os.path.abspath(a.fixture)), "fact_checks.json")
        fact_checks_path = sibling if os.path.isfile(sibling) else None
    if fact_checks_path is None and not a.fixture:
        fact_checks_path = os.path.join(os.path.dirname(__file__), "..", "data", "fact_checks.json")
    dossiers_path = a.dev_dossiers
    if dossiers_path is None and a.fixture:
        sibling = os.path.join(os.path.dirname(os.path.abspath(a.fixture)), "development_dossiers.json")
        dossiers_path = sibling if os.path.isfile(sibling) else None
    if dossiers_path is None and not a.fixture:
        dossiers_path = os.path.join(os.path.dirname(__file__), "..", "data", "development_dossiers.json")
    # Production: pages.yml writes this file (an empty list when the object does not exist yet);
    # its absence here means that step did not run, which is an error, not "no dossiers".
    dossiers = dvp.load(dossiers_path, required=not a.fixture)

    ps.assert_token_absent(json.dumps(d, default=str) + json.dumps(cities, default=str)
                           + json.dumps(projects, default=str) + json.dumps(dossiers, default=str))
    zips = d["zips"]
    if len(zips) != len(set(zips)):
        sys.exit(f"ERROR: duplicate ZIPs in canonical registry: {len(zips)} rows, {len(set(zips))} distinct")
    if "80249" in set(zips):
        sys.exit("ERROR: ZIP 80249 present in the canonical registry - removed drift page")
    print(f"canonical registry: {len(zips)} rows, {len(set(zips))} distinct, 0 duplicates")
    # ZIP COVERAGE (founder, 2026-10-03; replaces the 2026-10-01 "withheld pages" list).
    # lib/zip-coverage.json names the ZIPs with no Census-drawn area. Every one of them keeps a
    # document, a canonical URL and its usual sitemap rule: no map and no ZIP-wide development
    # claim, a coverage panel instead. Only a ZIP whose retirement the internal record shows as
    # USPS-verified (page_mode retired, none today) or whose existence is unverified (page_mode
    # unverified: 84684, 84685, founder 2026-10-03) gets no document. Against production every listed ZIP must be
    # canonical, or a typo would change nothing while the build reported success (a fixture is a
    # small slice of the registry, so it is only intersected).
    coverage = load_zip_coverage(a.zip_coverage)
    # The mode is decided ONCE, where the model is built (scripts/build_zip_coverage.py), and
    # load_zip_coverage has just validated it: this reads it, it does not re-decide it.
    modes = {z: e["page_mode"] for z, e in coverage["zips"].items()}
    nonstandard = {z for z, m in modes.items() if m != "standard"}
    retired = {z for z, m in modes.items() if m == "retired"}
    unverified = {z for z, m in modes.items() if m == "unverified"}
    nodoc = retired | unverified     # no document, no sitemap entry, no sibling/city/project link
    stray = sorted(set(coverage["zips"]) - set(zips))
    if stray and not a.fixture:
        sys.exit(f"ERROR: coverage ZIP(s) not in the canonical registry: {stray}")
    registry_n = len(zips)
    zips = [z for z in zips if z not in nodoc]
    d["zips"] = zips
    present = {z: m for z, m in modes.items() if z in set(zips) and m != "standard"}
    counts = {m: sum(1 for x in present.values() if x == m) for m in ("specialized_zip", "verification_pending")}
    print(f"zip coverage   : {len(coverage['zips'])} modelled; documents for {len(present)} "
          f"({counts['specialized_zip']} specialized_zip, {counts['verification_pending']} verification_pending); "
          f"{len(retired)} retired, {len(unverified)} unverified (no page); building {len(zips)} of {registry_n}")
    # City and project pages list the ZIPs they cover. A ZIP with no Census-drawn area has no
    # ZIP-wide development records, so it leaves those lists, and it may only appear there as a
    # listed or held ZIP: a city that COUNTS such a ZIP as Rule D, or a project whose only ZIP is
    # one, would make a page describe ZIP-wide records that cannot exist, so the build stops and
    # names it rather than guessing.
    for key, c in cities.items():
        counted = [z for z in c["rule_d_zips"] if z in nonstandard]
        if counted:
            sys.exit(f"ERROR: city {key} counts coverage-limited ZIP(s) {counted} as Rule D")
        c["zips"] = [z for z in c["zips"] if z not in nonstandard]
        c["held_zips"] = [z for z in c["held_zips"] if z not in nonstandard]
    for key, pr in projects.items():
        kept = [z for z in pr["zips"] if z not in nonstandard]
        if not kept:
            sys.exit(f"ERROR: project {key!r} is only on coverage-limited ZIP(s) {pr['zips'][:5]}")
        pr["zips"] = kept

    pages = assemble(d, now_iso)
    if len(pages) != len(zips):
        sys.exit(f"ERROR: assembled {len(pages)} pages for {len(zips)} canonical ZIPs")
    for z, m in present.items():
        # Rule D (ZIP-wide development entities) and the development cards need a ZIP area; this
        # ZIP has none, so neither applies. Rule F (government notices, meetings, news) is
        # unchanged: it does not depend on a boundary.
        pages[z]["coverage"] = {"mode": m, "copy": coverage["copy"][m], "entry": coverage["zips"][z]}
        pages[z]["rule_d"], pages[z]["rule_d_count"], pages[z]["dev_entities"] = False, 0, []
    link_cities(pages, cities)
    linked = link_projects(pages, cities, projects)
    # Development Map indexing pilot (data/seo-map-pilot.json): the static ZIP summary on /map/<zip>/
    # and the map link on that ZIP's project list. Mode pilot = the manifest's treatment ZIPs only.
    pilot = mzs.load_pilot(a.map_pilot)
    for z, p in pages.items():
        if mzs.treated(z, p, pilot):
            p["map_summary"] = True
            p["map_summary_html"] = mzs.render({**p, "place_label": place_label(p["name"], p.get("state"), z)},
                                               projects)
    n_summary = sum(1 for p in pages.values() if p.get("map_summary"))
    # Every treatment ZIP that has a standard page must get it; a treatment ZIP that has since lost its page or its
    # Census area is reported, not fatal (it simply leaves the pilot).
    expected = {z for z in pilot["treatment"] if z in pages and not pages[z].get("coverage")}
    if pilot["mode"] == "pilot" and n_summary != len(expected):
        sys.exit(f"ERROR: map pilot: {n_summary} summaries for {len(expected)} eligible treatment ZIPs")
    if pilot["mode"] == "pilot" and len(expected) != len(pilot["treatment"]):
        print(f"::warning::map pilot: {len(pilot['treatment']) - len(expected)} treatment ZIP(s) have no standard page")
    print(f"map summary    : mode {pilot['mode']}{' (' + pilot['error'] + ')' if pilot.get('error') else ''}; "
          f"{n_summary} /map/<zip>/ documents carry the static ZIP summary")
    dvp.annotate(dossiers, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    dvp.link_pages(dossiers, pages, projects)
    npass = sum(1 for p in pages.values() if p["rule_f"])
    ndpass = sum(1 for p in pages.values() if p.get("rule_d"))
    # The semantic state is collected by the SAME render calls that write the documents: one
    # page-semantics authority (scripts/page_semantics.py), no second pass over the content.
    state = ps.PageState(now_iso[:10])
    stats = build(pages, a.out, zips, now_iso[:10], state)
    nmap, map_bytes, map_indexable = build_map_pages(pages, a.out, state)
    # INDEX-ALL POLICY (founder, 2026-10-26): every document built above is index-eligible and listed.
    indexable = sorted(pages)
    ncity = build_cities(cities, pages, a.out, now_iso[:10], state)
    city_paths = sorted(city_path(c) for c in cities.values())
    nproj, proj_bytes = build_projects(projects, pages, a.out, now_iso[:10], state)
    project_paths = sorted(pr["path"] for pr in projects.values())
    dev_paths = dvp.build(dossiers, pages, a.out, now_iso[:10], _head, state, base=BASE)
    # Approved claim checks (Tab 19). The archive /fact-checks/ is always written, even when empty.
    fc_claims = fcp.load(fact_checks_path, required=not a.fixture)
    fc_pages, fc_index = fcp.build(fc_claims, a.out, now_iso[:10], _head, state, base=BASE)
    fc_paths = fc_pages + [fc_index]
    n_land_links = dvp.write_land_index(dossiers, a.out)
    write_static_css(a.out)
    guide_paths = build_guides(cities, projects, pages, a.out, now_iso[:10], state,
                               areas=load_focus_areas(), indexable=indexable)
    project_lastmod = {pr["path"]: pr["changed_on"] for pr in projects.values()}

    baseline = load_page_state_baseline(a.baseline, a.reseed)
    now_stamp = datetime.fromisoformat(now_iso).strftime("%Y-%m-%dT%H:%M:%SZ")
    page_state = ps.finalize(state, baseline, now_stamp, override_lastmod=project_lastmod)
    delta = ps.compute_delta(baseline, page_state)
    # The notification policy reads robots out of each document; the sitemap is built from the
    # Rule F / Rule D sets. They are two views of one decision and must be the same set.
    zip_idx = {p for p, e in page_state.items() if e["i"] and ps.family_of(p) == "zip"}
    if zip_idx != {f"/community/{z}/" for z in indexable}:
        sys.exit("ERROR: robots-derived index-eligible set != the sitemap's indexable set")
    map_idx = {p for p, e in page_state.items() if e["i"] and ps.family_of(p) == "map"}
    if map_idx != {map_path(z) for z in map_indexable}:
        sys.exit("ERROR: robots-derived index-eligible map set != the sitemap's map set")
    for p, e in page_state.items():
        if ps.family_of(p) in ("city", "project", "guide", "development", "fact-check") and not e["i"]:
            sys.exit(f"ERROR: {p} is advertised in the sitemap but its document says noindex")
    lastmod_map = {p: e["l"] for p, e in page_state.items() if e["l"]}
    map_paths = [map_path(z) for z in map_indexable]
    sm = reconcile_sitemap(a.out, indexable, city_paths, project_paths, guide_paths,
                           lastmod=lastmod_map, map_paths=map_paths, dev_paths=dev_paths,
                           fc_paths=fc_paths)
    fam, fam_files = write_family_sitemaps(a.out, {
        "zip": [f"/community/{z}/" for z in sorted(pages)],
        "zip-alerts": [f"/community/{z}/" for z, p in pages.items() if p["rule_f"]],
        "zip-development": [f"/community/{z}/" for z, p in pages.items() if p.get("rule_d")],
        "city": city_paths, "project": project_paths, "guide": guide_paths,
        "map": map_paths,
        "project-list": [project_list_path(z) for z in sorted(pages) if pages[z].get("project_list")],
        "development": dev_paths,
        "fact-check": fc_paths},
        lastmod=lastmod_map)
    focus = write_focus_sitemaps(a.out, load_focus_areas(), pages, indexable, lastmod_map)
    state_doc = ps.build_document(page_state, now_stamp, a.build_id, a.commit)
    open(os.path.join(a.out, "sitemaps", "page-state.json"), "w", encoding="utf-8").write(
        json.dumps(state_doc, separators=(",", ":"), sort_keys=True))
    delta["verify"] = ps.verification_sample(state, delta)
    if a.delta_out:
        delta["build_id"], delta["commit"], delta["built_at"] = a.build_id, a.commit, now_stamp
        json.dump(delta, open(a.delta_out, "w", encoding="utf-8"), indent=1, sort_keys=True)

    print(f"documents      : {stats['documents']}")
    print(f"rule F pass    : {npass}")
    print(f"rule F fail    : {len(pages) - npass}")
    print(f"rule D pass    : {ndpass}")
    print(f"indexable      : {len(indexable)} (Rule F OR Rule D)")
    print(f"map pages      : {nmap} (/map/<zip>/; {len(map_indexable)} indexable; "
          f"{map_bytes/1048576:.1f} MB)")
    print(f"city pages     : {ncity}")
    print(f"development    : {len(dev_paths)} dossier pages "
          f"({sum(len(dv.get('withheld') or []) for dv in dossiers.values())} links withheld by the snapshot)")
    print(f"fact-checks    : {len(fc_pages)} claim-check pages + the archive")
    print(f"development    : {n_land_links} land assemblies linked to their page (development/land-index.json)")
    print(f"project pages  : {nproj} ({proj_bytes/1048576:.1f} MB; "
          f"{sum(1 for p in projects.values() if p['held'])} held; {linked} linked from a card; "
          f"{sum(1 for p in projects.values() if not p['tracked'])} no longer tracked; "
          f"{sum(1 for p in pages.values() if p.get('project_list'))} ZIP project lists)")
    print(f"artifact bytes : {stats['bytes']} ({stats['bytes']/1048576:.1f} MB)")
    print(f"avg html bytes : {stats['avg']}")
    print(f"max html bytes : {stats['max']} (zip {stats['max_zip']})")
    print(f"sitemap        : -{sm['removed']} legacy community.html?zip= URLs, "
          f"-{sm['removed_dev']} noindex development-map.html?zip= URLs, "
          f"+{sm['added']} /community/<zip>/ URLs, +{sm['cities']} /city/ URLs, "
          f"+{sm['projects']} /project/ URLs, +{sm['guides']} /guides/ URLs, "
          f"+{sm['maps']} /map/ URLs")
    print("family sitemaps : " + ", ".join(f"{k} {v}" for k, v in fam.items()))
    for slug, r in focus.items():
        print(f"focus sitemap   : {slug} {len(r['eligible'])} listed of {len(r['members'])} members "
              f"(expected {r['expected_zips']}); excluded {sorted(r['excluded'])}")
    print(f"page state     : {len(page_state)} tracked pages, state_hash {state_doc['state_hash']}, "
          f"{'SEED (' + delta['seed_reason'] + ')' if delta['seed'] else 'vs baseline ' + str(delta['baseline_state_hash'])}")
    print(f"semantic delta : +{len(delta['added'])} added, ~{len(delta['changed'])} changed, "
          f"{len(delta['indexability_changed'])} indexability flips, -{len(delta['removed'])} removed "
          f"=> {len(delta['submit'])} URLs to notify")
    print(f"build seconds  : {time.time()-t0:.1f}")
    if stats["documents"] != len(zips):
        sys.exit("ERROR: document count != canonical ZIP count")
    if nmap != stats["documents"]:
        sys.exit("ERROR: /map/<zip>/ pages != community documents")
    if stats["bytes"] + proj_bytes + map_bytes > 900 * 1024 * 1024:
        sys.exit("ERROR: artifact exceeds the safe GitHub Pages budget")
    # dev_indexable_zips is ADDITIVE and exists so the crawler proof can NAME the current
    # members of a control class when a frozen control drifts out of it. The build already
    # computes p["dev_indexable"] per ZIP and threw it away; without it, "Alerts FAIL +
    # development PASS" is underivable from the artifact, so a drifted class-C control can
    # only be replaced by hand-querying production. It changes no document, no robots
    # directive and no sitemap entry — it is a fact about the build, written down.
    dev_idx = sorted(z for z, p in pages.items() if p["dev_indexable"])
    # rule_f_zips: the Rule F evidence set. Since the index-all policy (2026-10-26) it gates
    # NOTHING (every page is indexable); it exists so the crawler proof can still name the
    # evidence-rich and evidence-thin classes as control populations.
    rule_f_zips = sorted(z for z, p in pages.items() if p["rule_f"])
    json.dump({"documents": stats["documents"], "map_routes": nmap, "rule_f_pass": npass,
               "canonical_registry": registry_n, "retired_zips": sorted(retired),
               "unverified_zips": sorted(unverified),
               "coverage_zips": {z: m for z, m in sorted(present.items())},
               "rule_f_fail": len(pages) - npass,
               "rule_d_pass": ndpass,
               "indexable_zips": indexable, "dev_indexable_zips": dev_idx,
               "rule_f_zips": rule_f_zips,
               "sitemap_community_urls": sm["added"],
               "sitemap_dev_urls_removed": sm["removed_dev"],
               "city_pages": city_paths, "sitemap_city_urls": sm["cities"],
               "project_pages": project_paths, "sitemap_project_urls": fam["project"],   # in sitemaps/project.xml
               "development_pages": dev_paths, "sitemap_development_urls": sm["developments"],
               "fact_check_pages": fc_paths, "sitemap_fact_check_urls": sm["fact_checks"],
               "guide_pages": sorted(guide_paths), "sitemap_guide_urls": sm["guides"],
               "family_sitemaps": fam, "family_sitemap_files": fam_files,
               "master_sitemap_families_excluded": list(FAMILY_ONLY),
               "focus_sitemaps": focus,
               "page_state_hash": state_doc["state_hash"], "page_state_pages": len(page_state)},
              open(os.path.join(a.out, "zip-pages-manifest.json"), "w"))
    print("OK")


if __name__ == "__main__":
    main()
