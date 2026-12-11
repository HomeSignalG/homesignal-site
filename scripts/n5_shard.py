#!/usr/bin/env python3
"""N5 - bounded national project->ZIP association build, executed ZIP3 shard by shard.

Freeze basis is preservation.app_project_identity @ phase1-2026-09-01, record_kind
'development'. That table reproduces the accepted national baseline EXACTLY - 234
sources / 925,463 projects / 2,753,802 pairs, and 234 of 234 sources match the accepted
per-source counts with 0 differing. It is an immutable single-transaction capture, so
re-derivation is exact and chunked derivation is safe. Live public.app_projects is NOT
the baseline; it has drifted (+7,040 projects / +12,923 pairs at 2026-09-02 17:30Z) and
that drift is deliberately out of this build.

Per shard: freeze -> boundaries -> recover -> associate -> verify -> discard -> disk.
Advance only if the shard VERIFIED CLEAN **and** free disk is above the floor. Both,
and-not-or: a clean shard can still walk the disk down, and a disk-comfortable shard
carrying phantoms gets built on by hundreds more before anyone notices.
"""
import hashlib
import io
import json
import os
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import identity_aliases as ia  # noqa: E402  - the ONE Python home of the compound-identity rule (twin of sources/identity-aliases.ts)
from n3_pilot import (  # noqa: E402  - one implementation, imported not re-derived
    sql, http, esri, lit, read_dbf, read_shp_polygons, rings_to_multipolygon_wkt,
    SQLPayloadTooLarge,
    paths_to_multilinestring_wkt, rings_to_wkt, PROJECT_REF, TIGER_URL, TIGER_SHA256,
    CANON_SRID, UA, STATS,
)

SNAPSHOT = os.environ.get("SNAPSHOT", "phase1-2026-09-01").strip()
# EVERY BUILD ARTIFACT BELONGS TO A GENERATION. Shard state keyed on snapshot alone cannot
# tell a failed generation from its replacement, so a restart would resume the wrong build
# and a second orchestrator would silently collide with the first. Required, never derived
# from "whichever build is newest": fail closed on a missing or conflicting identity.
GENERATION = os.environ.get("GENERATION", "").strip()
Z3_ENV = os.environ.get("Z3", "AUTO").strip()
MAX_SHARDS = int(os.environ.get("MAX_SHARDS", "1"))
DISK_FLOOR_MB = float(os.environ.get("DISK_FLOOR_MB", "2048"))
# Same basis as the N3/N4 receipts so the floor means the same thing across phases.
DISK_TOTAL_MB = float(os.environ.get("DISK_TOTAL_MB", "11607"))
REG_PATH = "supabase/functions/get-address-report/jurisdiction-registry.json"
ALIAS_DIR = "supabase/functions/get-address-report/identity-aliases"

# Carried-forward gates. These are decisions, not TODOs - see the N5 authorization.
EXCLUDED_SOURCES = {
    "cincinnati-building-permits":
        "socrata four-segment source_key (platform:domain:dataset:ident); the registry "
        "entry carries domain+dataset_id rather than service_url. EXCLUDED until configured - "
        "reported as excluded, never as zero.",
    "cook-county-il-highway-construction-program":
        "no case_number and no identity_fields in the registry; identity is row_id. "
        "EXCLUDED until configured - reported as excluded, never as zero.",
    "lake-county-il-construction-program":
        "no case_number and no identity_fields in the registry; identity is row_id. "
        "EXCLUDED until configured - reported as excluded, never as zero.",
}
WS_FALLBACK_MAX = 300   # per registry per shard: the LIKE net is for the few keys an exact match missed, not a bulk path
UNRECOVERABLE_BASES = ("source_id:row_id", "source_id:title(MUTABLE)")


def say(k, v):
    print(f"{k:<48} {v}", flush=True)


def one(rows, col):
    return rows[0][col] if rows else None



# Target request size for the FIRST attempt. Not a ceiling and not a promise: the server
# is still the authority, and a 413 halves the batch as before. It exists because a fixed
# 25 rows is sized for the worst row in the corpus (an 11 MB polygon) and charges that
# cost to every load - a 250,000-row point insert became ~10,000 sequential requests and
# did not finish inside the job budget.
INSERT_TARGET_BYTES = 2_000_000
INSERT_MAX_ROWS = 1000


