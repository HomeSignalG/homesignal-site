// PDF permit-report connector input — turns a county's monthly "permits issued / applied / certificate of
// occupancy" PDF reports into CSV-shaped rows so the csv.ts pipeline (coverage gate, ZIP scoping, status map,
// geocode + fence, anti-fabrication) handles them unchanged. ADDITIVE: it is reached only from csv.ts when a
// registry entry declares `pdf_reports`; every other csv entry is byte-for-byte unchanged.
//
// First consumer: Larimer County, CO (larimer.gov/building/activity-reports), Crystal Reports PDFs, one block per
// permit. Nothing about the layout is hardcoded to a host: the block label set, the date label and the file-link
// pattern come from the registry entry (`pdf_reports`).
//
// PRIVACY: owner, engineer, applicant, contractor and tenant lines are NEVER read into a row. Only the permit
// number, parcel, type, work class, status, the stated date, size, valuation and the SITE address are kept.
// NO APPROXIMATED DATES: the date is the one the report states, with its own label; a block with no parseable
// date is dropped (counted), never dated from the file name or the month.

export interface PdfReportsConfig {
  /** Landing page that links the monthly PDFs (the stable page; PDF file names are irregular). */
  index_url: string;
  /** Anchor href substring that selects this entry's file kind, e.g. "-issued-permits.pdf". */
  link_suffix: string;
  /** How many most-recent monthly files to read (the page lists newest first). Default 6. */
  months?: number;
  /** The label of the date line in this file kind: "Issued Date" | "Applied Date" | "Finaled Date". */
  date_label: string;
}

export const PDF_ROW_COLUMNS = [
  "Permit", "Parcel", "PermitType", "WorkClass", "TypeWork", "Status", "Date", "SquareFeet", "Valuation",
  "Address", "City", "ZIP", "SourceFile",
] as const;

export type PdfRow = Record<(typeof PDF_ROW_COLUMNS)[number], string>;

/** Hrefs on the landing page that end with the entry's suffix, in page order (newest first), de-duplicated. */
export function pdfLinks(html: string, suffix: string, base: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const h = m[1].replace(/&amp;/g, "&");
    if (!h.toLowerCase().endsWith(suffix.toLowerCase())) continue;
    let abs: string;
    try { abs = new URL(h, base).toString(); } catch { continue; }
    if (!seen.has(abs)) { seen.add(abs); out.push(abs); }
  }
  return out;
}

const ADDR_RE = /^(.+?),\s*([^,]+?),\s*CO\s+(\d{5})(?:-\d{4})?$/;

