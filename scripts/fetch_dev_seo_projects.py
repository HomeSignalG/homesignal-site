"""Fetch the published Rule D projects object, single or sharded, into DEST_DIR.

python3 scripts/fetch_dev_seo_projects.py BASE_URL DEST_DIR

Writes DEST_DIR/development_seo_projects.json (what gen_zip_pages reads) and, when that is a manifest,
each shard it names beside it, then runs the same reader the build uses, so a missing shard, a shard
from another run or a count that does not add up stops here with the cause. Exit 1 on any failure
(an unreadable projects object is never treated as an empty one).
"""
import os
import sys
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dev_seo_projects as dsp  # noqa: E402


def get(url, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "homesignal-build"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except (urllib.error.URLError, OSError) as exc:
            last = exc
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"could not fetch {url}: {last}")


def main(argv):
    if len(argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    base, dest = argv[1].rstrip("/"), argv[2]
    os.makedirs(dest, exist_ok=True)
    target = os.path.join(dest, "development_seo_projects.json")
    try:
        with open(target, "wb") as fh:
            fh.write(get(f"{base}/development-seo-projects.json"))
        doc = dsp._read_json(target, "projects data")
        for name in dsp.shard_files(doc):
            with open(os.path.join(dest, name), "wb") as fh:
                fh.write(get(f"{base}/{name}"))
        merged = dsp.load_projects_doc(target)
    except (RuntimeError, dsp.ProjectsDocError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(f"fetched projects object: {len(dsp.shard_files(doc)) or 1} file(s), "
          f"{len(merged['projects'])} pages, generated_at {merged.get('generated_at')}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
