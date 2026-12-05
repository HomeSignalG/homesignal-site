// Which ZIP pages one verify-communities run walks. Pure, so it is unit-tested.
//   rotate = 'quarter': the ZIPs (sorted ascending) whose position mod 4 equals `quarter`, PLUS the fixed canary set. Position mod 4, not a
//   contiguous slice, so every quarter is spread over every state. Over four consecutive days each ZIP is walked once.
//   rotate = '' (or anything else): every ZIP. `sample` (> 0) then keeps only the first N, as before.
export function dayOfYearUTC(d = new Date()) {
  return Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
}
export function selectWalk(rows, { rotate = '', quarter = null, canary = [], sample = 0, now = new Date() } = {}) {
  const sorted = [...rows].sort((a, b) => (a.zip < b.zip ? -1 : a.zip > b.zip ? 1 : 0));
  if (rotate === 'quarter') {
    const q = quarter === null || quarter === undefined ? dayOfYearUTC(now) % 4 : ((Number(quarter) % 4) + 4) % 4;
    const canarySet = new Set(canary);
    const have = new Set(sorted.map((r) => r.zip));
    const missing = canary.filter((z) => !have.has(z));
    const walked = sorted.filter((r, i) => i % 4 === q || canarySet.has(r.zip));
    return { walked, quarter: q, canary_in_run: canary.length - missing.length, canary_missing: missing };
  }
  const walked = sample > 0 ? sorted.slice(0, sample) : sorted;
  return { walked, quarter: null, canary_in_run: 0, canary_missing: [] };
}
