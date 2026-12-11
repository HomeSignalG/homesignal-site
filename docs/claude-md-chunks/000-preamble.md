<!-- CLAUDE.md lines 1-14 | piece 000-preamble | chunk 1 of 1 -->
# CLAUDE.md — HomeSignal site

HomeSignal is a **civic-alerts service**: residents follow their community and get
alerts about government notices, meetings, permits, and environmental/quality news
that affect their home. This repo is the **static front-end** (plain HTML + vanilla
JS, no build step) served from GitHub Pages at **jodytracks.com** (the brand contract's current identity; `CNAME` and every public URL are
rewritten to it at deploy time by `scripts/brand_stage.py`, so the committed `homesignal.net` strings are the *pre-migration source form*, not what
production serves). `homesignal.net` now only redirects. Dated receipts below that quote `homesignal.net` are left as written.
It reads live data from Supabase; the alert *content* is produced by a separate
engine repo. There is **no bundler, no framework, no `package.json`** — what's in
the repo is what ships.

---

<!-- END chunk 1 of 1 of piece 000-preamble | last chunk of this piece -->
