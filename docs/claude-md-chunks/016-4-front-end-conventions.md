<!-- CLAUDE.md lines 1305-1322 | piece 016-4-front-end-conventions | chunk 1 of 1 -->
## 4. Front-end conventions

- **Vanilla only.** No framework/bundler. Shared helpers hang off `window.HS`
  (`communities.js`, `topics.js`) and globals like `window.hsClient` /
  `hsLogEvent` (`events.js`). Match the existing plain-ES5-ish style and comment
  density of the file you're editing.
- **Supabase from the browser** uses the **public anon key only** — never a
  service-role key in any file that ships. RLS + `SECURITY DEFINER` functions are
  the gate (see `docs/acquisition-dashboard-spec.md`).
- **CSP** on data pages allows `script-src` self + jsDelivr (for supabase-js) only,
  so charts/UI are inline SVG / hand-rolled — no external chart libs.
- **Analytics** (`events.js`) is anonymous, INSERT-only, and must never throw or
  block the UI. Don't add PII to it.
- **Sharing:** the Share box is `#shareModal` (`partials/shell.html`) filled by `lib/share-modal.js` (the one list of
  targets, used by `shell.js` and the static development pages). `share.js` is an older popover only `404.html` loads.
  *(Older wording, kept:)* **Sharing** is centralized in `share.js` (loaded everywhere); it always shares the
  current URL. Don't reimplement share UI per page.

<!-- END chunk 1 of 1 of piece 016-4-front-end-conventions | last chunk of this piece -->