function isoFromUs(v: string): string | null {
  const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const mo = +m[1], d = +m[2], y = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export interface ParseStats { blocks: number; kept: number; no_date: number; no_address: number; }

/** Parse the text of one monthly report (pages joined by "\n"). Line-oriented: each label owns its line. */
export function parsePermitBlocks(text: string, dateLabel: string, sourceFile: string): { rows: PdfRow[]; stats: ParseStats } {
  const rows: PdfRow[] = [];
  const stats: ParseStats = { blocks: 0, kept: 0, no_date: 0, no_address: 0 };
  const parts = text.split(/(?:^|\n)(?=Permit #:)/);
  for (const part of parts) {
    if (!part.startsWith("Permit #:")) continue;
    stats.blocks++;
    const lines = part.split("\n").map((l) => l.trim());
    const get = (label: string): string => {
      const pre = label + ":";
      for (const l of lines) {
        if (l.startsWith(pre)) {
          const v = l.slice(pre.length).trim();
          // a label with its value on the next line is not used by this layout; take what is on the line
          return v;
        }
      }
      return "";
    };
    const permit = get("Permit #");
    const iso = isoFromUs(get(dateLabel));
    if (!permit) continue;
    if (!iso) { stats.no_date++; continue; }
    let city = "", zip = "", street = "";
    for (const l of lines) {
      const a = l.match(ADDR_RE);
      if (a && /^\d/.test(a[1])) { street = a[1].trim(); city = a[2].trim(); zip = a[3]; break; }
    }
    if (!zip) { stats.no_address++; continue; }
    const type = get("Permit Type");
    const wc = get("Work Class");
    // Valuation line also carries fees: "Valuation: 60,174.28 Fees Req: ..." — keep only the valuation figure.
    const valLine = get("Valuation");
    const val = (valLine.match(/^([\d,]+(?:\.\d+)?)/) ?? [, ""])[1].replace(/,/g, "");
    rows.push({
      Permit: permit,
      Parcel: get("Parcel #"),
      PermitType: type,
      WorkClass: wc,
      TypeWork: type && wc ? `${type} - ${wc}` : "",
      Status: get("Permit Status"),
      Date: iso,
      SquareFeet: get("Square Feet").replace(/,/g, "").replace(/\.0+$/, ""),
      Valuation: val,
      Address: street,
      City: city,
      ZIP: zip,
      SourceFile: sourceFile,
    });
    stats.kept++;
  }
  return { rows, stats };
}

export type PdfTextFn = (bytes: Uint8Array) => Promise<string>;

/** Default extractor: unpdf (pdf.js build for edge runtimes). Imported lazily so Node-run offline tests, which
 *  inject their own extractor, never resolve the specifier. */
export const extractPdfText: PdfTextFn = async (bytes) => {
  const spec = "npm:unpdf@2.2.3";
  const mod = await import(/* @vite-ignore */ spec);
  const pdf = await mod.getDocumentProxy(bytes);
  const { text } = await mod.extractText(pdf, { mergePages: false });
  return (text as string[]).join("\n");
};

export interface LoadPdfDeps { fetch: typeof fetch; pdfText?: PdfTextFn; }
export interface LoadPdfResult { rows: Record<string, unknown>[]; files: string[]; failed: string[]; stats: ParseStats; }

/** Fetch the landing page, read the newest `months` files of this kind, return de-duplicated rows. A file that
 *  fails to fetch or parse is listed in `failed`; the load as a whole fails only when NO file could be read
 *  (an unreadable source is never presented as a verified empty one). */
export async function loadPdfReports(cfg: PdfReportsConfig, deps: LoadPdfDeps): Promise<LoadPdfResult> {
  const ua = { "User-Agent": "HomeSignal public-records refresh (contact: admin@homesignal.net)" };
  const idx = await deps.fetch(cfg.index_url, { headers: ua, signal: AbortSignal.timeout(30000) });
  if (!idx.ok) throw new Error(`HTTP ${idx.status} for ${cfg.index_url}`);
  const links = pdfLinks(await idx.text(), cfg.link_suffix, cfg.index_url).slice(0, cfg.months ?? 6);
  if (!links.length) throw new Error(`no ${cfg.link_suffix} links on ${cfg.index_url}`);
  const text = deps.pdfText ?? extractPdfText;
  const byKey = new Map<string, PdfRow>();
  const failed: string[] = [];
  const files: string[] = [];
  const stats: ParseStats = { blocks: 0, kept: 0, no_date: 0, no_address: 0 };
  for (const url of links) {
    try {
      const res = await deps.fetch(url, { headers: ua, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      const parsed = parsePermitBlocks(await text(buf), cfg.date_label, url.split("/").pop() ?? url);
      stats.blocks += parsed.stats.blocks; stats.kept += parsed.stats.kept;
      stats.no_date += parsed.stats.no_date; stats.no_address += parsed.stats.no_address;
      for (const r of parsed.rows) byKey.set(`${r.Permit}|${r.Date}`, r);
      files.push(url);
    } catch {
      failed.push(url);
    }
  }
  if (!files.length) throw new Error(`no ${cfg.link_suffix} file could be read (${failed.length} failed)`);
  return { rows: [...byKey.values()] as unknown as Record<string, unknown>[], files, failed, stats };
}
