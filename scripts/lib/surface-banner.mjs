// SURFACE DECLARATION for every verifier — the answer to "which page, reading which table?"
//
// WHY THIS EXISTS (founder ruling, 2026-08-03). Both tables are authoritative, each for its own
// surface: the materializer's caps exist deliberately for list pages, and the map genuinely needs
// every site. The divergence is DESIGN, not defect, and is not being collapsed.
//
// What was missing is that no verification declared which surface it spoke about. On 2026-08-03
// `app_projects` held ZERO saint-paul rows while `development_reports` held 20,000 on a single ZIP
// — at the same moment, for five days, with every verifier green. Every "what do residents see"
// check had been run against `app_projects`; `development-map.html` reads `development_reports`
// DIRECTLY and uncapped, so residents saw the retired data anyway.
//
// So: a verifier states its surface and its table in its own output header, and any claim about
// what residents see names the table. A clean materialized layer is NOT evidence about a surface
// that bypasses it.
//
// Matrix of record: QUEUE.md item 0d. Rule: docs/maps-go-live-governance.md,
// "A SECOND READER ON A DIVERGED SURFACE".

/**
 * surface  — the resident-facing page (or "n/a — data only" for pure data audits)
 * tables   — every table the verifier itself reads, in read order
 * capped   — true when the tables it reads are the MATERIALIZED (capped) layer
 * note     — anything a reader needs to not over-read the result
 */
