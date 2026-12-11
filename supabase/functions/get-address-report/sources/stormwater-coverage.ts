// CONSTRUCTION-STORMWATER COVERAGE RECORDS (founder ruling 2026-12-11, Arizona ADEQ AZPDES): two PURE functions, no I/O, no clock.
//
//   facilityNameVerdict(name)  → "private_home" | "keep" | "withhold"
//   coverageTitle(name, generic, endedOn) → the record text
//
// OPT-IN per registry entry (`stormwater_coverage`, arcgis connector). An entry that does not declare it behaves byte-for-byte as before.
//
// WHY. ADEQ's CGP / De Minimis layers carry a free-text FACILITY_NAME typed by the permittee. Most are organisations or projects ("TSMC", "Pyramid
// Peak WTP"), a few are a private person's home ("Crabtree Residence"). A civic page must not name a private home.
//   - "private_home": the name states a private dwelling. The WHOLE RECORD is dropped (counted, never named).
//   - "keep": the name carries an organisation or project marker, so it is kept as the record's title.
//   - "withhold": anything else (no marker). The record stays but the name is NOT kept: the title is the entry's generic text. Deny by default.
// The permit's ACTIVITY letter (A / I) is never read: the publisher has not defined it, and the stage is the entry's own status_const.
//
// A termination date, when the publisher states one, is written in the text as "Stormwater coverage ended on <date>". Never "completed",
// "built" or "finished": ending permit coverage says nothing about the work.

/** The word edge usable in JavaScript and PostgreSQL ARE alike (no \b). */
const E = "(?:^|[^a-z0-9])";
const X = "(?=[^a-z0-9]|$)";

/** A name that states a private dwelling. SINGULAR "residence" only: "The Residences at X" is a multi-unit development, and "Residence Inn" / "Residence Hall" are not homes. */
const HOME_PATTERNS: RegExp[] = [
  new RegExp(`${E}residence(?!\\s+(?:inn|hall|halls))${X}`, "i"),
  new RegExp(`${E}homestead${X}`, "i"),
  new RegExp(`${E}casita${X}`, "i"),
  new RegExp(`${E}guest\\s+house${X}`, "i"),
  new RegExp(`${E}single[- ]family${X}`, "i"),
  new RegExp(`${E}sfr${X}`, "i"),
  new RegExp(`${E}family\\s+trust${X}`, "i"),
  new RegExp(`${E}(?:living|revocable)\\s+trust${X}`, "i"),
];

/** Organisation / project markers. A name is kept only if it carries at least one, as a whole word. */
const ORG_WORDS = [
  "llc", "l\\.l\\.c\\.?", "inc\\.?", "incorporated", "corp\\.?", "corporation", "co\\.?", "company", "lp", "l\\.p\\.", "llp", "ltd\\.?",
  "district", "city", "town", "county", "state", "school", "schools", "university", "college", "hospital", "church",
  "project", "phase", "phases", "development", "subdivision", "preserve", "plant", "facility", "center", "centre", "park",
  "road", "rd", "highway", "hwy", "avenue", "ave", "street", "boulevard", "blvd", "parkway", "trail", "plaza", "station",
  "wtp", "wwtp", "pipeline", "apartments", "village", "villas", "community", "towers", "campus", "airport", "reservoir",
  "water", "power", "solar", "data", "mine", "quarry", "warehouse", "distribution", "industrial", "commercial", "retail",
];
const ORG_RE = new RegExp(`${E}(?:${ORG_WORDS.join("|")})${X}`, "i");

export type NameVerdict = "private_home" | "keep" | "withhold";

/** What may be done with a facility name. A home marker wins over an organisation marker ("Lindbergh Arena at Crabtree Residence" is a home). */
export function facilityNameVerdict(name: unknown): NameVerdict {
  const s = String(name ?? "").trim();
  if (!s) return "withhold";
  if (HOME_PATTERNS.some((re) => re.test(s))) return "private_home";
  return ORG_RE.test(s) ? "keep" : "withhold";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-05-26" → "May 26, 2026"; anything else → null (a date is never invented). */
export function humanDay(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""));
  if (!m) return null;
  const mi = Number(m[2]) - 1, d = Number(m[3]);
  if (mi < 0 || mi > 11 || d < 1 || d > 31) return null;
  return `${MONTHS[mi]} ${d}, ${m[1]}`;
}

const SUFFIX = "Stormwater coverage ended on ";
const LABEL_CAP = 120;   // the record label is cut at 120 characters (arcgis.ts), so the date text must survive the cut

/** The record text: the kept name or the generic title, then "Stormwater coverage ended on <date>" when the publisher states a termination date. */
export function coverageTitle(name: string | null, generic: string, endedOn: string | null): string {
  const base = (name ?? "").trim() || generic;
  const day = humanDay(endedOn);
  if (!day) return base;
  const tail = ` · ${SUFFIX}${day}`;
  return `${base.slice(0, Math.max(0, LABEL_CAP - tail.length)).trimEnd()}${tail}`;
}
