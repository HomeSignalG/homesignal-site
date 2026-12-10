// The programme year a record's publisher states (e.g. an agency's FiscalYear), carried beside the record as `source_year`.
// It is the publisher's own value, never a date, never a filing date and never a status: it exists so the stored rows can say which programme year
// a layer is serving (founder 2026-12-10, SD STIP follow-up). Only a four-digit year in 2000-2100 is kept; anything else contributes nothing.
export function sourceYearField(raw: unknown): { source_year?: string } {
  const t = String(raw ?? "").trim();
  if (!/^\d{4}$/.test(t)) return {};
  const n = Number(t);
  return n >= 2000 && n <= 2100 ? { source_year: t } : {};
}
