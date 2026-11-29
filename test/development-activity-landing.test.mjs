// DEVELOPMENT ACTIVITY LANDING PAGE — structural pins (offline, no browser).
// Run: node test/development-activity-landing.test.mjs
//
// What this guards, in the order the founder's brief states it:
//   1. THE SHELL IS THE SHARED SHELL. The page is a <template id="hs-content"> plus the exact
//      script/CSS/CSP set every other public page carries. It brings no navigation, logo,
//      Sign In, footer or stylesheet of its own, so the "byte-identical menu" rule cannot be
//      broken from this file.
//   2. THE COPY IS THE 100726 REVISION PLAN'S (it supersedes the 100126 copy), and the $79 is the existing price, verbatim, and the plan's prohibitions hold: no
//      What Exists Today, no radius choices, no photographs, no forbidden map names, no
//      prediction language, no extra pricing mechanisms.
//   3. NO SECOND VISUAL LANGUAGE. Every colour literal in the page already exists in app.css and
//      every var(--token) it names is defined there.
//   4. NOTHING PROMISES WHAT DOES NOT EXIST. The free-evaluation and $79 checkout buttons are
//      inert until entitlement and checkout ship (plan sections 18 and 25). The page IS deployed
//      (founder, 2026-09-29). The founder's navigation plan v3 (2026-09-30) made it VISIBLE as
//      the shell's "Enterprise" item and nothing more: it is linked exactly once, from
//      partials/shell.html, and nothing else links it. The founder then ruled (2026-10-02,
//      "list it sooner, without checkout") that the page is INDEXED and in the SITEMAP now,
//      with its inert buttons HIDDEN (each inside a <div data-commerce hidden>) and the
//      Enterprise contact link as its working action (now "Contact HomeSignal →" in the Brokerage / Enterprise tier). So the rule this file
//      enforces is: an inert button may never be VISIBLE on an indexable or listed page.
//      Un-hiding a button before it works, while the page is indexed, fails this file.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
let fails = 0;
const ok = (c, name, detail) => {
  console.log((c ? 'PASS' : 'FAIL') + ' — ' + name);
  if (!c) { fails++; if (detail !== undefined) console.log('           detail: ' + JSON.stringify(detail)); }
};

const PAGE = 'development-activity.html';
const src = read(PAGE);
const contact = read('contact.html');
const css = read('app.css');
const noComments = src.replace(/<!--[\s\S]*?-->/g, '');
const markup = noComments.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
const text = markup.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

