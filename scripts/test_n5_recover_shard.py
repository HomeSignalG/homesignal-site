"""Behavioural proof of n5_shard.recover_shard's cache probe (the 2026-12-06 mdot-stip-projects loss).

Runs the SHIPPED recover_shard / fetch_features / insert_batched against a disposable Postgres
(local cluster, no PostGIS: ST_GeomFromText is stood in by a text-returning function) with a
stubbed publisher. Pins:
  1. a RECOVERY key whose only geo.n5_geom row is proven_stored_point/pt:1 (like 227401) is NOT a
     cache hit: it is fetched and ends with recovered_authoritative rows;
  2. a key that already has recovered rows (like 226633) IS a cache hit and is not refetched;
  3. a multi-feature job keeps one row per feature (4 features at 2 points -> 4 rows, #0..#3);
  4. a key the publisher omits gets NO recovered row (so publish files it as not returned) - it is
     neither dropped from the shard report nor given invented geometry;
  5. the report numbers (projects, cache_hits) are consistent with the above.
Run: python3 scripts/test_n5_recover_shard.py   (needs postgres 16 binaries; run as root uses the postgres user)
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("SUPABASE_ACCESS_TOKEN", "test")
import n5_shard as s  # noqa: E402

BIN = next((p for p in ("/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin",
                        "/usr/lib/postgresql/15/bin") if os.path.exists(p + "/initdb")), "")
FAILS = []
RID = "mdot-stip-projects"
Z3 = "481"
PORT = "54329"


def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        FAILS.append(name)


def run_as_pg(args, **kw):
    if os.geteuid() == 0:
        args = ["runuser", "-u", "postgres", "--"] + args
    return subprocess.run(args, capture_output=True, text=True, **kw)


DSN = {}
if os.environ.get("N5_TEST_DSN"):  # CI: the job's Postgres service; the test works in its own scratch database
    DSN = dict(kv.split("=", 1) for kv in os.environ["N5_TEST_DSN"].split())
SCRATCH = "n5_recover_shard_test"


def psql(q, rows=False, db=None):
    if DSN:
        env = dict(os.environ, PGPASSWORD=DSN.get("password", ""))
        r = subprocess.run(["psql", "-h", DSN["host"], "-p", DSN["port"], "-U", DSN["user"],
                            "-d", db or SCRATCH, "-v", "ON_ERROR_STOP=1", "-At", "-c", q],
                           capture_output=True, text=True, env=env)
        if r.returncode:
            raise RuntimeError(r.stderr.strip() or "psql failed")
        return r.stdout
    r = run_as_pg([BIN + "/psql", "-h", "/tmp/n5rs_sock", "-p", PORT, "-d", "t", "-v", "ON_ERROR_STOP=1",
                   "-At", "-c", q])
    if r.returncode:
        raise RuntimeError(r.stderr.strip() or "psql failed")
    return r.stdout


def fake_sql(query, tag="", **kw):
    q = query.strip().lower()
    if q.startswith(("select", "with")):
        out = psql(f"select coalesce(json_agg(t),'[]') from ({query.strip().rstrip(';')}) t")
        return json.loads(out.strip())
    psql(query)
    return []


SCHEMA = """
create schema geo;
create function public.st_geomfromtext(text, int) returns text language sql immutable as $$ select $1 $$;
create table geo.n5_frozen (z3 char(3) not null, source_key text not null, zip char(5) not null,
  source_seq smallint, registry_id text, treatment text, lat double precision, lng double precision,
  source_key_basis text);
create table geo.n5_recovery_attempt (z3 char(3) not null, registry_id text not null,
  projects_in_shard integer not null, cache_hits integer not null, fetched integer not null,
  features integer not null, bytes_in bigint not null default 0, requests integer not null default 0,
  complete boolean not null default true, started_at timestamptz, completed_at timestamptz,
  primary key (z3, registry_id));
create table geo.n5_geom (source_key text not null, registry_id text not null, feature_id text not null,
  outcome smallint not null, geom text, invalid_reason text, first_z3 char(3),
  recovered_at timestamptz not null default now(), provenance text not null, verdict_snapshot_id text,
  primary key (source_key, feature_id),
  constraint ck check (provenance in ('recovered_authoritative','proven_stored_point')));
"""
K = lambda n: f"arcgis:{RID}:{n}"  # noqa: E731
SEED = f"""
insert into geo.n5_frozen (z3,source_key,zip,registry_id,treatment,lat,lng) values
 ('{Z3}','{K(226633)}','48854','{RID}','RECOVERY',42.5,-84.4),
 ('{Z3}','{K(227401)}','48854','{RID}','RECOVERY',42.6,-84.5),
 ('{Z3}','{K(999999)}','48854','{RID}','RECOVERY',42.7,-84.6);
-- 226633 already recovered (4 features, left over from an earlier RECOVERY run)
insert into geo.n5_geom (source_key,registry_id,feature_id,outcome,geom,provenance) values
 ('{K(226633)}','{RID}','226633#0',1,'POINT(-84.4 42.5)','recovered_authoritative'),
 ('{K(226633)}','{RID}','226633#1',1,'POINT(-84.4 42.5)','recovered_authoritative'),
 ('{K(226633)}','{RID}','226633#2',1,'POINT(-84.41 42.51)','recovered_authoritative'),
 ('{K(226633)}','{RID}','226633#3',1,'POINT(-84.41 42.51)','recovered_authoritative');
-- 227401 was only ever PROVEN: one stored point, no recovered rows
insert into geo.n5_geom (source_key,registry_id,feature_id,outcome,geom,provenance,verdict_snapshot_id) values
 ('{K(227401)}','{RID}','pt:1',1,'POINT(-84.5 42.6)','proven_stored_point','snap');
