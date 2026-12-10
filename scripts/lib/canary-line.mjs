// One closing line for the nightly walk: canary ZIPs walked, and failures that name a canary ZIP.
// A failure counts for a canary ZIP when its text contains that 5-digit ZIP as a whole word (every failure line names its ZIP).
export function canaryLine(walked, fails, canary) {
  const zipsIn = (f) => String(f).match(/\b\d{5}\b/g) || [];
  const walkedCanary = walked.filter((r) => canary.has(r.zip)).length;
  const hit = new Set();
  let n = 0;
  for (const f of fails) {
    const m = zipsIn(f).filter((z) => canary.has(z));
    if (m.length) { n += 1; m.forEach((z) => hit.add(z)); }
  }
  return `- Canary ZIPs walked: **${walkedCanary}** of ${canary.size}; canary failures: **${n}**` + (hit.size ? ` (${[...hit].sort().join(', ')})` : '');
}
