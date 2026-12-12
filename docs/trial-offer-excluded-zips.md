# ZIPs excluded from the realtor trial offer

Dated: 2026-12-12. Founder decision, recorded here only. **This file changes no page and adds no flag.**
No ZIP is hidden, removed or given a new prompt; every ZIP below keeps its page and its registry row.

## The six ZIPs

| ZIP | Place (county) | Status | Why |
|---|---|---|---|
| 98013 | Burton (King) | `not_measured` | PO-box ZIP, no Census boundary |
| 98904 | Yakima (Yakima) | `not_measured` | PO-box ZIP, no Census boundary |
| 98920 | Brownstown (Yakima) | `not_measured` | PO-box ZIP, no Census boundary |
| 98511 | Tumwater (Thurston) | `not_measured` | PO-box ZIP, no Census boundary |
| 98397 | Longmire (Pierce) | `not_measured` | PO-box ZIP, no Census boundary |
| 98929 | Naches (Yakima) | **excluded pending USPS evidence** | Marked decommissioned only in a third-party dataset; its USPS status is not established |

Classification source: `docs/maps-coverage/fix4/no-boundary-zip-classification.csv`.

## What was tried, and what it found

- **Address-evidence test (2026-12-10 and 2026-12-11), read-only, counts only.** The test counted address points whose
  own ZIP field is the ZIP, and looked for at least 20 in one cluster.
  - 98013: 0 points in King County and 0 street edges in the Census file; Vashon addresses all read 98070.
  - 98904 and 98920: not in the City of Yakima address layer (it lists 23 ZIPs, neither is one); the Census file has 0 and 3 street edges.
  - 98511: 0 of 144,266 Thurston County address points. 98397: 0 Census street edges; the Pierce County address server was not readable.
  - None reached 20 points. No boundary was built, stored or wired for any of them.
- 32 other no-boundary Washington ZIPs could not be tested: Snohomish and Whatcom (no reachable public address service),
  Pierce (Cloudflare challenge) and Spokane (HTTP 403). They are **unchecked**, not zero, and stay `not_measured`.
  The test was stopped by decision; the challenge and the 403 are not worked around.

## What this does not decide

- The trial is a per-brokerage free-report allowance; no ZIP-level eligibility list exists in either repo. This file is the
  record of the decision. Enforcing it anywhere needs a separate, explicit change.
- Rule: a ZIP with no Census polygon is measured only by a founder-approved HomeSignal-derived boundary (CLAUDE.md section 5b).
  None exists for these six. No radius, centroid, bounding box or neighbour copy decides membership.
- 98929 stays excluded until USPS evidence of its status is on file. No USPS data is bought or licensed for this.
