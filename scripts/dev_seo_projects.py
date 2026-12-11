"""Reader for the Rule D projects object, in either published shape (2026-12-01).

The projects object (email-assets/seo/development-seo-projects.json) is published either as

  * ONE document   {identity, generated_at, census, projects: {key: record}}    (the shape so far), or
  * a MANIFEST     {identity, generated_at, census, n_shards, page_n, shards: [{shard, file, page_n, bytes}]}
                   plus one SHARD document per entry
                   {identity, generated_at, shard, n_shards, projects: {key: record}}.

`load_projects_doc` returns the ONE-document shape in both cases, with `projects` in codepoint key order,
so everything downstream (and every page it renders) is the same whichever shape was published. It
refuses, naming the cause, anything that could mix two runs or lose a page:
a shard from another run or identity, a shard index or count that disagrees with the manifest, a missing
or unreadable shard, a shard whose page count is not the one the manifest states, a key present in two
shards, a total that is not the manifest's page_n, an unsafe file name.

The reader does not decide which shard a key belongs to. That rule (and its hash) lives in one place,
on the ingest side (bluesky/lib/dev-seo-shard.mjs); the manifest names the algorithm it used.
"""
import json
import os
import re
import sys

SHARD_FILE_RE = re.compile(r"^development-seo-projects-shard-\d{1,2}-of-\d{1,2}\.json$")
MAX_SHARDS = 64


class ProjectsDocError(Exception):
    pass


def _read_json(path, what):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        raise ProjectsDocError(f"{what} is missing: {path}")
    except (OSError, ValueError) as exc:
        raise ProjectsDocError(f"{what} is unreadable ({exc}): {path}")


def is_manifest(doc):
    return isinstance(doc, dict) and "shards" in doc


def shard_files(doc):
    """The shard file names a manifest names (validated), in shard order. [] for a single document."""
    if not is_manifest(doc):
        return []
    shards = doc.get("shards")
    n = doc.get("n_shards")
    if not isinstance(shards, list) or not shards or not isinstance(n, int) or not (1 <= n <= MAX_SHARDS):
        raise ProjectsDocError("projects manifest has no usable shards / n_shards")
    if len(shards) != n:
        raise ProjectsDocError(f"projects manifest lists {len(shards)} shards but n_shards is {n}")
    files = []
    for i, ent in enumerate(shards):
        if not isinstance(ent, dict):
            raise ProjectsDocError(f"projects manifest entry {i} is not an object")
        f = ent.get("file")
        if ent.get("shard") != i:
            raise ProjectsDocError(f"projects manifest entry {i} has shard {ent.get('shard')!r}")
        if not isinstance(f, str) or not SHARD_FILE_RE.match(f):
            raise ProjectsDocError(f"projects manifest entry {i} has an unsafe or malformed file name {f!r}")
        files.append(f)
    return files


def load_projects_doc(path):
    """Read the published projects object at `path` (shards are read from the same directory)."""
    doc = _read_json(path, "projects data")
    if not isinstance(doc, dict):
        raise ProjectsDocError("projects data is not a JSON object")
    if not is_manifest(doc):
        return doc
    files = shard_files(doc)
    base = os.path.dirname(os.path.abspath(path))
    merged = {}
    total = 0
    for i, fname in enumerate(files):
        sd = _read_json(os.path.join(base, fname), f"projects shard {i}")
        if not isinstance(sd, dict) or not isinstance(sd.get("projects"), dict):
            raise ProjectsDocError(f"projects shard {i} has no projects object")
        if sd.get("generated_at") != doc.get("generated_at") or sd.get("identity") != doc.get("identity"):
            raise ProjectsDocError(
                f"projects shard {i} is from run {sd.get('generated_at')!r}, manifest {doc.get('generated_at')!r} "
                "— refusing to mix two runs")
        if sd.get("shard") != i or sd.get("n_shards") != doc["n_shards"]:
            raise ProjectsDocError(
                f"projects shard {i} says shard {sd.get('shard')!r} of {sd.get('n_shards')!r}, "
                f"manifest says {i} of {doc['n_shards']}")
        want = doc["shards"][i].get("page_n")
        if want != len(sd["projects"]):
            raise ProjectsDocError(f"projects shard {i} has {len(sd['projects'])} pages, manifest says {want}")
        for k, rec in sd["projects"].items():
            if k in merged:
                raise ProjectsDocError(f"project key {k!r} is in two shards")
            merged[k] = rec
        total += len(sd["projects"])
    if doc.get("page_n") != total:
        raise ProjectsDocError(f"projects shards hold {total} pages, manifest says {doc.get('page_n')}")
    out = {k: v for k, v in doc.items() if k not in ("shards", "n_shards", "shard_algo", "page_n")}
    out["projects"] = {k: merged[k] for k in sorted(merged)}
    return out


def main(argv):
    """python3 scripts/dev_seo_projects.py PATH — print a one-line summary; exit 1 on a refusal."""
    if len(argv) != 2:
        print("usage: dev_seo_projects.py PATH", file=sys.stderr)
        return 2
    try:
        doc = load_projects_doc(argv[1])
    except ProjectsDocError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"projects generated_at {doc.get('generated_at')} pages {len(doc.get('projects') or {})}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