def initial_batch_rows(rows, cap=INSERT_MAX_ROWS):
    """First-attempt batch size, from the MEAN length of the rows actually in hand.

    An earlier attempt at a byte budget failed because it was a guessed constant applied
    blind, and one 11 MB row made it wrong. This is different in the two ways that
    mattered: it reads the real rows rather than assuming their size, and the adaptive
    413 halving that now exists is what actually enforces the limit."""
    if not rows:
        return 1
    mean = max(1, sum(len(r) for r in rows) // len(rows))
    return max(1, min(cap, INSERT_TARGET_BYTES // mean))


def insert_batched(prefix, rows, suffix, tag, start=None, on_oversize=None):
    """Send `rows` as INSERT statements, SPLITTING whenever the server says 413.

    WHY ADAPTIVE RATHER THAN A BYTE BUDGET: shard 891 first failed with a 25-ROW cap
    (a polygon WKT is tens of thousands of chars, so 25 dense rings is megabytes). The
    first fix guessed a 4 MB budget and got 413 AGAIN - the guess was simply wrong, and
    a comment claiming it was "measured" made it look verified when it was not. The
    server knows its own limit; the client's job is to react to it.

    On 413 the batch is halved and retried, down to a single row. A SINGLE row that is
    still refused is a hard error - never skipped, because silently dropping geometry
    would look exactly like a successful load.

    Row ORDER is preserved and every row is sent exactly once; the halving only changes
    how they are grouped.
    """
    if start is None:
        start = initial_batch_rows(rows)
        say(f"{tag} first batch", f"{start} rows (mean row "
            f"{(sum(len(r) for r in rows) // max(1, len(rows))):,} chars)")
    i, size = 0, max(1, start)
    while i < len(rows):
        chunk = rows[i:i + size]
        try:
            sql(prefix + ",".join(chunk) + suffix, tag, raise_413=True)
        except SQLPayloadTooLarge:
            if len(chunk) == 1:
                # The SERVER has now proven this single row cannot be transported. That is
                # a measurement, not a prediction - which is why the ceiling is not a
                # constant anywhere in this file.
                if on_oversize is None:
                    # No quarantine channel (e.g. a ZCTA boundary, whose absence would
                    # silently corrupt membership). Fail closed.
                    raise SystemExit(
                        f"STOP: {tag} refused a SINGLE row as 413 ({len(chunk[0])} chars) "
                        "and this table has no quarantine channel. Not skipped.")
                # Quarantine, don't stop (docs rule §8): the record is still WRITTEN, with
                # its geometry marked unusable and the reason recorded, so it lands in the
                # existing unresolved accounting instead of vanishing.
                say(f"{tag} single row {len(chunk[0])} chars", "QUARANTINED (413)")
                on_oversize(chunk[0])
                i += 1
                size = max(1, start)
                continue
            size = max(1, len(chunk) // 2)
            say(f"{tag} 413 - splitting batch", f"{len(chunk)} -> {size}")
            continue
        i += size

def load_registry():
    reg = json.load(open(REG_PATH))
    out = {}
    for plat, lst in reg.items():
        if plat.startswith("_"):
            continue
        for e in lst:
            out[e["registry_id"]] = (plat, e)
    return out


# THE PROVISIONED DISK SIZE IS READ FROM SUPABASE, NOT TYPED IN (founder, 2026-10-01: "i can
# not be doing this for years"). The disk autoscales, so a hand-set DISK_TOTAL_MB goes stale on
# the first resize and then understates free space until builds stop starting. The Management
# API's disk config (attributes.size_gb, GiB - the dashboard's "36 GB" is 36,864 MiB) is read
# once per process; a 512 MiB margin covers the system share the formula does not subtract.
# If the read fails for any reason, DISK_TOTAL_MB is the fallback and the log says so.
DISK_SYSTEM_MARGIN_MB = 512
_DISK_TOTAL = {}


def provisioned_disk_mb():
    if "mb" in _DISK_TOTAL:
        return _DISK_TOTAL["mb"]
    mb, source = DISK_TOTAL_MB, "DISK_TOTAL_MB setting"
    try:
        req = urllib.request.Request(
            f"https://api.supabase.com/v1/projects/{PROJECT_REF}/config/disk",
            headers={"Authorization": f"Bearer {os.environ['SUPABASE_ACCESS_TOKEN']}",
                     "Accept": "application/json", "User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            gb = float((json.loads(r.read().decode()).get("attributes") or {})["size_gb"])
        if gb > 0:
            mb, source = gb * 1024 - DISK_SYSTEM_MARGIN_MB, f"Supabase disk config ({gb:g} GB)"
    except Exception as e:  # noqa: BLE001 - any failure falls back to the setting, loudly
        source = f"DISK_TOTAL_MB setting - Supabase disk config unreadable ({type(e).__name__})"
    _DISK_TOTAL["mb"] = mb
    print(f"{'provisioned disk MB':38} {mb:,.0f}  [{source}]", flush=True)
    return mb


def disk_free_mb():
    r = sql("select (pg_database_size(current_database())/1048576.0) db, "
            "(select coalesce(sum(size),0)/1048576.0 from pg_ls_waldir()) wal;", "disk")
    db = float(r[0]["db"])
    wal = float(r[0]["wal"])
    return provisioned_disk_mb() - (db + wal), db, wal


# ---------------------------------------------------------------- boundaries

_TIGER = {"raw": None, "geoid_to_idx": None}


def tiger_index():
    """Download and index the TIGER ZCTA archive ONCE per run, not once per shard."""
    if _TIGER["raw"] is not None:
        return _TIGER
    t0 = time.time()
    req = urllib.request.Request(TIGER_URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=1800) as r:
        blob = r.read()
    sha = hashlib.sha256(blob).hexdigest()
    if sha != TIGER_SHA256:
        raise SystemExit(f"STOP: TIGER sha256 changed; expected {TIGER_SHA256} got {sha}")
    zf = zipfile.ZipFile(io.BytesIO(blob))
    base = next(n for n in zf.namelist() if n.endswith(".shp"))[:-4]
    prj = " ".join(zf.read(base + ".prj").decode("latin-1").split()).upper()
    if "NORTH_AMERICAN_1983" not in prj and "NAD83" not in prj:
        raise SystemExit("STOP: unexpected .prj; refusing to guess a CRS")
    n_rec, _fields, rows = read_dbf(zf.read(base + ".dbf"))
    if n_rec != 33791:
        raise SystemExit(f"STOP: national ZCTA feature count moved: {n_rec} != 33791")
    idx = {}
    for i, row in enumerate(rows):
        if row is None:
            continue
        g = row.get("GEOID20") or row.get("ZCTA5CE20")
        if g:
            idx[g] = i
    _TIGER["raw"] = zf.read(base + ".shp")
    _TIGER["geoid_to_idx"] = idx
    say("TIGER archive bytes", f"{len(blob):,}")
    say("TIGER sha256 matches the B1/N2A/N3/N4 pin", "yes")
    say("TIGER dbf records", f"{n_rec:,}")
    say("TIGER GEOIDs indexed", f"{len(idx):,}")
    say("TIGER download+index seconds", round(time.time() - t0, 1))
    return _TIGER


def load_boundaries(z3, zips):
    t = tiger_index()
    idx = t["geoid_to_idx"]
    wanted = {z: idx[z] for z in zips if z in idx}
    missing = sorted(set(zips) - set(wanted))
    shapes, _ = read_shp_polygons(t["raw"], set(wanted.values()))
    sql(f"delete from geo.n5_zcta where z3={lit(z3)};", "clear zcta")
    vals, loaded = [], 0
    for zc, i in sorted(wanted.items()):
        rings = shapes.get(i)
        if not rings:
            missing.append(zc)
            continue
        wkt = rings_to_multipolygon_wkt(rings, zc)
        vals.append(f"({lit(z3)},{lit(zc)},ST_GeomFromText({lit(wkt)},{CANON_SRID}))")
        loaded += 1
    insert_batched("insert into geo.n5_zcta (z3,zcta5,geom) values ", vals,
                   " on conflict (z3,zcta5) do update set geom=excluded.geom;", "zcta ins")
    r = sql(f"select count(*) n, count(*) filter (where not ST_IsValid(geom)) bad, "
            f"coalesce(sum(ST_NPoints(geom)),0) pts from geo.n5_zcta where z3={lit(z3)};", "zcta chk")
    return loaded, sorted(set(missing)), int(r[0]["n"]), int(r[0]["bad"]), int(r[0]["pts"])


# ---------------------------------------------------------------- recovery

# Ceiling on the identity IN-list, independent of what a publisher declares: a big
# maxRecordCount is not a promise about URL/body handling, and 250 identities is
# already 19x the old fixed 10.
BATCH_IDENT_MAX = 250
# A publisher that fails this many identities in a row one-at-a-time is down, not
# flaky; grinding 47,000 singles against it is not recovery.
BATCH_SINGLE_FAIL_LIMIT = 25


def recover_shard(z3, registry):
    """Recover authoritative geometry for RECOVERY-class projects in this shard.

    Publisher feature multiplicity is preserved (one row per source_key x OBJECTID) and a
    recovered feature is keyed by the FROZEN identity we asked for, never by the string the
    publisher echoes back - the N4 trailing-space defect. Geometry already in geo.n5_geom
    from an earlier shard is a cache HIT and is not refetched.

    CANONICAL DATA - geo.n5_geom is no longer RECOVERY-only. This path writes
    provenance='recovered_authoritative'; the PROVEN materialisation writes
    'proven_stored_point' with feature_id 'pt:1' ('pt:2' and beyond are RESERVED and
    UNDEFINED - no code path emits them). PRESENCE IN THE TABLE IS THEREFORE NO LONGER A
    TREATMENT GATE; `provenance` is. The column is NOT NULL with NO DEFAULT on purpose, so
    a new writer must state which kind of geometry it is writing rather than inheriting one
    by omission. Rows are never refreshed (ON CONFLICT DO NOTHING), so the FIRST acquisition
    is the durable vintage in recovered_at - which is also why deleting rows from this table
    is what would break vintage, not writing to it."""
    rows = sql(f"""select registry_id,
                          count(distinct source_key) filter (where source_key_basis is null
                              or source_key_basis not in ({','.join(lit(b) for b in UNRECOVERABLE_BASES)})) recoverable,
                          count(distinct source_key) filter (where source_key_basis in
                              ({','.join(lit(b) for b in UNRECOVERABLE_BASES)})) unstable
                     from geo.n5_frozen
                    where z3={lit(z3)} and treatment='RECOVERY'
                    group by 1 order by 1;""", "rec sources")
    incomplete = {x["registry_id"] for x in sql(
        "select distinct registry_id from geo.n5_recovery_attempt where not complete;",
        "incomplete attempts", read_only=True)}
    if incomplete:
        say("registries with an UNFINISHED earlier attempt", ", ".join(sorted(incomplete)))
    report = []
    for r in rows:
        rid = r["registry_id"]
        n_unstable = int(r["unstable"] or 0)
        if rid in EXCLUDED_SOURCES:
            report.append({"registry_id": rid, "status": "EXCLUDED", "unstable": n_unstable,
                           "reason": EXCLUDED_SOURCES[rid]})
            continue
        keys = [x["source_key"] for x in sql(
            f"""select distinct source_key from geo.n5_frozen
                 where z3={lit(z3)} and treatment='RECOVERY' and registry_id={lit(rid)}
                   and (source_key_basis is null or source_key_basis not in
                        ({','.join(lit(b) for b in UNRECOVERABLE_BASES)}))
                 order by source_key;""", "rec keys")]
        if not keys:
            report.append({"registry_id": rid, "status": "NO_RECOVERABLE_KEYS",
                           "unstable": n_unstable})
            continue
        # A HIT MUST BE RECOVERED GEOMETRY. A key that was PROVEN in an earlier generation has one
        # provenance=proven_stored_point row (pt:1); publish and the key verdicts read only
        # recovered_authoritative rows, so counting that row as a hit left every such key unfetched
        # and filed it RECOVERY_NOT_RETURNED (mdot-stip-projects, 601 keys, 2026-12-06).
        # PRESENCE IS NOT COMPLETENESS. insert_batched writes a registry's features in
        # chunks, so a process killed mid-insert leaves SOME of a key's features behind -
        # and a probe that asks only "is this source_key present?" then reads those keys
        # as done and never asks for the rest. That is a permanent hole that looks exactly
        # like a project with less geometry to find. geo.n5_recovery_attempt.complete is
        # the marker: a registry with an unfinished attempt anywhere is re-asked in full.
        # Nothing is deleted - the re-fetch inserts ON CONFLICT DO NOTHING, so existing
        # rows keep their first-acquisition vintage and only the missing features arrive.
        if rid in incomplete:
            cached, forced = set(), True
            say(f"  {rid} cache BYPASSED", "an earlier attempt did not complete")
        else:
            # The same key set as `keys` above, reached by JOIN rather than by inlining every
            # source_key as a literal. read_only=True runs a write-word scanner over the whole
            # statement text, and publisher data is not SQL: the live key
            # 'arcgis:centre-county-pa-building-permits:Call In R Fi' reads as the verb CALL and
            # crashed shard 168 (audit 2026-09-25). Only fixed literals remain in the text now.
            cached, forced = {x["source_key"] for x in sql(
                f"""select distinct g.source_key
                      from geo.n5_geom g
                      join geo.n5_frozen f on f.source_key = g.source_key
                     where f.z3={lit(z3)} and f.treatment='RECOVERY' and f.registry_id={lit(rid)}
                       and g.provenance = 'recovered_authoritative'
                       and (f.source_key_basis is null or f.source_key_basis not in
                            ({','.join(lit(b) for b in UNRECOVERABLE_BASES)}));""",
                "cache probe", read_only=True)}, False
        todo = [k for k in keys if k not in cached]
        st = {"registry_id": rid, "status": "OK", "projects": len(keys),
              "cache_hits": len(cached), "fetched": 0, "features": 0, "unstable": n_unstable}
        if forced:
            st["cache_bypassed"] = True
        if todo:
            plat, entry = registry.get(rid, (None, None))
            if entry is None or not entry.get("service_url"):
                st["status"] = "EXCLUDED"
                st["reason"] = "no service_url in jurisdiction-registry.json"
                report.append(st)
                continue
            # Claim the attempt as INCOMPLETE first, so a process killed anywhere inside
            # fetch_features leaves a durable marker instead of an absence.
            sql(f"""insert into geo.n5_recovery_attempt
                      (z3,registry_id,projects_in_shard,cache_hits,fetched,features,
                       complete,started_at,completed_at)
                    values ({lit(z3)},{lit(rid)},{len(keys)},{len(cached)},0,0,
                            false,now(),null)
                    on conflict (z3,registry_id) do update set
                      complete=false, started_at=now(), completed_at=null;""", "rec claim")
            st.update(fetch_features(rid, entry, todo, z3))
        sql(f"""insert into geo.n5_recovery_attempt
                  (z3,registry_id,projects_in_shard,cache_hits,fetched,features,bytes_in,requests,
                   complete,completed_at)
                values ({lit(z3)},{lit(rid)},{len(keys)},{len(cached)},{st.get('fetched',0)},
                        {st.get('features',0)},{st.get('bytes_in',0)},{st.get('requests',0)},
                        true,now())
                on conflict (z3,registry_id) do update set
                  projects_in_shard=excluded.projects_in_shard, cache_hits=excluded.cache_hits,
                  fetched=excluded.fetched, features=excluded.features,
                  complete=true, completed_at=now();""", "rec attempt")
        report.append(st)
    return report


def load_entry_aliases(entry, alias_dir=None):
    """(alias_file | None, problem | None) for an entry that opts in with identity_aliases_file.

    The connector (sources/arcgis.ts) and this fetcher MUST key a record identically, so both read the same generated file
    through the same rule (scripts/identity_aliases.py <-> sources/identity-aliases.ts). An opted-in entry whose file cannot be
    used is EXCLUDED here, never fetched under legacy keys: the stored keys may already be alias keys, and fetching them as
    bare ids would find the wrong feature or none (reported as EXCLUDED, never as zero)."""
    name = entry.get("identity_aliases_file")
    if not name:
        return None, None
    path = os.path.join(alias_dir or ALIAS_DIR, name)
    try:
        obj = ia.load_alias_file(path)
    except (OSError, ValueError) as ex:
        return None, f"identity_aliases_file {name} unreadable: {ex}"
    bad = ia.validate_alias_file(obj)
    if bad:
        return None, f"identity_aliases_file {name} unsound: {'; '.join(bad)[:200]}"
    cn = (entry.get("column_map") or {}).get("case_number")
    if obj.get("registry_id") != entry.get("registry_id") or obj.get("id_field") != cn:
        return None, f"identity_aliases_file {name} does not belong to {entry.get('registry_id')}/{cn}"
    if entry.get("identity_fields"):
        return None, "identity_fields and identity_aliases_file are mutually exclusive"
    return obj, None


def fetch_features(rid, entry, keys, z3):
    """Fetch authoritative geometry for `keys` from the publisher layer."""
    url = entry["service_url"]
    cm = entry.get("column_map") or {}
    ident = entry.get("identity_fields") or cm.get("case_number")
    if isinstance(ident, list):
        if len(ident) != 1:
            return {"status": "EXCLUDED",
                    "reason": f"compound identity {ident} is not supported by this pass"}
        ident = ident[0]
    alias_file, alias_problem = load_entry_aliases(entry)
    if alias_problem:
        return {"status": "EXCLUDED", "reason": alias_problem}
    # An alias identity '<id>#<OBJECTID>' is answered by the BARE id's features, then routed by OBJECTID with the same rule the
    # connector uses. Querying `ident IN ('<id>#<oid>')` would find nothing; stripping '#' blindly would break ids that really
    # contain it - so only identities the file lists are translated.
    alias_rev = ia.reverse_index(alias_file) if alias_file else {}
    oid_field = alias_file["oid_field"] if alias_file else None
    b0, r0 = STATS["bytes_in"], STATS["requests"]
    meta, why = http(url, {"f": "json"})
    if meta is None or esri(meta):
        return {"status": "PUBLISHER_UNREACHABLE", "reason": str(why or esri(meta))[:200]}
    gtype = meta.get("geometryType")
    fields = {f.get("name"): f.get("type") for f in (meta.get("fields") or [])}
    quoted = fields.get(ident) == "esriFieldTypeString"
    # Map the publisher's ECHO back to the frozen identity we asked for (N4 defect).
    cases = {}
    for k in keys:
        # arcgis keys are platform:registry_id:ident, so everything after the SECOND
        # colon is the identity - the same split N3/N4 used. Taking the last segment
        # instead would truncate any identity that itself contains a colon.
        parts = k.split(":", 2)
        if len(parts) != 3:
            return {"status": "EXCLUDED",
                    "reason": f"source_key {k!r} is not platform:registry:ident; "
                              f"a 4-segment (socrata) key needs its own parser"}
        cases.setdefault(parts[2].strip(), k)
    # the identities to ASK the publisher for: aliases map to their bare id (deduplicated; one id may serve several keys)
    want = sorted({alias_rev[c][0] if c in alias_rev else c for c in cases})
    feats, unasked, errors = [], [], 0
    # BATCH SIZE COMES FROM THE PUBLISHER, NOT FROM A CONSTANT. It was a hardcoded 10,
    # which is ~4,700 sequential POSTs for a 47k-project shard (722 / little-rock-permits)
    # and does not finish inside the job budget. The request is a POST, so the 2,048-char
    # GET ceiling never applied. One identity can map to SEVERAL features - multiplicity is
    # deliberately preserved - so the identity chunk stays well under the record cap and the
    # exceededTransferLimit guard below still decides, never this arithmetic.
    declared = meta.get("maxRecordCount")
    try:
        declared = int(declared)
    except (TypeError, ValueError):
        declared = 0
    chunk = max(10, min(BATCH_IDENT_MAX, declared // 4)) if declared > 0 else 10
    say(f"  {rid} identity batch", f"{chunk} (publisher maxRecordCount {declared or 'undeclared'})")
    i, singles_failed = 0, 0
    while i < len(want):
        part = want[i:i + chunk]
        vals = ",".join(("'" + c.replace("'", "''") + "'") if quoted else c for c in part)
        j, why2 = http(url + "/query", {"where": f"{ident} IN ({vals})",
                                        "outFields": f"{ident},{oid_field}" if oid_field else ident,
                                        "returnGeometry": "true", "outSR": str(CANON_SRID),
                                        "f": "json"}, method="POST")
        if j is None or esri(j):
            # NARROW THE BLAST RADIUS BEFORE COUNTING A LOSS. At the old fixed 10 an error
            # skipped 10 projects; at 250 it would silently skip 250, and a skipped project
            # is not an error the reader sees - it is a project quietly reclassified from
            # geometry_verified to legacy_unsupported. So halve and retry, and only give up
            # on the ONE identity that actually fails.
            if len(part) > 1:
                chunk = max(1, len(part) // 2)
                continue
            errors += 1
            singles_failed += 1
            if singles_failed > BATCH_SINGLE_FAIL_LIMIT:
                return {"status": "PUBLISHER_UNREACHABLE",
                        "reason": f"{singles_failed} consecutive single-identity failures "
                                  f"({why2 or esri(j)}); refusing to grind the remaining "
                                  f"{len(want) - i} identities",
                        "bytes_in": STATS["bytes_in"] - b0,
                        "requests": STATS["requests"] - r0}
            i += 1
            continue
        if j.get("exceededTransferLimit"):
            if len(part) == 1:
                raise SystemExit(f"STOP: {rid} capped a SINGLE identity; refusing a "
                                 f"truncated recovery")
            chunk = max(1, len(part) // 2)
            say(f"  {rid} transfer limit - halving batch", f"{len(part)} -> {chunk}")
            continue
        singles_failed = 0
        for ft in j.get("features") or []:
            attrs = ft.get("attributes") or {}
            echo = str(attrs.get(ident))
            routed = ia.source_identity(echo.strip(), attrs.get(oid_field), alias_file) if alias_file else echo.strip()
            sk = cases.get(routed)
            if sk is None:
                unasked.append(echo)
                continue
            feats.append((sk, ft))
        i += len(part)
        if len(want) > 2000 and (i // chunk) % 20 == 0:
            say(f"  {rid} recovery progress", f"{i:,} / {len(want):,} identities")
    # WHITESPACE FALLBACK. The key is the publisher's identity STRIPPED (cases[] above and the connector both strip), but
    # some publishers STORE the identity with stray whitespace: ' 5081163', ' STP BP24(14)', 'AP-2026-0001\r\n',
    # 'LDPSM-2024-00001\r\n'. `ident IN ('5081163')` is an exact match and returns nothing for them, so a key the
    # publisher still serves was filed RECOVERY_NOT_RETURNED (weld, charlotte, vtrans, timnath: 16 keys, 2026-12-09).
    # Only for keys the exact query returned nothing for, ask by LIKE '%key%' and accept a feature ONLY when its
    # stripped identity equals the key exactly, so the wider net can never attach a different record.
    got = {sk for sk, _ in feats}
    missing = sorted(c for c, sk in cases.items() if sk not in got and "%" not in c)
    ws_found = 0
    if quoted and not alias_file and 0 < len(missing) <= WS_FALLBACK_MAX:
        wk = {c: cases[c] for c in missing}
        wchunk, wi = 10, 0
        while wi < len(missing):
            part = missing[wi:wi + wchunk]
            cond = " OR ".join(f"{ident} LIKE '%{c.replace(chr(39), chr(39) * 2)}%'" for c in part)
            j, _why = http(url + "/query", {"where": cond, "outFields": ident, "returnGeometry": "true",
                                            "outSR": str(CANON_SRID), "f": "json"}, method="POST")
            if j is None or esri(j) or j.get("exceededTransferLimit"):
                if len(part) > 1:
                    wchunk = max(1, len(part) // 2)
                    continue
                errors += 1   # one identity that cannot be asked: it stays unreturned, and is counted
                wi += 1
                continue
            for ft in j.get("features") or []:
                sk = wk.get(str((ft.get("attributes") or {}).get(ident)).strip())
                if sk is not None:
                    feats.append((sk, ft))
                    ws_found += 1
            wi += len(part)
        if ws_found:
            say(f"  {rid} whitespace fallback", f"{ws_found} feature(s) found for keys the exact query missed")
    # A registry-wide acquisition has no originating shard, and `lit(None)` would write
    # the literal string 'None' into a char(3) column rather than SQL NULL - i.e. a
    # fabricated provenance value that looks like a ZIP3. Emit NULL instead.
    z3sql = lit(z3) if z3 else "null"
    rows = []
    oversize = {}
    # FEATURE_ID MUST BE A FUNCTION OF THE FEATURE, NOT OF THE FETCH. It used to be
    # `<identity>#<global counter>`, so the SAME feature got a different id in a run that
    # asked for a different set of keys - and (source_key, feature_id) is the conflict
    # target, so ON CONFLICT DO NOTHING could not see it as already present. Re-fetching an
    # already-recovered key therefore INSERTED a second copy of its geometry instead of
    # no-opping. Measured on shard 722 / little-rock-permits after the completeness-marker
    # re-fetch: 467 keys held rows from both runs, 1,961 old against 1,929 new.
    #
    # The id is now `<identity>#<index within THAT identity's features, ordered by the
    # geometry itself>`. Ordering by geometry rather than by response order is what makes
    # it stable: a publisher is under no obligation to return one permit's features in the
    # same sequence twice. Multiplicity is still preserved exactly - a permit that really
    # does carry 80 features keeps 80 rows, #0..#79. That multiplicity is REAL, not an
    # artefact: shard 720 ran once, cleanly, and its heaviest key holds 80 rows with 80
    # distinct feature_ids and ONE distinct geometry, straight from the publisher.
    prepared = {}
    for sk, ft in feats:
        g = ft.get("geometry") or {}
        # rings_to_wkt returns a (wkt, reason) PAIR - a malformed publisher ring set is
        # reported rather than raised, so one bad record cannot end the batch. paths_ and
        # POINT return a bare string. Unpacking the pair is not optional: assigning it
        # whole stringifies the tuple into the SQL as ('MULTIPOLYGON(...)', None) and
        # Postgres rejects it with "parse error at position 2 within geometry".
        if "rings" in g:
            wkt, bad = rings_to_wkt(g["rings"], sk)
        elif "paths" in g:
            wkt, bad = paths_to_multilinestring_wkt(g["paths"]), None
        elif "x" in g and "y" in g:
            wkt, bad = f"POINT({g['x']} {g['y']})", None
        else:
            wkt, bad = None, "NO_GEOMETRY"
        echoed = str((ft.get("attributes") or {}).get(ident, "")).strip()
        prepared.setdefault(sk, []).append((echoed, wkt, bad))
    for sk in sorted(prepared):
        # Sort key is deterministic and total: geometry-less rows last, then the WKT, then
        # the reason. Identical geometries tie and take consecutive indices, which is what
        # keeps the count right without inventing a distinction the publisher did not make.
        group = sorted(prepared[sk], key=lambda t: (t[1] is None, t[1] or "", t[2] or ""))
        for idx, (echoed, wkt, bad) in enumerate(group):
            oid = f"{echoed}#{idx}"
            if not wkt:
                reason = bad or "no usable geometry"
                rows.append(f"({lit(sk)},{lit(rid)},{lit(oid)},3,null,{lit(reason)},{z3sql},"
                            f"'recovered_authoritative')")
            else:
                # Dollar-quoted, as the pilot loaders do: a polygon WKT runs to tens of
                # thousands of characters and must not be re-escaped per quote.
                row = (f"({lit(sk)},{lit(rid)},{lit(oid)},1,"
                       f"ST_GeomFromText($g${wkt}$g$,{CANON_SRID}),null,{z3sql},"
                       f"'recovered_authoritative')")
                rows.append(row)
                # If the server later refuses this row alone as 413, it is written instead
                # as outcome=3 with the reason - the same quarantine channel a malformed
                # ring set uses. The record survives; only its geometry is unusable.
                oversize[row] = (
                    f"({lit(sk)},{lit(rid)},{lit(oid)},3,null,"
                    f"{lit('WKT_EXCEEDS_TRANSPORT_LIMIT:' + str(len(wkt)) + ' chars')},"
                    f"{z3sql},'recovered_authoritative')")
    quarantined = []

    def _quarantine(row_sql):
        q = oversize.get(row_sql)
        if q is None:
            # Only a geometry row can be quarantined; anything else must not be swallowed.
            raise SystemExit("STOP: geom ins oversize row has no quarantine form")
        sql("insert into geo.n5_geom (source_key,registry_id,feature_id,outcome,geom,"
            "invalid_reason,first_z3,provenance) values " + q
            + " on conflict (source_key,feature_id) do nothing;", "geom quarantine")
        quarantined.append(q)

    insert_batched(
        "insert into geo.n5_geom (source_key,registry_id,feature_id,outcome,geom,"
        "invalid_reason,first_z3,provenance) values ", rows,
        " on conflict (source_key,feature_id) do nothing;", "geom ins",
        on_oversize=_quarantine)
    if quarantined:
        say("features QUARANTINED as untransportable WKT", len(quarantined))
    return {"status": "OK", "fetched": len(keys), "features": len(feats),
            "geometry_type": gtype, "batch_errors": errors, "unasked_echoes": len(unasked),
            "bytes_in": STATS["bytes_in"] - b0, "requests": STATS["requests"] - r0}


# ---------------------------------------------------------------- association

# The per-shard association CTE chain does the spatial work for every legacy pair, and
# the remaining shards are the dense metros: 761 (Fort Worth / TxDOT) carries 13,590
# projects / 15,677 pairs and hit the DEFAULT statement timeout -
#   ERROR: 57014: canceling statement due to statement timeout
# That is a time limit on correct work, not a defect in the query, so the fix is to give
# the heavy statements a longer budget rather than to simplify what they check. Each
# Management API request is its own session, so a plain SET applies to that request only.
HEAVY_TIMEOUT_SQL = "set statement_timeout = '600s';\n"


def build_associations(z3):
    """One evidence row per frozen legacy pair, plus geometry-only additions.

    Membership is exact ST_Intersects against authoritative geometry. No centroid, no
    radius, no bounding box, no nearest-ZIP, no buffer, no simplification, no snapping,
    and no ST_MakeValid. Proven-POINT projects use their frozen stored coordinates and
    are never refetched. Feature multiplicity supports an association but cannot inflate
    a project's count: the ZIP set is reduced to distinct at PROJECT identity before any
    row is written, and the table is keyed (source_key, zip, evidence)."""
    return f"""
with fr as (select * from geo.n5_frozen where z3={lit(z3)}),
proj as (select source_key, max(treatment) treatment,
                bool_or(source_key_basis in ({','.join(lit(b) for b in UNRECOVERABLE_BASES)})) unstable
           from fr group by source_key),
bnd as (select zcta5, geom from geo.n5_zcta where z3={lit(z3)}),
pt as (select distinct fr.source_key, ST_SetSRID(ST_MakePoint(fr.lng, fr.lat), {CANON_SRID}) g
         from fr join proj p using (source_key)
        where p.treatment='PROVEN' and fr.lat is not null and fr.lng is not null),
rec as (select g.source_key, g.geom g
          from geo.n5_geom g join proj p on p.source_key=g.source_key
         where p.treatment='RECOVERY' and g.geom is not null),
allgeom as (select * from pt union all select * from rec),
ver as (select distinct a.source_key, b.zcta5::text zip
          from allgeom a join bnd b on ST_Intersects(a.g, b.geom)),
hasg as (select distinct source_key from allgeom),
legacy as (select distinct source_key, zip::text zip from fr),
cls as (
  select l.source_key, l.zip,
         case when v.source_key is not null then 1
              when p.treatment in ('NOAUTH','HIST_UNRECOVERABLE','IDENT_UNRESOLVED') then 2
              when b.zcta5 is null then 2
              when h.source_key is not null then 3
              else 4 end ev
    from legacy l
    join proj p using (source_key)
    left join ver  v on v.source_key=l.source_key and v.zip=l.zip
    left join bnd  b on b.zcta5=l.zip
    left join hasg h on h.source_key=l.source_key),
adds as (select v.source_key, v.zip, 1 ev from ver v
          where not exists (select 1 from legacy l
                             where l.source_key=v.source_key and l.zip=v.zip))
"""


def associate(z3):
    # GENERATION-SCOPED (docs/n5-generation-publish-part-d.sql D5): the table still holds the
    # legacy build, keyed without a generation, so an insert that named none collided with
    # it and every drifted prefix halted. Every read below filters on the same generation.
    q = HEAVY_TIMEOUT_SQL + build_associations(z3) + f"""
insert into geo.n5_association (generation_id, source_key, zip, evidence)
select {lit(GENERATION)}, source_key, zip::char(5), ev from (select * from cls union all select * from adds) z
on conflict do nothing;"""
    sql(q, "associate " + z3)


def record_key_verdicts(z3, rec):
    """Persist the per-key verdicts this shard MADE (docs/n5-generation-publish-part-d.sql D4).

    The shard already decides these and used to print them and move on, so the accounting
    stage had no evidence for them and INV-1 could never pass (audit 2026-09-25 #10). Every
    class is read from this shard's own decision; nothing is inferred:
      REGISTRY_UNCLASSIFIED       the frozen treatment is UNCLASSIFIED (no accepted_source row)
      SOURCE_EXCLUDED             recover_shard reported the registry EXCLUDED
      RECOVERY_UNSTABLE_IDENTITY  the key's identity basis is one recovery cannot use
      RECOVERY_NOT_RETURNED       the registry's recovery completed (status OK) and the key
                                  has no geometry row at all
    A key spanning prefixes gets the same verdict from each shard, hence ON CONFLICT."""
    excluded = sorted({r["registry_id"] for r in rec if r.get("status") == "EXCLUDED"})
    recovered_ok = sorted({r["registry_id"] for r in rec if r.get("status") == "OK"})
    arr = lambda xs: "array[" + ",".join(lit(x) for x in xs) + "]::text[]"
    unstable = ",".join(lit(b) for b in UNRECOVERABLE_BASES)
    sql(HEAVY_TIMEOUT_SQL + f"""
insert into geo.n5_generation_key_verdict (generation_id, source_key, registry_id, verdict, detail)
select distinct on (f.source_key) {lit(GENERATION)}, f.source_key, f.registry_id, v.verdict,
       jsonb_build_object('z3', {lit(z3)}, 'treatment', f.treatment,
         'basis', coalesce(f.source_key_basis, 'UNKNOWN_ROW_LEFT_APP_PROJECTS'))
  from geo.n5_frozen f
  cross join lateral (select exists (select 1 from geo.n5_geom g where g.source_key = f.source_key
                                       and g.provenance = 'recovered_authoritative') as has_geom) h
  cross join lateral (select case
      when f.treatment = 'UNCLASSIFIED' then 'REGISTRY_UNCLASSIFIED'
      -- a RECOVERY key WITH geometry (cached from any earlier shard) is decided by that
      -- geometry, not by why this run could not fetch more: no verdict is recorded for it
      when f.treatment = 'RECOVERY' and h.has_geom then null
      when f.treatment = 'RECOVERY' and f.registry_id = any ({arr(excluded)}) then 'SOURCE_EXCLUDED'
      when f.treatment = 'RECOVERY' and f.source_key_basis in ({unstable}) then 'RECOVERY_UNSTABLE_IDENTITY'
      when f.treatment = 'RECOVERY' and f.registry_id = any ({arr(recovered_ok)}) then 'RECOVERY_NOT_RETURNED'
    end as verdict) v
 where f.z3 = {lit(z3)} and v.verdict is not null
 order by f.source_key, v.verdict
on conflict (generation_id, source_key) do nothing;""", "key verdicts " + z3)
    return int(one(sql(f"""select count(*) n from geo.n5_generation_key_verdict v
                            where v.generation_id={lit(GENERATION)}
                              and v.detail->>'z3' = {lit(z3)};""", "verdicts n", read_only=True), "n"))


def shard_counts(z3):
    q = HEAVY_TIMEOUT_SQL + build_associations(z3) + """
select (select count(*) from legacy) legacy_pairs,
       (select count(*) from cls where ev=1) v1,
       (select count(*) from cls where ev=2) v2,
       (select count(*) from cls where ev=3) v3,
       (select count(*) from cls where ev=4) v4,
       (select count(*) from adds) adds,
       (select count(distinct source_key) from proj) projects,
       (select count(*) from hasg) with_geom,
       (select count(*) from proj where unstable) unstable_projects;"""
    return sql(q, "counts " + z3, read_only=True)[0]


# ---------------------------------------------------------------- one shard

def freeze_zips(z3):
    """The distinct ZIPs this shard's slice actually contains, read from the frozen basis.

    Derived from preservation.app_project_identity itself rather than from the canonical ZIP
    registry, so the list is total by construction: a ZIP present in the basis but absent
    from the registry would otherwise be skipped silently, and the freeze would look clean.
    """
    rows = sql(f"""select distinct e.zip as zip
                     from public.n5_expected_captured({lit(SNAPSHOT)}) e
                    where e.zip >= {lit(z3 + "00")} and e.zip <= {lit(z3 + "99")}
                    order by e.zip;""", f"freeze zips {z3}", read_only=True)
    return [r["zip"] for r in rows]


def run_shard(z3):
    say("", "")
    say("=" * 48, "")
    say("SHARD", z3)
    t_shard = time.time()
    man = sql(f"""select projects, pairs, zips, checksum from geo.n5_shard
                   where snapshot_id={lit(SNAPSHOT)} and generation_id={lit(GENERATION)}
                     and z3={lit(z3)};""", "manifest", read_only=True)[0]
    say("manifest projects / pairs / zips",
        f"{man['projects']} / {man['pairs']} / {man['zips']}")

    # 1 - FREEZE this shard's slice of the frozen baseline
    #
    # ONE STATEMENT PER ZIP, not one for the whole prefix. The single-statement form fit
    # 540 shards and then stopped fitting: shard 662 (148,286 pairs, 1.56x shard 571's
    # 95,182) halted three times at the ~120 s statement ceiling with the insert rolled
    # back each time - geo.n5_frozen for that prefix stayed 0, so the failure was clean and
    # repeatable, only never-ending. An index took the planner cost 181,525 -> 38,407 and it
    # STILL did not fit, because the cost that remains is per-ROW (the app_projects lookup
    # and the write), not the scan; app_refresh_sweep and dev_refresh_tick running alongside
    # were enough to spend the rest.
    #
    # ZIP4 buckets were tried first and were not fine enough: prefix 662 has only four
    # non-empty ones (6620 42,302 · 6621 65,029 · 6622 40,719 · 6625 398), so the largest is
    # still 44% of the shard - 6620 committed in ~55 s and 6621 exceeded the bucket timeout.
    # A prefix's ZIP count is bounded (25 here) and its rows divide over them, so per-ZIP is
    # the granularity that does not need re-tuning for the next dense shard.
    #
    # The predicate carries BOTH left(zip,3) and the ZIP. The ZIP is the index cond; the
    # left(zip,3) is what lets the planner USE the partial index at all, since it cannot
    # prove a bare ZIP equality implies the index's prefix list. Redundant to a reader,
    # load-bearing to the planner (EXPLAIN: 230 with it, seq scan without).
    #
    # Fails safe: the delete runs once, before any chunk, so a chunk that fails leaves a
    # PARTIAL slice - and the checksum gate immediately below compares projects, pairs and
    # the order-independent checksum against the manifest, so a partial slice halts as
    # FREEZE_DRIFT rather than being built on. The next run deletes and redoes it.
    sql(f"delete from geo.n5_frozen where z3={lit(z3)};", "clear frozen")
    zips = freeze_zips(z3)
    say("freeze ZIPs in this slice", f"{len(zips)} (manifest says {man['zips']})")
    if not zips:
        return halt(z3, "FREEZE_EMPTY", {"zips": 0})
    for z in zips:
        sql(f"""set statement_timeout='110s';
                insert into geo.n5_frozen (z3,source_key,zip,source_seq,registry_id,treatment,lat,lng,source_key_basis)
                select {lit(z3)}, e.source_key, e.zip, e.source_seq,
                       coalesce(e.registry_id,'(null)'),
                       coalesce(a.treatment,'UNCLASSIFIED'), e.lat, e.lng, p.source_key_basis
                  from public.n5_expected_captured({lit(SNAPSHOT)}) e
                  left join geo.n5_accepted_source a
                         on a.registry_id = coalesce(e.registry_id,'(null)')
                  left join public.app_projects p on p.id = e.app_project_id
                 where e.zip = {lit(z)};""", f"freeze {z}")
    # The whole table was just replaced, so its planner statistics describe the PREVIOUS
    # shard until autoanalyze happens to catch up. Cheap here, and it removes the
    # stale-statistics class of plan blow-up on the dense shards. Hardening: it is not
    # a proven cause of the 934 timeout, only a risk this removes.
    sql("analyze geo.n5_frozen;", "analyze frozen")
    chk = sql(f"""select count(*) rows, count(distinct source_key) projects,
                         count(distinct source_key||'|'||zip) pairs, count(distinct zip) zips,
                         sum(('x'||substr(md5(source_key||'|'||zip||'|'||coalesce(source_seq::text,'')),1,8))::bit(32)::bigint) ck
                    from geo.n5_frozen where z3={lit(z3)};""", "freeze chk", read_only=True)[0]
    say("frozen rows / projects / pairs",
        f"{chk['rows']} / {chk['projects']} / {chk['pairs']}")
    drift = []
    if int(chk["projects"]) != int(man["projects"]):
        drift.append(f"projects {chk['projects']} vs manifest {man['projects']}")
    if int(chk["pairs"]) != int(man["pairs"]):
        drift.append(f"pairs {chk['pairs']} vs manifest {man['pairs']}")
    if str(chk["ck"]) != str(man["checksum"]):
        drift.append(f"checksum {chk['ck']} vs manifest {man['checksum']}")
    say("freeze checksum matches manifest", "yes" if not drift else "NO -> " + "; ".join(drift))
    if drift:
        return halt(z3, "FREEZE_DRIFT", {"drift": drift})

    # 2 - BOUNDARIES
    zips = [r["zip"] for r in sql(
        f"select distinct zip from geo.n5_frozen where z3={lit(z3)} order by zip;", "zips", read_only=True)]
    loaded, missing, nb, bad, pts = load_boundaries(z3, zips)
    say("ZIPs in shard / ZCTA-matched / no boundary",
        f"{len(zips)} / {loaded} / {len(missing)}")
    say("boundary polygons valid", f"{nb - bad} of {nb}" + ("" if bad == 0 else "  <-- INVALID"))
    sql("analyze geo.n5_zcta;", "analyze zcta")
    say("boundary vertices", f"{pts:,}")
    if bad:
        return halt(z3, "INVALID_BOUNDARY", {"invalid": bad})

    # 3 - RECOVER (cache is cross-shard; hit rate is measured, not assumed)
    rec = recover_shard(z3, load_registry())
    for r in rec:
        say(f"  recovery {r['registry_id']}",
            f"{r['status']} projects={r.get('projects','-')} cache_hits={r.get('cache_hits','-')} "
            f"fetched={r.get('fetched','-')} features={r.get('features','-')} "
            f"unstable={r.get('unstable',0)}")
        if r.get("reason"):
            say("    reason", r["reason"][:150])
        if r.get("unasked_echoes"):
            say("    identities echoed but never asked for", r["unasked_echoes"])

    # 4 - ASSOCIATE
    before = shard_counts(z3)
    associate(z3)
    got = int(one(sql(f"select count(*) n from geo.n5_association where generation_id={lit(GENERATION)} "
                      f"and left(zip,3)={lit(z3)};", "assoc n", read_only=True), "n"))
    say("", "")
    say("legacy pairs", before["legacy_pairs"])
    say("  geometry_verified (1)", before["v1"])
    say("  legacy_unverifiable (2)", before["v2"])
    say("  legacy_unsupported (3)", before["v3"])
    say("  unresolved (4)", before["v4"])
    say("geometry-only additions", before["adds"])
    say("associations written", got)
    say("projects with authoritative geometry", f"{before['with_geom']} of {before['projects']}")
    say("projects on unstable identity -> unresolved", before["unstable_projects"])

    closes = (int(before["v1"]) + int(before["v2"]) + int(before["v3"]) + int(before["v4"])
              == int(before["legacy_pairs"]))
    total_ok = got == int(before["legacy_pairs"]) + int(before["adds"])
    say("evidence closes on legacy pairs", "yes" if closes else "NO")
    say("associations == legacy + additions", "yes" if total_ok else "NO")

    # 5 - VERIFY: no phantom, and idempotent
    phantom = int(one(sql(f"""select count(*) n from geo.n5_association a
                              where a.generation_id={lit(GENERATION)} and left(a.zip,3)={lit(z3)}
                                and not exists (select 1 from geo.n5_frozen f
                                                 where f.z3={lit(z3)} and f.source_key=a.source_key);""",
                          "phantom", read_only=True), "n"))
    say("phantom projects (not in frozen slice)", phantom)
    fp1 = one(sql(f"""select md5(string_agg(k, ',' order by k collate "C")) m from
                      (select (source_key||'|'||zip||'|'||evidence::text) k
                         from geo.n5_association where generation_id={lit(GENERATION)}
                          and left(zip,3)={lit(z3)}) z;""", "fp1", read_only=True), "m")
    associate(z3)
    n2 = int(one(sql(f"select count(*) n from geo.n5_association where generation_id={lit(GENERATION)} "
                     f"and left(zip,3)={lit(z3)};", "assoc n2", read_only=True), "n"))
    fp2 = one(sql(f"""select md5(string_agg(k, ',' order by k collate "C")) m from
                      (select (source_key||'|'||zip||'|'||evidence::text) k
                         from geo.n5_association where generation_id={lit(GENERATION)}
                          and left(zip,3)={lit(z3)}) z;""", "fp2", read_only=True), "m")
    say("second-run inserts", n2 - got)
    say("fingerprint identical", "yes" if fp1 == fp2 else "NO")
    say("shard fingerprint", fp1)

    verified = (closes and total_ok and phantom == 0 and n2 == got and fp1 == fp2)
    say("VERIFIED CLEAN", "yes" if verified else "NO")

    # 5b - PERSIST the per-key verdicts this shard made (#10). Before the working set is
    #      discarded: they are read from this shard's frozen slice.
    n_verdicts = record_key_verdicts(z3, rec)
    say("key verdicts recorded", n_verdicts)

    # 6 - DISCARD the per-shard disposable working set (boundaries + frozen slice).
    #     geo.n5_geom is deliberately NOT discarded: it is the cross-shard geometry cache.
    sql(f"delete from geo.n5_zcta where z3={lit(z3)};", "drop zcta")
    sql(f"delete from geo.n5_frozen where z3={lit(z3)};", "drop frozen")
    left_z = int(one(sql(f"select count(*) n from geo.n5_zcta where z3={lit(z3)};", "z left", read_only=True), "n"))
    left_f = int(one(sql(f"select count(*) n from geo.n5_frozen where z3={lit(z3)};", "f left", read_only=True), "n"))
    say("working set discarded (boundaries / frozen)", f"{left_z} / {left_f} remaining")

    # 7 - DISK
    free, db, wal = disk_free_mb()
    say("db / WAL MB", f"{db:,.0f} / {wal:,.0f}")
    say("free MB (floor %.0f)" % DISK_FLOOR_MB, f"{free:,.0f}")
    disk_ok = free > DISK_FLOOR_MB
    say("disk above floor", "yes" if disk_ok else "NO")

    say("shard seconds", round(time.time() - t_shard, 1))
    detail = {"legacy_pairs": int(before["legacy_pairs"]), "v1": int(before["v1"]),
              "v2": int(before["v2"]), "v3": int(before["v3"]), "v4": int(before["v4"]),
              "additions": int(before["adds"]), "associations": got,
              "projects": int(before["projects"]), "with_geom": int(before["with_geom"]),
              "unstable_projects": int(before["unstable_projects"]),
              "boundaries": nb, "boundary_missing": len(missing),
              "recovery": rec, "fingerprint": fp1,
              "second_run_inserts": n2 - got, "phantom": phantom, "key_verdicts": n_verdicts,
              "free_mb": round(free, 1), "verified": verified, "disk_ok": disk_ok}

    # ADVANCE ONLY IF VERIFIED CLEAN **AND** DISK ABOVE FLOOR. Both, and-not-or.
    if verified and disk_ok:
        sql(f"""update geo.n5_shard set state='done', finished_at=now(),
                       detail={lit(json.dumps(detail))}::jsonb
                 where snapshot_id={lit(SNAPSHOT)} and generation_id={lit(GENERATION)}
                   and z3={lit(z3)};""", "mark done")
        say("SHARD RESULT", "DONE")
        return True
    reason = ("NOT_VERIFIED" if not verified else "") + ("+" if not verified and not disk_ok else "") \
             + ("DISK_FLOOR" if not disk_ok else "")
    return halt(z3, reason, detail)


def halt(z3, reason, detail):
    detail = dict(detail)
    detail["halt_reason"] = reason
    sql(f"""update geo.n5_shard set state='halted', finished_at=now(),
                   detail={lit(json.dumps(detail))}::jsonb
             where snapshot_id={lit(SNAPSHOT)} and generation_id={lit(GENERATION)}
               and z3={lit(z3)};""", "mark halted")
    say("SHARD RESULT", f"HALTED - {reason}")
    return False


def parse_shard_list(z3_env, max_shards):
    """Turn the Z3 input into shard identifiers. Pure and side-effect free so the CI
    gate can exercise it without a database.

    "AUTO" -> None, meaning "caller selects the next pending shards".
    Anything else is a COMMA-SEPARATED LIST: "062,063" is two shards, never one shard
    literally named "062,063". That distinction is the whole point of this function -
    when the split was missing, the driver looked up a manifest row for "062,063",
    found none, and crashed with IndexError after the run had already been dispatched.
    """
    if z3_env.strip().upper() == "AUTO":
        return None
    out = []
    for tok in z3_env.split(","):
        t = tok.strip()
        if t and t not in out:
            out.append(t)
    return out[:max_shards]


def _assert_helper_contracts():
    """Fail loudly if an imported helper's RETURN SHAPE changes.

    This repo's CI suite is JS-only (test/*.test.mjs); no workflow runs pytest, so a
    Python regression test here would never execute and would be scaffolding that
    attests to nothing. This check does run - on every shard, before any network or
    write - and it fails closed.

    It exists because rings_to_wkt returns a (wkt, reason) PAIR while the polyline and
    point paths return a bare string. Assigning the pair whole put the literal
    ('MULTIPOLYGON(...)', None) into the SQL and Postgres rejected it with "parse error
    at position 2 within geometry", failing shard 062 after the freeze and boundary
    steps had already succeeded. Shard 520 could not have caught it: its source is a
    polyline, so it never took the rings branch.
    """
    probe = rings_to_wkt([[(0.0, 0.0), (0.0, 1.0), (1.0, 1.0), (0.0, 0.0)]], "_contract")
    if not isinstance(probe, tuple) or len(probe) != 2:
        raise SystemExit("STOP: rings_to_wkt no longer returns (wkt, reason); "
                         "the geometry marshalling in fetch_features must be re-checked")
    if not isinstance(paths_to_multilinestring_wkt([[(0.0, 0.0), (1.0, 1.0)]]), str):
        raise SystemExit("STOP: paths_to_multilinestring_wkt no longer returns a bare WKT string")
    if parse_shard_list("062,063", 10) != ["062", "063"]:
        raise SystemExit("STOP: shard-list parsing regressed; 'a,b' must yield two shard ids")
    if parse_shard_list("AUTO", 10) is not None:
        raise SystemExit("STOP: AUTO must not be parsed as a shard id")
    say("helper return-shape contracts", "ok (rings pair, paths string, shard list)")


def main():
    say("mode", "n5-shard (bounded national association build, shard by shard)")
    _assert_helper_contracts()

    # GENERATION IDENTITY IS REQUIRED AND VERIFIED, NEVER INFERRED. A build that picks
    # "whichever generation looks newest" is how a restart resumes the wrong one and how two
    # orchestrators collide without either noticing. Three fail-closed checks before any row
    # is written: the id is present, the generation exists and is BUILDING, and its snapshot
    # is the one this process was told to freeze from.
    if not GENERATION:
        raise SystemExit("STOP: GENERATION is required. Shard state is generation-scoped; "
                         "refusing to build without an explicit generation identity.")
    gen = sql(f"select generation_id, snapshot_id, state from geo.n5_generation "
              f"where generation_id={lit(GENERATION)};", "generation", read_only=True)
    if not gen:
        raise SystemExit(f"STOP: generation {GENERATION} does not exist. Nothing was written.")
    gen = gen[0]
    if gen["state"] != "BUILDING":
        raise SystemExit(f"STOP: generation {GENERATION} is {gen['state']}, not BUILDING. "
                         f"Refusing to write shards into a generation that is not open.")
    if gen["snapshot_id"] != SNAPSHOT:
        raise SystemExit(f"STOP: generation {GENERATION} is bound to snapshot "
                         f"{gen['snapshot_id']} but SNAPSHOT={SNAPSHOT}. Conflicting identity.")
    say("generation", f"{GENERATION} (BUILDING, snapshot {SNAPSHOT})")
    say("freeze basis", f"public.n5_expected_captured({SNAPSHOT}) - the canonical contract")
    snap = sql(f"select sources, projects, pairs, n_rows from geo.n5_snapshot "
               f"where snapshot_id={lit(SNAPSHOT)};", "snap")[0]
    say("baseline sources / projects / pairs",
        f"{snap['sources']} / {snap['projects']:,} / {snap['pairs']:,}")
    say("baseline rows (repeated triples preserved)",
        f"{snap['n_rows']:,}  = pairs + {int(snap['n_rows']) - int(snap['pairs']):,} repeated source_seq")
    free0, db0, wal0 = disk_free_mb()
    say("free MB at start", f"{free0:,.0f}  (floor {DISK_FLOOR_MB:,.0f})")
    if free0 <= DISK_FLOOR_MB:
        raise SystemExit("STOP: free disk is at or below the floor before any shard ran")

    todo = parse_shard_list(Z3_ENV, MAX_SHARDS)
    if todo is None:
        todo = [r["z3"] for r in sql(
            f"""select z3 from geo.n5_shard where snapshot_id={lit(SNAPSHOT)}
                   and generation_id={lit(GENERATION)} and state='pending'
                 order by pairs asc, z3 limit {MAX_SHARDS};""", "pick")]
    say("shards this run", f"{len(todo)}: " + ",".join(todo))

    # Refuse an identifier that is not in the manifest BEFORE marking anything running
    # or writing a single row. A malformed id previously reached run_shard and crashed
    # at the manifest lookup; nothing durable was written then either, but failing here
    # makes that a guarantee of the control flow rather than a property of where the
    # first query happened to sit.
    if todo:
        known = {r["z3"] for r in sql(
            f"select z3 from geo.n5_shard where snapshot_id={lit(SNAPSHOT)} "
            f"and generation_id={lit(GENERATION)};", "manifest ids")}
        unknown = [z for z in todo if z not in known]
        if unknown:
            raise SystemExit(f"STOP: shard id(s) not in the {SNAPSHOT} manifest: {unknown}. "
                             f"Nothing was written.")
    if not todo:
        raise SystemExit("STOP: no shards selected")

    done = 0
    for z3 in todo:
        sql(f"update geo.n5_shard set state='running', started_at=now() "
            f"where snapshot_id={lit(SNAPSHOT)} and generation_id={lit(GENERATION)} "
            f"and z3={lit(z3)};", "mark running")
        try:
            ok = run_shard(z3)
        except BaseException as e:
            # Without this the shard stays 'running' forever: neither done nor halted,
            # so a resume skips it and the run reports no failure. A crash is a halt.
            say("SHARD RESULT", f"HALTED - CRASH {type(e).__name__}")
            halt(z3, "CRASH", {"error": f"{type(e).__name__}: {str(e)[:400]}"})
            raise
        if not ok:
            say("", "")
            say("RUN HALTED", "advance requires VERIFIED CLEAN **and** disk above floor")
            return 1
        done += 1
    say("", "")
    say("shards completed this run", done)
    rem = one(sql(f"select count(*) n from geo.n5_shard where snapshot_id={lit(SNAPSHOT)} "
                  f"and generation_id={lit(GENERATION)} and state='pending';", "rem"), "n")
    say("shards still pending", rem)
    cache = sql("select count(*) feats, count(distinct source_key) projects, "
                "pg_size_pretty(pg_total_relation_size('geo.n5_geom')) sz from geo.n5_geom;", "cache")[0]
    say("geometry cache", f"{cache['feats']} features / {cache['projects']} projects / {cache['sz']}")
    say("publisher requests this run", STATS["requests"])
    say("publisher bytes this run", f"{STATS['bytes_in']:,}")
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
