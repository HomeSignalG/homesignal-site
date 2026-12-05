// THE SOURCE'S OWN STATED SIZE (registry `size` block), shared by every connector so they carry it the same way.
//
// Why: the quality-of-life score (homesignal-ingest bluesky/lib/qol-score.mjs) ranks a record partly by how big it says it is, and a
// size the publisher already states in a column should be read from that column, not guessed from the title.
// The registry names the column per source (docs/size-schema in homesignal-ingest); this module reads it and decides nothing else.
//
// Rules, all pinned by test/size-field.test.mjs:
//  - 0, null, empty, negative and non-numeric all mean NOT STATED: nothing is emitted for that quantity (never a default, never a zero).
//  - A number in text ("1,200", " 600 ") is read; units text ("600 sq ft") is not guessed at: it is not stated.
//  - Only the columns the entry names are read. The scorer re-checks scope, units and plausibility; this module never normalizes units.
//  - A land area (`acres`) is emitted only with the entry's declared `scope` (project | parcel | parent_tract). Without one the area is dropped.
export type SizeScope = "project" | "parcel" | "parent_tract";
export interface SizeBlock {
  /** land area in acres */ acres?: string;
  /** number of lots */ lots?: string;
  /** number of dwelling units */ units?: string;
  /** building floor area in square feet */ sqft?: string;
  /** number of stories */ stories?: string;
  /** what the `acres` column describes; required with `acres` */ scope?: SizeScope;
}
export interface StatedSize { acres?: number; lots?: number; units?: number; sqft?: number; stories?: number; scope?: SizeScope; fields: Record<string, string> }

export const SIZE_KEYS = ["acres", "lots", "units", "sqft", "stories"] as const;
export const SIZE_SCOPES: readonly string[] = ["project", "parcel", "parent_tract"];

/** A positive finite number, or null for "not stated". */
export function statedNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  let n: number;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string") {
    const t = raw.trim().replace(/,/g, "");
    if (!/^\d+(\.\d+)?$/.test(t)) return null;
    n = Number(t);
  } else return null;
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** The field to spread into a connector's record: `{ size }`, or nothing when the source states no usable size on this row. */
export function sizeField(
  row: Record<string, unknown>,
  block: SizeBlock | undefined,
  read: (row: Record<string, unknown>, ref?: string) => unknown,
): { size?: StatedSize } {
  if (!block) return {};
  const out: StatedSize = { fields: {} };
  let any = false;
  for (const k of SIZE_KEYS) {
    const col = block[k];
    if (!col) continue;
    if (k === "acres" && !(block.scope && SIZE_SCOPES.includes(block.scope))) continue;
    const v = statedNumber(read(row, col));
    if (v === null) continue;
    out[k] = v; out.fields[k] = col; any = true;
    if (k === "acres") out.scope = block.scope;
  }
  return any ? { size: out } : {};
}
