// A PERSON'S OWN 10-REPORT TRIAL, as a caller of the national report (docs/trial-requests.sql). Separate from the brokerage trial on purpose: it shares
// no table, never touches the brokerage's snapshot, credit ledger or saved list, and it is locked to the ONE ZIP the founder approved.
//
// What is decided here, and nothing else: the access check. The report itself is the SAME canonical path as every other caller: the one geocoder,
// the one ZIP-coverage read, `readReportInputs`, `assemble`, and the one credit rule (`creditDecision`). Whether a trial member is still entitled is
// asked of the database TWICE: by the gate before anything is read (status approved, email confirmed by the emailed link, signed in with that email),
// and again under a row lock by `trial_consume`, which is also the only thing that subtracts a report.
//
// A report costs one only when it is NEW: a property already reported is returned as stored and costs nothing. A report the credit rule does not
// charge ("No data ingested", an address HomeSignal cannot find) costs nothing either, and is stored nowhere.
import { assemble, norm, parseRadius, REPORT_RADIUS_MI, validateAttribution } from '../_shared/national-report.ts';
import { readReportInputs } from '../_shared/report-run.ts';
import { creditDecision } from '../_shared/credit-rule.ts';
import { readBounded, reply, TOO_LARGE } from '../_shared/admin-gate.ts';
import type { ZipTrial } from '../_shared/admin-gate.ts';
import { DataUnavailable } from '../_shared/service-rest.ts';
import { sha256Hex, TrialRefused } from '../_shared/trial-request.ts';
import { GeocoderUnavailable } from './handler.ts';
import type { Deps } from './handler.ts';

const FIELDS = ['address', 'radius_mi', 'view', 'label', 'idempotency_key'];

export async function handleZipTrial(req: Request, deps: Deps, trial: ZipTrial): Promise<Response> {
  const left = (remaining: number) => ({ zip_trial: { zip: trial.zip, reports_remaining: remaining } });
  if (!deps.zipTrialRunGet || !deps.zipTrialConsume) return reply(req, { error: 'forbidden' }, 403);

  const raw = await readBounded(req);
  if (raw === TOO_LARGE) return reply(req, { error: 'request_too_large' }, 413);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return reply(req, { error: 'invalid_request' }, 400);
  const b = raw as Record<string, unknown>;
  // a trial has no saved list, shares, watches or archive: only a new request for a report
  if (b.action !== undefined) return reply(req, { error: 'forbidden' }, 403);
  const unknown = Object.keys(b).filter((k) => !FIELDS.includes(k));
  if (unknown.length) return reply(req, { error: 'invalid_request', detail: 'unknown field: ' + unknown[0] }, 400);
  const address = typeof b.address === 'string' ? b.address.trim() : '';
  if (address.length < 8 || address.length > 200 || address.indexOf(' ') < 0) return reply(req, { error: 'invalid_request', detail: 'address' }, 400);
  const radius = b.radius_mi === undefined ? REPORT_RADIUS_MI : parseRadius(b.radius_mi);
  if (radius !== REPORT_RADIUS_MI) return reply(req, { error: 'invalid_request', detail: 'radius_mi must be ' + REPORT_RADIUS_MI }, 400);
  if (b.view !== undefined && b.view !== 'customer') return reply(req, { error: 'forbidden' }, 403); // a trial sees what a customer sees
  let label: string | undefined;
  if (b.label !== undefined) {
    if (typeof b.label !== 'string' || b.label.length > 80) return reply(req, { error: 'invalid_request', detail: 'label' }, 400);
    label = b.label.trim() || undefined;
  }

  try {
    const attribution = validateAttribution(deps.attribution);

    // the address, then its ZIP — before anything is charged or stored
    const g = await deps.geocode(address);
    if (!g) return reply(req, { status: 'ADDRESS_NOT_RESOLVED', report: null, stored: false, credit: creditDecision({ status: 'ADDRESS_NOT_RESOLVED' }), ...left(trial.remaining) });
    // THE ZIP LOCK: the trial is for the ZIP the founder approved, whatever address is typed
    if (g.zip !== trial.zip) return reply(req, { error: 'zip_not_in_trial', zip: g.zip, ...left(trial.remaining) }, 403);
    if (!(await deps.zipSupported(g.zip))) return reply(req, { status: 'OUTSIDE_COVERAGE', zip: g.zip, report: null, stored: false, credit: creditDecision({ status: 'OUTSIDE_COVERAGE' }), ...left(trial.remaining) });

    // a property already reported is shown as stored: no recomputing, no report used, even when none are left
    const addressHash = await sha256Hex(trial.id + '|' + norm(g.matchedAddress));
    const stored = await deps.zipTrialRunGet!(trial.id, addressHash);
    if (stored) {
      return reply(req, { status: 'OK', coverage_state: (stored as { coverage?: { state?: string } }).coverage?.state ?? null, report: stored, stored: true, replayed: true, charged: false, ...left(trial.remaining) });
    }
    if (trial.remaining <= 0) return reply(req, { error: 'trial_complete', ...left(0) }, 403);

    const { rows, projects, ledger, events, health, applicable_families, category_coverage } = await readReportInputs(deps, { lat: g.lat, lng: g.lng, radiusMi: radius, now: deps.now(), zip: g.zip });
    const out = assemble({
      now: deps.now(), view: 'customer', zip_supported: true, radius_mi: radius, attribution,
      subject: { address, matched_address: g.matchedAddress, lat: g.lat, lng: g.lng, zip: g.zip, ...(label ? { label } : {}) },
      rows, projects, ledger, events, health, applicable_families, category_coverage,
    });
    const credit = creditDecision({ status: 'OK', view: 'customer', activity: out.intelligence?.activity, storable: out.storage_blockers.length === 0 });
    const common = { status: 'OK', coverage_state: out.coverage_state, render: out.renderOnly, credit };
    if (!credit.uses_report) {
      return reply(req, { ...common, report: out.intelligence, stored: false, charged: false, storable: out.storage_blockers.length === 0, storage_blockers: out.storage_blockers, ...left(trial.remaining) });
    }

    // a NEW report: record it and take one from the trial in ONE transaction, re-checking the trial under a lock
    let used: { replayed: boolean; body?: Record<string, unknown>; reports_remaining: number };
    try { used = await deps.zipTrialConsume!(trial.id, g.zip, addressHash, out.intelligence!); }
    catch (e) {
      if (e instanceof TrialRefused && e.message.includes('TRIAL_COMPLETE')) return reply(req, { error: 'trial_complete', ...left(0) }, 403);
      if (e instanceof TrialRefused && e.message.includes('NOT_ENTITLED')) return reply(req, { error: 'forbidden' }, 403);
      throw e;
    }
    if (used.replayed) return reply(req, { ...common, report: used.body, stored: true, replayed: true, charged: false, ...left(used.reports_remaining) });
    return reply(req, { ...common, report: out.intelligence, stored: true, replayed: false, charged: true, ...left(used.reports_remaining) });
  } catch (e) {
    if (e instanceof GeocoderUnavailable) return reply(req, { error: 'geocoder_unavailable' }, 502);
    if (e instanceof DataUnavailable) return reply(req, { error: 'data_unavailable' }, 502);
    return reply(req, { error: 'internal' }, 500); // never the message: it can carry the address
  }
}
