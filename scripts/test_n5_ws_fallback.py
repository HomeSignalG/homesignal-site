"""recover_shard's fetch_features finds a key the publisher stores with stray whitespace.

Defect (2026-12-09): weld, charlotte, vtrans and timnath store their identity as ' 5081163',
' STP BP24(14)', 'AP-2026-0001\\r\\n'. The key is the STRIPPED identity, and `ident IN ('5081163')` is an exact
match, so 16 keys the publisher still serves were filed RECOVERY_NOT_RETURNED. The fallback asks by LIKE for
keys the exact query missed and accepts a feature only when its stripped identity equals the key.

Executes the real fetch_features against a stub publisher (no network, no database). Run:
  python3 scripts/test_n5_ws_fallback.py
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ.setdefault("GENERATION", "test-generation")
import n5_shard as S  # noqa: E402

FAILS = []


def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        FAILS.append(name)


# the publisher's stored identities, as measured on the live layers 2026-12-09
STORED = [" 5081163", " 5104395", "LDPSM-2024-00001\r\n", "AP-2026-0001\r\n", "AP-2026-00019",
          "4215393", " STP BP24(14)", "STP BP24(142)"]
META = {"geometryType": "esriGeometryPoint", "maxRecordCount": 1000,
        "fields": [{"name": "RECP_NUM", "type": "esriFieldTypeString"}]}


def feat(v):
    return {"attributes": {"RECP_NUM": v}, "geometry": {"x": -104.0, "y": 40.0}}


CALLS = []


def fake_http(url, params=None, method="GET"):
    if not (params or {}).get("where"):
        return META, None
    where = params["where"]
    CALLS.append(where)
    m = re.match(r"RECP_NUM IN \((.*)\)$", where)
    if m:
        vals = set(re.findall(r"'((?:[^']|'')*)'", m.group(1)))
        return {"features": [feat(v) for v in STORED if v in vals]}, None
    pats = [p.replace("''", "'") for p in re.findall(r"LIKE '%((?:[^']|'')*)%'", where)]
    return {"features": [feat(v) for v in STORED if any(p in v for p in pats)]}, None


S.http = fake_http
S.esri = lambda j: j.get("error") if isinstance(j, dict) else None
S.say = lambda *a, **k: None
S.sql = lambda *a, **k: []   # fetch_features never reaches the database before insert; insert is stubbed below
S.insert_batched = lambda *a, **k: None

entry = {"service_url": "https://stub.invalid/FeatureServer/0", "column_map": {"case_number": "RECP_NUM"}}
keys = ["arcgis:weld:5081163", "arcgis:weld:5104395", "arcgis:weld:LDPSM-2024-00001", "arcgis:weld:AP-2026-0001",
        "arcgis:weld:4215393", "arcgis:weld:GONE-0001", "arcgis:weld:STP BP24(14)"]
seen = []
try:
    orig = S.insert_batched
    S.insert_batched = lambda *a, **k: seen.append(a)
    st = S.fetch_features("weld", entry, keys, "806")
except Exception as e:  # insertion shape is not under test; the returned report is
    st = {"error": repr(e)}
    print("note: fetch_features raised after the search stage:", repr(e)[:160])

# the report names how many keys were fetched; features counts every feature accepted
feats = st.get("features", 0) if isinstance(st, dict) else 0
check("2 exact + 4 whitespace keys found = 6 of 7 features; GONE-0001 absent and the lookalikes AP-2026-00019 / STP BP24(142) not accepted", feats == 6)
check("the fallback ran (a LIKE query was sent)", any("LIKE" in c for c in CALLS))
check("the exact query ran first", CALLS and CALLS[0].startswith("RECP_NUM IN ("))

# bulk guard: more missing keys than WS_FALLBACK_MAX never fall back
CALLS.clear()
many = ["arcgis:weld:NOPE-%d" % i for i in range(S.WS_FALLBACK_MAX + 1)]
try:
    S.fetch_features("weld", entry, many, "806")
except Exception:
    pass
check("a bulk miss (> WS_FALLBACK_MAX keys) does not fan out into LIKE queries", not any("LIKE" in c for c in CALLS))

# structural pin: the fallback only accepts an exactly-equal stripped identity
src = open(os.path.join(HERE, "n5_shard.py")).read()
check("fallback accepts a feature only through cases lookup of the stripped identity",
      "wk.get(str((ft.get(\"attributes\") or {}).get(ident)).strip())" in src)

print("\n%d failed" % len(FAILS) if FAILS else "\nall passed")
sys.exit(1 if FAILS else 0)
