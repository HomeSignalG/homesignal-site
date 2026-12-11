<!-- CLAUDE.md lines 5801-5838 | piece 060-what-s-changing-is-development-government-local-news-founder | chunk 1 of 1 -->
## WHAT'S CHANGING IS DEVELOPMENT · GOVERNMENT · LOCAL NEWS ⚖️ FOUNDER DECISION (2026-09-25)

**On the ZIP detail page, the Map and the What's Changing feed have different jobs.**

- **Map 1** exposes three independent dimensions — STATUS (Operating now · Approved · Proposed ·
  Lifecycle unknown), PROJECT TYPE (Data center · Industrial · Residential · Roads &
  infrastructure · Commercial · Civic & public · Other project) and REGULATORY RECORDS
  (Regulatory facilities). Regulatory is an overlay/attribute. **The Regulatory Records control
  and the purple R are correct and are unchanged.**
- **What's Changing** (`lib/community-page.js`) renders exactly **Development & growth ·
  Government & civic · Local news**. The standalone *"Regulated facilities nearby"* section that
  sat between Development and Government is **removed**, with its card template and the
  Development absence sentence's cross-reference to it (*"… the regulated-facility record below
  is the current public-record floor"*), and the `facilities_only` coverage banner's clause
  *"— the EPA-registered facility records below are live public data"* (a follow-up: the first
  merge missed it and left the banner pointing at a section that no longer exists).

**Why:** TYPE = what the entity is · LIFECYCLE = its current state · REGULATORY = an independent
R attribute · CHANGE = a qualifying real-world event. EPA/ECHO/FRS registry presence establishes
regulatory **inventory**; it does not by itself establish that anything changed. A future
qualifying event involving a regulated entity may appear in What's Changing with its regulatory
attribute preserved — that event architecture is a separate unit and is not built.

- **The data plane is unchanged.** `HS.data.facilities(zip, home)` is still read and still feeds
  `facTotal`, the *Regulated facilities* count tile in the summary strip above the lens cards
  (not inside What's Changing). `HS.facTypeBadge` / `HS.facLifecycleLabel` stay defined and
  tested as the shared facility presentation helpers.
- ⛔ **Do not restore the section on the strength of older tests or comments.** The tests that
  pinned its placement were narrowed rather than deleted — the data-plane half kept, the
  placement half inverted: `test/environment-absence-requires-authoritative-outcome.test.mjs`
  §4 D, `test/environment-absence.browser.test.mjs` (the EPA row renders in no What's Changing
  section, the strip tile still counts it, and the headings are exactly the three above), and
  the card-template checks in `community-facility-type-badge`, `facility-lifecycle-unknown` and
  `lifecycle-unknown-presentation`, which now exercise the helpers directly. Each new assertion
  was proven load-bearing by restoring the pre-change runtime (all fail) and re-applying (all pass).
- Out of scope and untouched: `development.html`'s own facility dossier heading and Map 1's
  `#kFac` counter label, both of which also read "Regulated facilities nearby".

<!-- END chunk 1 of 1 of piece 060-what-s-changing-is-development-government-local-news-founder | last chunk of this piece -->