export const SURFACES = {
  'verify-property-page': {
    surface: 'property.html (saved-place dossier; Del Valle 78617 is the pilot)',
    tables: ['app_projects'],
    capped: true,
    note: 'SIGNED-OUT ONLY — property.html is authenticated, so this exercises the EMPTY state plus '
        + 'the data a dossier would read. The rendered dossier itself is NOT covered.',
  },
  'verify-development': {
    surface: 'map page (development-map.html?zip=)',
    tables: ['development_reports', 'app_community_meta', 'property_reports'],
    capped: false,
    note: 'reads the UNCAPPED cache the map page itself reads — says nothing about app_projects',
  },
  'verify-representative-zips': {
    surface: 'map page (development-map.html?zip=)',
    tables: ['development_reports'],
    capped: false,
  },
  'audit-date-basis': {
    surface: 'n/a — data only (the source registry file; reads no table and no page)',
    tables: [],
    capped: false,
    note: 'a field NAME is a lead, never proof of what a date means; it reclassifies nothing',
  },
  'audit-official-links': {
    surface: 'map page (development-map.html?zip=)',
    tables: ['development_reports'],
    capped: false,
  },
  'verify-geocodes': {
    surface: 'map page (development-map.html?zip=)',
    tables: ['development_reports'],
    capped: false,
    note: 'reads via the page; source-supplied geometry is never fenced',
  },
  'verify-maps': {
    surface: 'map page (development-map.html?zip=)',
    tables: ['development_reports'],
    capped: false,
  },
  'verify-map-markers': {
    surface: 'map page + dashboard.html',
    tables: ['development_reports', 'app_projects'],
    capped: null,
    note: 'SPANS BOTH LAYERS — state which one any finding came from',
  },
  'verify-communities': {
    surface: 'community.html?zip=',
    tables: ['communities'],
    capped: false,
  },
  'verify-zip-meetings-tile': {
    surface: '/community/<zip>/ (Government & civic group: the meetings count the page itself shows)',
    tables: [],
    capped: false,
    note: 'reads the RENDERED page only; the page reads public.meetings live (no materializer). '
        + 'Says nothing about notices, news or development.',
  },
  'verify-zip-meetings-card': {
    surface: '/community/<zip>/ (Government & civic meetings card: rows, dates, links, Cancelled badges, remainder count) at desktop and phone widths',
    tables: [],
    capped: false,
    note: 'reads the RENDERED page only; the page reads public.meetings live (no materializer). '
        + 'Says nothing about notices, news or development.',
  },
  'verify-coverage-state': {
    surface: 'community.html?zip=',
    tables: ['app_community_meta'],
    capped: true,
  },
  'verify-zip-universe': {
    surface: 'n/a — data only (which ZIP pages are allowed to EXIST, not what any page renders)',
    tables: ['canonical_zip_registry', 'communities', 'app_community_meta', 'development_reports'],
    capped: false,
    note: 'Set-equality only: every surface must equal the approved Gold Master registry exactly. '
        + 'It reads BOTH layers on purpose — the 2026-08-11 drift (Denver 80249) appeared in '
        + 'communities first, then propagated to the capped materializer AND the uncapped map '
        + 'cache, so checking one would have missed it in the window that mattered. It says '
        + 'NOTHING about what any page renders — a ZIP can be correctly present here and still '
        + 'render badly; that is verify-communities / verify-development territory.',
  },
  'verify-zip-polygon-membership': {
    surface: 'n/a — data only (whether stored rows sit inside the ZIP polygon they are filed under)',
    tables: ['app_projects', 'app_zcta_boundary (RPC over geo.zcta_boundary)'],
    capped: true,
    note: 'CLAUDE.md, ZIP SCOPE: BOUNDARY ONLY. Reads ONLY the ZIPs it is given (default 97222 and 97202), '
        + 'not the whole table. It says nothing about ZIPs it did not read and nothing about what any page '
        + 'renders; it proves only that the stored rows for those ZIPs are, or are not, inside their polygon.',
  },
  'verify-alerts-page': {
    surface: 'alerts.html',
    tables: ['app_changes', 'alerts'],
    capped: true,
    note: 'app_changes is capped by app_refresh_zip at 6/6/8/48/48 — a missing row may be a CAP, not an absence',
  },
  'verify-alerts-categories': {
    surface: 'alerts.html',
    tables: ['app_changes'],
    capped: true,
  },
  'verify-facility-entity': {
    surface: 'development.html',
    tables: ['app_projects'],
    capped: true,
  },
  'verify-maps-uncap': {
    surface: 'n/a — data only',
    tables: ['app_projects'],
    capped: true,
  },
  'audit-marker-symbology': {
    surface: 'n/a — data only',
    tables: ['app_projects'],
    capped: true,
  },
  'verify-maps-live': {
    surface: 'development.html',
    tables: [],
    capped: null,
    note: 'drives the rendered page only — reads no table directly',
  },
  'verify-maps-rest-shapes': {
    surface: 'n/a — REST contract only',
    tables: [],
    capped: null,
  },
  'verify-maps-preview-live': {
    surface: 'acquisition.html — Bluesky posts tab, MAPS founder review (owner-only)',
    tables: ['social_posts', 'storage.objects (bucket social-images)'],
    capped: false,
    note: 'Reads the SOCIAL QUEUE and its image objects, plus the deployed acquisition.html. '
        + 'It says nothing about map coverage on either layer: it asks only whether the founder '
        + 'sees the exact payload the publisher would send. The service key is used SERVER-SIDE '
        + 'only; the browser half stubs the storage transport with those real bytes because the '
        + 'dashboard is email-OTP gated and a service key must never reach a page.',
  },
  'verify-claim-check-media-live': {
    surface: 'acquisition.html — Tab 19 Claim Check detail view (owner-only)',
    tables: [],
    capped: null,
    note: 'Reads no table. Renders the deployed page\'s own claim-check script under its deployed CSP for a real '
        + 'Bluesky post and a real YouTube video, and checks only that the previews and players load. It says '
        + 'nothing about claims, verdicts or scans.',
  },
  'verify-maps-rollout': {
    surface: 'n/a — rollout state only',
    tables: [],
    capped: null,
  },
  'verify-map1-zip-states': {
    surface: 'Map 1 ZIP mode (development-map.html?zip=) — the geography-state contract',
    tables: ['app_projects', 'development_reports'],
    capped: null,
    note: 'Spans BOTH content layers, and that is the point of it. ZIP-mode DEVELOPMENT comes '
        + 'from app_projects through the app_zip_projects_markers RPC (authoritative whole-ZIP '
        + 'membership), while FACILITIES and area notices still come from the uncapped '
        + 'development_reports cache. A verifier that watched only one of them could not see the '
        + 'thing this one exists to check: that a ZIP with no authoritative geography renders no '
        + 'development from EITHER layer while still rendering its facilities, and says so '
        + 'honestly. It also asserts the two MODES stay separate — ZIP-mode records carry no '
        + 'distance, address mode sends a geocoded home and a chosen radius and no zip.',
  },
};

