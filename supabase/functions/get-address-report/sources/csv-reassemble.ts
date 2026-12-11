// PROPOSED (Phase 2 design, not committed): pre-parse helpers for line-oriented CSV exports whose
// free-text fields contain raw newlines or unescaped quotes (Deschutes County CDD export).
// Pure functions, no I/O, no privacy-sensitive logging: callers pass column NAMES only.

/** Expand {today-400d} / {today+3650d} in a URL into M/D/YYYY (the county export's date format).
 *  Any other {token} is left untouched so a typo fails loudly at fetch time. */
export function expandUrlDateTokens(url: string, now: Date = new Date()): string {
  return url.replace(/\{today([+-]\d{1,5})d\}/g, (_m, off: string) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + Number(off)));
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
  });
}

/** Join physical lines into logical records. A line that matches `startPattern` begins a new record;
 *  any other non-blank line is a continuation of the previous record (joined with one space).
 *  Continuation lines before the first record are counted, never kept. Returns the header line,
 *  the logical records and the number of orphan lines. */
export function reassembleRecords(text: string, startPattern: RegExp): { header: string; records: string[]; orphanLines: number } {
  // Split on \n only, then turn any remaining raw \r (a lone CR inside free text) into a space: the CSV
  // parser treats a bare \r as a row end, which would split one permit into two junk rows.
  const lines = text.split("\n").map((l) => l.replace(/\r$/, "").replace(/\r/g, " "));
  const header = lines.shift() ?? "";
  const records: string[] = [];
  let cur: string | null = null;
  let orphanLines = 0;
  for (const ln of lines) {
    if (startPattern.test(ln)) { if (cur !== null) records.push(cur); cur = ln; }
    else if (!ln.trim()) continue;
    else if (cur !== null) cur += " " + ln;
    else orphanLines++;
  }
  if (cur !== null) records.push(cur);
  return { header, records, orphanLines };
}

/** Split parsed rows into well-formed (exact header width) and malformed. Malformed rows are NOT
 *  repaired: only the permit ID (column `idIdx`) and the field count are kept for the log. */
export function splitMalformed(rows: string[][], width: number, idIdx: number): {
  ok: string[][]; malformed: { id: string; fields: number }[];
} {
  const ok: string[][] = [];
  const malformed: { id: string; fields: number }[] = [];
  for (const r of rows) {
    if (r.length === width) ok.push(r);
    else malformed.push({ id: String(r[idIdx] ?? "").slice(0, 40), fields: r.length });
  }
  return { ok, malformed };
}

/** The 5-digit ZIP at the END of a situs address ("... REDMOND, OR 97756"), else null. A 5-digit
 *  house number at the start can never match because the pattern is anchored to the end. */
export function situsZip(addr: string | null | undefined): string | null {
  return (String(addr ?? "").trim().match(/\b(97\d{3}|\d{5})(?:-\d{4})?\s*$/)?.[1]) ?? null;
}

/** First occurrence wins; later rows with the same key are returned as duplicates (flagged, not merged). */
export function dedupeByKey<T>(rows: T[], keyOf: (r: T) => string): { kept: T[]; duplicates: string[] } {
  const seen = new Set<string>();
  const kept: T[] = [];
  const duplicates: string[] = [];
  for (const r of rows) {
    const k = keyOf(r);
    if (seen.has(k)) { duplicates.push(k); continue; }
    seen.add(k); kept.push(r);
  }
  return { kept, duplicates };
}