console.log('--- 1. the shared shell, unchanged ---');
ok(/<template id="hs-content">/.test(src) && /<\/template>/.test(src), 'content lives in <template id="hs-content"> like every shell page');
ok(/<body data-nav="enterprise"( data-enterprise="overview")?>/.test(src), 'v3 declares the Enterprise identity, so its sidebar item lights here');
const scripts = (h) => (h.match(/<script[^>]*\ssrc="[^"]+"/g) || []).map((s) => s.match(/src="([^"]+)"/)[1]);
// The sample is drawn by the real report view, so this page loads that view and the Type authority it reads, and nothing else beyond the shell set.
const SAMPLE_LIBS = [/^lib\/project-type\.js\?v=[0-9a-f]{8}$/, /^lib\/da-report-view\.js\?v=[0-9a-f]{8}$/, /^lib\/trial-request\.js\?v=[0-9a-f]{8}$/]; // the last is the "Request a 3-Report Trial" form (docs/trial-requests.sql)
const pageScripts = scripts(src);
ok(JSON.stringify(pageScripts.filter((x) => !SAMPLE_LIBS.some((re) => re.test(x)))) === JSON.stringify(scripts(contact))
   && SAMPLE_LIBS.every((re) => pageScripts.some((x) => re.test(x))),
  'loads the same script set, order and cache keys as contact.html, plus the report view and the Type authority it reads', { page: pageScripts, contact: scripts(contact) });
const meta = (h, re) => (h.match(re) || [''])[0];
// identical to contact.html's EXCEPT for the one thing the 3-report trial form needs: Cloudflare Turnstile's script and frame (the bot check)
const TURNSTILE = / https:\/\/challenges\.cloudflare\.com(?=;)|; frame-src https:\/\/challenges\.cloudflare\.com/g;
ok(meta(src, /<meta http-equiv="Content-Security-Policy"[^>]*>/).replace(TURNSTILE, '') === meta(contact, /<meta http-equiv="Content-Security-Policy"[^>]*>/) && /script-src[^;]*https:\/\/challenges\.cloudflare\.com; frame-src https:\/\/challenges\.cloudflare\.com;/.test(src),
  'carries the byte-identical Content-Security-Policy (plus, only, Turnstile for the 3-report trial form)');
ok(meta(src, /<link rel="stylesheet"[^>]*>/) === meta(contact, /<link rel="stylesheet"[^>]*>/), 'links the same app.css version');
ok((src.match(/<link rel="stylesheet"[^>]*href="(layout|app)\.css\?v=/g) || []).length === 2 && (src.match(/<link rel="stylesheet"/g) || []).length === 2,
  'links exactly two stylesheets (layout.css, the shared layout tokens, and app.css); everything else is scoped inline');
ok(!/<nav\b|<aside\b|<header\b|<footer\b/i.test(markup), 'no nav, aside, header or footer element: the shell owns all chrome');
const classTokens = [...markup.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean);
const CHROME = ['logo', 'side', 'nav', 'sidefoot', 'upsell', 'top', 'menubtn', 'sharebtn', 'app', 'main', 'loc', 'topadds', 'avatar', 'ib', 'sidebackdrop'];
ok(classTokens.length > 20 && !classTokens.some((c) => CHROME.includes(c)), 'reuses no shell-chrome class name for its own markup', classTokens.filter((c) => CHROME.includes(c)));
ok(!/id="hs-(side|top|nav|slot|signin|avatar)"/.test(markup), 'redefines none of the shell ids');
ok(!/Sign in|Sign up|Go Premium/i.test(text), 'renders no sign-in or premium control of its own');
ok(!/<img\b|<picture\b|<video\b|background-image|url\(/i.test(noComments), 'no image, photograph or background-image anywhere (plan sections 7, 13, 24)');
const cssBlock = (noComments.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1];
const classSelectors = [...cssBlock.matchAll(/(?:^|[\s,}])\.([a-zA-Z][\w-]*)/gm)].map((m) => m[1]);
const unscoped = [...new Set(classSelectors)].filter((c) => !/^da(-|$)/.test(c) && !css.includes('.' + c));
ok(unscoped.length === 0, 'every class the inline CSS restyles is either page-prefixed (da-) or unstyled elsewhere', unscoped);
ok(!/(^|\n)\s*(html|body|\.page|\.block|\.mbtn|\.wchip|\.field|\.btn)\s*[{,]/.test(cssBlock),
  'the inline CSS does not redefine a shared selector (html, body, .page, .block, .mbtn, .wchip, .field, .btn)');

console.log('--- 2. the 100726 revision copy and the existing price ---');
const COPY = [
  'HomeSignal Development Activity',
  'See what’s being proposed, approved, and built around a property — before it surprises your client.',
  'HomeSignal gives real-estate professionals a sourced view of Development Activity around a property, organized by Type and Stage.',
  'You know what’s there. HomeSignal shows you what’s changing.',
  'View a sample report →',
  'Click Type or Stage',
  'What’s changing near your next property?', 'Enter an address or ZIP code to check available development activity.', 'Enter property address or ZIP', 'Check coverage',
  'Pricing', 'Professional', '$78/month', '100 Development Activity reports per month.', 'Get Started',
  '0.5-mile radius around each property. Billed monthly and renews automatically each month until you cancel.',
  'Brokerage & Enterprise', 'Custom Pricing', 'Packages for brokerages, MLSs, and teams.', 'Request a Quote',
  'Brokerage or enterprise? Contact us'
];
const plain = text.replace(/\s*\/\s*month/, '/month');
const missing = COPY.filter((c) => !text.includes(c) && !plain.includes(c));
ok(missing.length === 0, 'every approved sentence, heading, CTA and price string is present verbatim', missing);
const H1 = (markup.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) || []);
ok(H1.length === 1, 'exactly one h1', H1.length);
ok(/<a class="mbtn" href="contact\.html" id="daEnterprise">Request a Quote<\/a>/.test(src) && /<a class="da-link" href="contact\.html" id="daEnterpriseFinal">Contact us<\/a>/.test(src),
  'the Brokerage / Enterprise tier and the closing secondary path are both real links to the existing contact page');

console.log('--- 2b. the prohibitions ---');
const FORBIDDEN = [
  ['What Exists Today', /what exists today/i],
  ['a "What Changed" claim (change-readiness is not proven; the sample uses Recent Official Activity)', /what changed/i],
  ['Neighborhood Map', /neighbou?rhood map/i],
  ['Nearby Places', /nearby places/i],
  ['What’s Around This Property', /what[’']s around this property/i],
  ['Surroundings Map', /surroundings map/i],
  ['a radius choice (1, 2 or 5 mile)', /(?<![\d.])(1|2|5)[ -]?(mi|mile|miles)\b/i],
  ['an input/select radius control', /<select\b|type="range"|name="radius"|id="radius/i],
  ['prediction language', /apprecia|property value|home value|traffic|desirab|school quality|impact score|will (increase|decrease|rise|fall)/i],
  ['"permanent" pricing language', /permanent|standard price|list price/i],
  ['extra pricing mechanisms', /\boverage\b|token pack|per[- ]report|per[- ]seat|seat charge|pro plan|team plan|starter/i],
  ['"real-time"/"continuous" freshness claims', /real[- ]?time|continuous(ly)?/i],
  ['a "Regulatory" Development Type', /regulat/i],
  ['"supported ZIP" phrasing', /supported ZIP/i]
];
FORBIDDEN.forEach(([label, re]) => ok(!re.test(text), 'the page does not contain ' + label, (text.match(re) || [])[0]));
ok((noComments.match(/12,722/g) || []).length >= 1 && !/12,722\s+supported/i.test(noComments), '12,722 is always the product NETWORK of canonical ZIPs, never "supported"');

console.log('--- 2c. information architecture (100726 revision plan) ---');
// Order is asserted on the rendered markup, not on comments: hero → sample → use cases → trust → coverage → pricing → final.
const at = (re) => { const m = re.exec(markup); return m ? m.index : -1; };
const ORDER = [
  ['hero', /id="hero"/], ['pricing', /id="pricing"/], ['sample', /id="sample"/], ['coverage', /id="coverage"/]
].map(([k, re]) => [k, at(re)]);
ok(ORDER.every(([, i], n) => i > -1 && (n === 0 || i > ORDER[n - 1][1])),
  'hero → pricing → sample → coverage (founder, 2026-10-18: the use-case, trust and closing sections were removed; founder, 2026-10-06: pricing before the sample; coverage still sits after the proof)', ORDER);
ok(at(/id="daReport"/) > -1 && (markup.match(/id="daReport"/g) || []).length === 1, 'exactly one interactive sample report exists (it was moved, not rebuilt)');
// Regression: the sections this revision removed or merged must not quietly return.
const REMOVED = [
  ['the long Type/Stage tutorial section', /See development before it becomes obvious/i],
  ['the duplicated "Scan by Type. Understand the Stage." teaching line', /Scan by Type\. Understand the Stage\./],
  ['the "Type — what kind of development is it?" definition list outside the sample', /<h3[^>]*>\s*Type — what kind/i],
  ['the Stage definition list outside the sample', /<dt>\s*Approved \/ Coming/i],
  ['"Keep Watching" (it implies monitoring that the launch entitlement does not promise)', /keep watching/i],
  ['"Things to Review With Your Client" as a landing-page section', /things to review with your client/i],
  ['the standalone MLS differentiation section', /Your MLS tells you about the property/i],
  ['the standalone "Not another neighborhood report" section', /Not another neighborhood report/i],
  ['the generic persona buckets (For buyers / For listings / For agents)', /<h[23][^>]*>\s*For (buyers|listings|agents)\b/i],
  ['the old "Built for the client conversation" heading', /Built for the client conversation/i],
  ['a second Check coverage action beside the one coverage section', /Check coverage →/],
  ['the "New Member Price" label (the offer is Free / Professional / Brokerage-Enterprise)', /New Member Price/],
  ['an invented replacement price, crossed-out price, or urgency', /\$129|normally \$|<s>|<del>|limited time|only \d+ (spots|left)|ends (soon|today)/i]
];
REMOVED.forEach(([label, re]) => ok(!re.test(text), 'the page does not bring back ' + label, (text.match(re) || [])[0]));
// Founder, 2026-11-14: the free-beta offer is replaced by paid pricing. The ONLY price on the page is Professional's $78/month; no organization-wide price and no discount.
ok(JSON.stringify(text.match(/\$\d+/g)) === '["$78"]', 'the only price on the page is $78 (Professional, per month)', text.match(/\$\d+/g));
ok(!/partner|discount|\$234|six months|promo|coupon/i.test(text), 'no partner discount or promotion is advertised (founder, 2026-11-14)');
ok(!/beta|free|no credit card|start free|paid plans coming|notify you before/i.test(text), 'no free-beta messaging remains on the page', text.match(/beta|free|no credit card|start free|paid plans coming|notify you before/i));
ok(((markup.match(/<div class="da-plan">/g)) || []).length === 2, 'exactly two pricing cards');
ok(!/Walk into the conversation|Show them the record|Clear enough for your client|before your client asks/i.test(text), 'founder, 2026-10-18: the use-case, trust and closing sections are gone');
ok(['Professional', 'Brokerage &amp; Enterprise'].every((b) => new RegExp('<p class="da-plan-name">' + b + '</p>').test(markup)), 'the pricing cards are Professional and Brokerage / Enterprise, in that order');
const coverageAt = at(/id="coverage"/), pricingAt = at(/id="pricing"/);
ok((markup.slice(coverageAt).match(/id="daCoverBtn"/g) || []).length === 1 && (markup.match(/id="daCoverBtn"/g) || []).length === 1, 'the coverage checker exists once, inside the coverage section');
ok(!/href="#coverage"/.test(markup), 'nothing links to the coverage section from the hero or the close: it is an availability utility, not a call to action');
ok(/href="#sample"/.test(markup) && /id="sample"/.test(markup), 'the hero\'s sample link has a real target');
const bodyWords = text.replace(/\s+/g, ' ').split(' ').length;
console.log('           (visible words on the page: ' + bodyWords + ')');

console.log('--- 3. no second visual language ---');
const hexes = [...new Set(noComments.match(/#[0-9a-fA-F]{3,6}\b/g) || [])].filter((h) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h));
const newColours = hexes.filter((h) => !css.toLowerCase().includes(h.toLowerCase()));
ok(hexes.length > 0 && newColours.length === 0, 'every colour literal already exists in app.css', newColours);
const tokensUsed = [...new Set([...noComments.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))];
const tokensMissing = tokensUsed.filter((t) => !new RegExp(t + '\\s*:').test(css));
ok(tokensUsed.length > 5 && tokensMissing.length === 0, 'every var(--token) it uses is defined in app.css', tokensMissing);
ok(!/font-family\s*:\s*(?!inherit|var\()/.test(cssBlock), 'declares no font of its own (inherits the HomeSignal stack)');
ok(!/@import|@font-face/.test(cssBlock), 'loads no web font or external stylesheet');

console.log('--- 4. nothing promises what does not exist ---');
const stage = read('scripts/stage_site.py');
const sitemap = read('scripts/gen_sitemap.py');
const shipped = stage.includes("'" + PAGE + "'");
const inSitemap = sitemap.includes('/' + PAGE);
const noindex = /<meta name="robots" content="noindex, nofollow">/.test(src);
const cta = [...markup.matchAll(/<button[^>]*data-cta="([^"]+)"[^>]*>([^<]*)<\/button>/g)].map((m) => ({ cta: m[1], label: m[2], tag: m[0] }));
ok(cta.length === 0 && !/data-commerce|\bda-off\b|aria-disabled/.test(markup), 'no inert, hidden or "Start free" commerce button remains (founder, 2026-11-14)', cta.map((c) => c.cta));
ok(/<a class="mbtn" href="development-activity-reports\.html#billing" id="daProfessional">Get Started<\/a>/.test(markup), 'Professional\'s Get Started is a plain link to the account Billing card, where the signed checkout is made');
ok(/Billed monthly and renews automatically/.test(text), 'recurring monthly billing is disclosed on the card before purchase');
const joins = [...markup.matchAll(/<a\b[^>]*data-cta="join"[^>]*>([^<]*)<\/a>/g)];
ok(joins.length === 0 && !/Join for|Cancel anytime|Buy now|Pay now|credit card information|card details/i.test(text), 'no Join link, no pay-now action and no card-detail request on the landing page', joins.map((j) => j[0]));
const scriptCode = (noComments.match(/<script>[\s\S]*?<\/script>/g) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const hrefs = [...markup.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]);
ok(!hrefs.some((h) => /checkout|lemonsqueezy|stripe|subscribe/i.test(h)) && hrefs.filter((h) => /billing/i.test(h)).every((h) => h === 'development-activity-reports.html#billing') && !/lemonsqueezy|stripe|checkout/i.test(scriptCode),
  'the page links to no checkout or payment processor (its only billing link is the internal Reports-page Billing card) and its code calls none', hrefs.filter((h) => /checkout|lemonsqueezy|stripe|subscribe|billing/i.test(h)));
ok(!/HS\.requireAuth|HS\.openAuth|signin=1/.test(noComments), 'the landing page itself never opens sign-in; the Billing card does');
// sitemap.xml is not a link a visitor follows: it is judged by the sitemap tripwire below.
const otherSources = ['index.html', 'about.html', 'contact.html', 'how-it-works.html', 'privacy.html', 'terms.html', 'dashboard.html', 'alerts.html',
  'development.html', 'properties.html', 'property.html', 'reports.html', 'community.html', 'development-map.html', 'partials/shell.html', 'shell.js',
  'scripts/gen_zip_pages.py', 'lib/community-page.js'];
const linkedFrom = otherSources.filter((f) => { try { return read(f).includes(PAGE); } catch (e) { return false; } });
ok(shipped, 'DEPLOYED (founder, 2026-09-29): the page is in the scripts/stage_site.py allowlist, so it publishes');
ok(/\[hidden\]\{display:none!important\}/.test(cssBlock), 'the page CSS makes [hidden] win over any display rule, so a hidden wrapper cannot reappear');
const visibleInert = false; // no inert commerce button exists any more (asserted in section 4)
const indexable = /<meta name="robots" content="index, follow">/.test(src) && !/noindex/i.test(noComments);
ok(indexable && !noindex, 'LISTED (founder, 2026-10-02): the page is index, follow, like about.html and contact.html');
ok(!(visibleInert && !noindex), 'TRIPWIRE: a page that shows an inert commerce button must stay noindex', { visibleInert, noindex });
ok(!(inSitemap && (noindex || visibleInert)), 'TRIPWIRE: the page is in the sitemap only while it is indexable and shows no inert commerce button', { inSitemap, noindex, visibleInert });
const committedMap = read('sitemap.xml');
ok(!committedMap.includes(PAGE) || (inSitemap && indexable && !visibleInert),
  'TRIPWIRE: the committed sitemap.xml lists the page only when the generator does and the page may be listed');
// v3 (founder navigation plan, 2026-09-30): the shell's Enterprise item is the ONE link to this
// page. Any other link while the buttons are inert is a second, unreviewed entry point, and an
// Enterprise item that drifted to another href would silently stop pointing here.
const shellSrc = read('partials/shell.html');
const shellLinks = shellSrc.match(/<a\s+href="development-activity\.html"[^>]*>/g) || [];
// The Revised Index Design (founder, 2026-09-30) adds exactly ONE more reviewed entry point,
// for the state #1555 created (page listed, commerce hidden): the homepage's upper-right
// Enterprise card, whose "Explore Agent Reports →" (relabelled 2026-10-11) links here. There is no bottom banner, so the
// homepage links the page exactly once. Any further link is still an unreviewed entry point.
ok(JSON.stringify(linkedFrom) === JSON.stringify(['index.html', 'partials/shell.html']),
  'TRIPWIRE: while its commerce buttons are inert, the ONLY things that link the page are the shell\'s Enterprise item and the homepage\'s Enterprise card', linkedFrom);
const homeSrc = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
const homeLinks = homeSrc.match(/<a\b[^>]*href="development-activity\.html"[^>]*>[\s\S]*?<\/a>/g) || [];
ok(homeLinks.length === 1 && /id="homeEnterpriseCta"/.test(homeLinks[0]) && />Explore Agent Reports →<\/a>$/.test(homeLinks[0]),
  'the homepage links it exactly once: the Enterprise card\'s "Explore Agent Reports →" (no bottom banner)', homeLinks);
// The Enterprise dropdown (founder, 2026-10-05) adds one more link to it, the "Enterprise overview" entry.
const shellPrimary = shellLinks.filter((l) => /data-nav="enterprise"/.test(l));
const shellSub = shellLinks.filter((l) => /data-sub="overview"/.test(l));
ok(shellLinks.length === 2 && shellPrimary.length === 1 && shellSub.length === 1
   && /<a\s+href="development-activity\.html"[^>]*>[\s\S]{0,80}?Reports<\/a>/.test(shellSrc),
  'v3 the shell links it twice: the "Enterprise" primary item and the dropdown\'s "Enterprise overview"', shellLinks);
ok(inSitemap, 'LISTED: the page is in the sitemap generator\'s static list (scripts/gen_sitemap.py STATIC)', { inSitemap });
ok(!/data-commerce[^>]*>[\s\S]*?id="daEnterprise"[\s\S]*?<\/div>/.test(markup.replace(/<div data-commerce[^>]*>[\s\S]*?<\/span>\s*<\/div>/g, '')),
  'the working action, Contact HomeSignal, is not inside a commerce wrapper (the browser test checks it is visible)');
ok(!/HS\.data\.(projects|facilities)|from\('app_projects'\)|rpc\(/.test(noComments), 'the sample reads no production project data: it is labelled illustrative and shows no real record');
ok(/Sample Development Activity report\. The property, projects, distances and dates above are illustrative entries, not records for a real address\./.test(text), 'the sample is labelled illustrative in plain words');

console.log('--- 5. Type and Stage are two fields, and the coverage check reuses existing authorities ---');
const script = (noComments.match(/<script>\s*\/\*\s*Development Activity landing page[\s\S]*?<\/script>/) || [''])[0];
ok(script.length > 1000, 'the page script was found');
ok(/HS\.data\.isCovered\(/.test(script), 'coverage check uses HS.data.isCovered, the existing authority the shell uses for "Add a zip code"');
ok(/functions\.invoke\('geocode-address'/.test(script), 'an address is resolved through the existing geocode-address edge function');
ok(!/12722|zipList|const ZIPS|ZIPS\s*=/.test(script), 'no hard-coded ZIP list: coverage is read, not restated');
ok(!/REPORT-READY|CHANGE-READY|LIMITED COVERAGE/.test(script.replace(/does not determine report-ready or change-ready status/, '')),
  'the check never assigns Report-Ready / Change-Ready / Limited Coverage (that preflight does not exist yet)');
// The sample is the REAL report: drawn by lib/da-report-view.js. This page must not carry a second copy of the layout.
ok(/HS\.daReportView/.test(script) && /\.mount\(host, sampleResponse\(\)/.test(script), 'the sample is mounted through HS.daReportView.mount, the view every customer report uses');
ok(!/daTypeChips|daStageLinks|daPlot|daStages|daMetrics|daFilterStatus|da-card|da-rhead|da-rsec|markerShape|TYPES\s*=|STAGES\s*=/.test(noComments),
  'no hand-built report layout remains on this page (chips, plot, stage cards and metrics all come from the view)');
const rows = [...script.matchAll(/\['s\d+',\s*'([a-z]+)',\s*'(approved|proposed|permitted)'/g)];
ok(rows.length >= 9, 'the sample carries at least 9 illustrative entries', rows.length);
ok(['residential', 'commercial', 'industrial', 'datacenter', 'infrastructure', 'civic'].every((k) => rows.some((r) => r[1] === k)), 'the sample shows each of the six canonical Types');
ok(['approved', 'proposed', 'permitted'].every((k) => rows.some((r) => r[2] === k)), 'the sample shows each of the three Stages (Type and Stage are separate fields)');
ok(!/source: \{ url: '/.test(script) && /url: null/.test(script), 'no sample entry carries a link: a fake official source URL would be a fabricated record reference');

console.log(fails ? '\n' + fails + ' FAILURE(S)' : '\nALL PASS');
process.exit(fails ? 1 : 0);