/** Surfaces that exist and have NO verifier. This is where the next silent defect lives. */
export const UNVERIFIED_SURFACES = [
  'properties.html  — app_projects, app_changes',
  'today.html       — app_projects, app_changes, meetings',
  'index.html       — app_community_meta (isCovered), app_changes',
  'maps.html        — app_projects, app_changes, meetings, facilities',
  'reports.html     — app_projects',
  // Internal operator surface, allowlisted. A live verifier would need an
  // allowlisted test account, which is a founder call — same residual as
  // acquisition.html and property.html's signed-in half. Offline coverage:
  // test/gov-archive-admin.test.mjs pins the contract, and the archive's own
  // guarantees are gated in homesignal-ingest (tests/test_gov_archive.py and
  // tests/gov_archive_scenarios.sql).
  'gov-archive.html — source_registry, acquisition_runs, acquisition_errors, '
    + 'source_documents, gov_actions (all via gated gov_archive_* RPCs)',
  // Internal, admin-only (Development Activity build step 4). A live verifier would need an allowlisted test account,
  // the same residual as gov-archive.html. Offline coverage: test/development-activity-review.test.mjs (contract) and
  // test/development-activity-review.browser.test.mjs (the page against the real handler's responses).
  'development-activity-review.html — get-development-activity-report (admin-gated edge function; nothing stored)',
  // The customer page for invited trial members (Development Activity build step 5c). A live verifier would need an invited test
  // account on a trial, which needs build step 5d first. Offline coverage: test/development-activity-reports.test.mjs (contract) and
  // test/development-activity-reports.browser.test.mjs (the page against the real handlers' responses).
  'development-activity-reports.html — get-development-activity-report, development-activity-trial (signed-in edge functions)',
];

/** PARTIALLY covered surfaces — a verifier exists but does NOT cover the whole page.
 *
 *  WHY THIS STATE EXISTS (2026-08-04). property.html got its first verifier, and neither existing
 *  bucket could describe the result honestly. Listing it under SURFACES alone reads as "covered"
 *  — the exact over-read the surface rule was written to stop. Leaving it in UNVERIFIED_SURFACES
 *  reads as "nothing checks this", which is now false. A binary model forces one of two wrong
 *  answers, so the model was wrong.
 *
 *  Each entry MUST name the covering verifier AND the residual in plain words. "Partial" without
 *  a stated residual is just "covered" with extra steps.
 */
export const PARTIAL_SURFACES = [
  {
    page: 'property.html',
    verifier: 'verify-property-page',
    covered: 'signed-out surface (honest empty state, no persona leak, seed reachable only by opt-in) '
           + 'and the app_projects data a dossier would read (source_ref / coords / name)',
    residual: 'the RENDERED SIGNED-IN DOSSIER is not covered — property.html is authenticated, so an '
            + 'unauthenticated check can only reach the empty state. Covering it needs a test account, '
            + 'which is a founder call.',
  },
];

/** Print the declaration. Call FIRST in main(), before any assertion output. */
export function surfaceBanner(name) {
  const s = SURFACES[name];
  if (!s) throw new Error(`surface-banner: "${name}" is not declared in scripts/lib/surface-banner.mjs — declare it, do not skip it`);
  const cap = s.capped === true ? 'CAPPED (materialized layer)'
            : s.capped === false ? 'UNCAPPED (cache the page reads)'
            : 'n/a';
  console.log(`${name}: surface = ${s.surface}, table = ${s.tables.length ? s.tables.join(' + ') : '(none)'} [${cap}]`);
  if (s.note) console.log(`${name}: NOTE — ${s.note}`);
  return s;
}