"""

REQUESTED = []


def fake_http(url, params=None, method="GET", timeout=None):
    params = params or {}
    if url.endswith("/query"):
        ids = re.findall(r"'([^']*)'", params["where"])
        REQUESTED.extend(ids)
        feats = []
        if "227401" in ids:
            feats.append({"attributes": {"JOBNET_ID": "227401"}, "geometry": {"x": -84.5, "y": 42.6}})
        if "226633" in ids:  # must never be asked: it is a cache hit
            feats.append({"attributes": {"JOBNET_ID": "226633"}, "geometry": {"x": -1, "y": -1}})
        return {"features": feats}, None
    return {"geometryType": "esriGeometryPoint", "maxRecordCount": 1000,
            "fields": [{"name": "JOBNET_ID", "type": "esriFieldTypeString"}]}, None


def main():
    if DSN:
        psql(f"drop database if exists {SCRATCH}", db="postgres")
        psql(f"create database {SCRATCH}", db="postgres")
        try:
            return body()
        finally:
            psql(f"drop database if exists {SCRATCH}", db="postgres")
    if not BIN:
        print("SKIP no postgres binaries")
        return 1 if os.environ.get("REQUIRE_PG") else 0  # CI sets REQUIRE_PG: a skip is not a pass
    tmp = tempfile.mkdtemp(prefix="n5rs_")
    sock = "/tmp/n5rs_sock"
    os.makedirs(sock, exist_ok=True)
    shutil.chown(tmp, "postgres") if os.geteuid() == 0 else None
    shutil.chown(sock, "postgres") if os.geteuid() == 0 else None
    data = tmp + "/d"
    try:
        r = run_as_pg([BIN + "/initdb", "-D", data, "-A", "trust"])
        assert r.returncode == 0, r.stderr
        r = run_as_pg([BIN + "/pg_ctl", "-D", data, "-w", "-o",
                       f"-p {PORT} -k {sock} -c listen_addresses=''", "start", "-l", tmp + "/log"])
        assert r.returncode == 0, r.stderr + open(tmp + "/log").read()
        r = run_as_pg([BIN + "/createdb", "-h", sock, "-p", PORT, "t"])
        assert r.returncode == 0, r.stderr
        return body()
    finally:
        run_as_pg([BIN + "/pg_ctl", "-D", data, "-m", "immediate", "stop"])
        shutil.rmtree(tmp, ignore_errors=True)
    print("FAILED: " + ", ".join(FAILS) if FAILS else "ALL PASS")
    return 1 if FAILS else 0


def body():
    psql(SCHEMA)
    psql(SEED)

    s.sql, s.http = fake_sql, fake_http
    s.say = lambda *a, **k: None
    entry = {"registry_id": RID, "service_url": "https://stub.invalid/FeatureServer/2",
             "column_map": {"case_number": "JOBNET_ID"}}
    rep = s.recover_shard(Z3, {RID: ("arcgis", entry)})
    st = rep[0]
    rows = {r["source_key"]: r for r in json.loads(psql(
        "select coalesce(json_agg(x),'[]') from (select source_key, count(*) filter (where provenance="
        "'recovered_authoritative') rec, count(*) filter (where provenance='proven_stored_point') pt "
        "from geo.n5_geom group by 1) x").strip())}
    rec_ids = psql(f"select feature_id from geo.n5_geom where source_key='{K(226633)}' "
                   "and provenance='recovered_authoritative' order by 1").split()
    print(json.dumps(st))

    check("1 point-only key (227401) was fetched", "227401" in REQUESTED)
    check("1b ... and now has a recovered_authoritative row", rows.get(K(227401), {}).get("rec") == 1)
    check("1c ... its proven point row is untouched", rows.get(K(227401), {}).get("pt") == 1)
    check("2 already-recovered key (226633) was NOT refetched", "226633" not in REQUESTED)
    check("2b ... its 4 rows are unchanged", rec_ids == ["226633#0", "226633#1", "226633#2", "226633#3"])
    check("3 report: 3 projects, 1 cache hit", st.get("projects") == 3 and st.get("cache_hits") == 1)
    check("4 key the publisher omits (999999) was asked for", "999999" in REQUESTED)
    check("4b ... and got NO recovered row (publish will file it as not returned)",
          K(999999) not in rows or rows[K(999999)]["rec"] == 0)
    check("5 attempt marked complete", psql("select complete from geo.n5_recovery_attempt").strip() == "t")

    # 3: a multi-feature job keeps one row per feature (second run, new key with 4 features at 2 points)
    psql(f"insert into geo.n5_frozen (z3,source_key,zip,registry_id,treatment) values "
         f"('{Z3}','{K(555)}','48854','{RID}','RECOVERY')")
    REQUESTED.clear()

    def multi(url, params=None, method="GET", timeout=None):
        if url.endswith("/query"):
            REQUESTED.extend(re.findall(r"'([^']*)'", params["where"]))
            pts = [(-84.4, 42.5), (-84.4, 42.5), (-84.41, 42.51), (-84.41, 42.51)]
            return {"features": [{"attributes": {"JOBNET_ID": "555"}, "geometry": {"x": x, "y": y}}
                                 for x, y in pts]}, None
        return fake_http(url, params, method, timeout)
    s.http = multi
    s.recover_shard(Z3, {RID: ("arcgis", entry)})
    n = psql(f"select count(*) from geo.n5_geom where source_key='{K(555)}' "
             "and provenance='recovered_authoritative'").strip()
    check("6 four features at two points -> four rows (multiplicity kept)", n == "4")
    check("6b only the new key was fetched on the rerun", "555" in REQUESTED and "227401" not in REQUESTED
          and "226633" not in REQUESTED)
    print("FAILED: " + ", ".join(FAILS) if FAILS else "ALL PASS")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
