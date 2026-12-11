// get-development-activity-report — request handling (Development Activity plan, Order G).
//
// The national Development Activity report as a JWT-protected server path. This file holds the LOGIC and reads no
// environment and calls no network: everything external arrives through `Deps`, so the whole request path is
// testable without Deno or a database (test/national-report-function.test.mjs).
//
// WHO MAY CALL IT is _shared/admin-gate.ts (`authorizeReportCaller`). The gateway's JWT check alone is not enough, because the public
// anon key is a validly signed token. Two callers pass:
//   an ADMIN (email in public.dashboard_admins): either view, never charged, nothing stored, exactly as before build step 5b;
//   a TRIAL MEMBER (public.evaluation_usage: an active, unexpired brokerage evaluation): the customer view only, with a page-minted
//     idempotency key. Anyone else is refused before the body is read.
//
// WHETHER A REPORT USES A REPORT FROM THE ALLOTMENT is _shared/credit-rule.ts (`creditDecision`, founder ruling R5), the one owner. Every answer
// that is a report or says why there is none carries its decision as `credit`. Only a member's report the rule charges is stored, and only
// through public.brokerage_report_issue (via _shared/report-snapshot.ts `issueBrokerageReport`), which stores the snapshot and the credit in ONE
// transaction, in the free evaluation's 100 or, when the brokerage's plan is paid, in the month's 100 (docs/brokerage-billing.sql: the database
// decides which; this file asks and reports). This function never calls the plain snapshot writer (`issueSnapshot`), so no report is stored
// without a credit; a structural test fails if it does. A retried key returns the first report, and only if it is about the same property (D-L6).
//
// THE PLAN (build step 11). A member's plan (public.billing_usage, read through _shared/billing-reads.ts `planSummary`: state, role, this month's
// figures, never an id) is read once per request and rides every member answer as `plan`. A trial that is complete, with no paid plan, can make
// no report; a paid plan whose month is complete can make no report either (`allotment_complete`). There is no overage and no extra purchase.
//
// THE RATE LIMIT (docs/report-rate-limit.sql). The entitlement limits what is STORED AND CHARGED; it does not limit what is ASKED, and a request the credit
// rule does not charge ("No data ingested", an address that cannot be found, an address outside coverage) is free work for the geocoder and the spatial
// reads. So a signed-in member's report request takes one from the person's and the brokerage's windows (`deps.rateClaim`, the database's decision) AFTER
// the request is validated and BEFORE the geocoder is asked, and a full window answers 429 `rate_limited` with how long to wait. A refused request consumed
// nothing. A claim that cannot be made answers 502 and never goes on to the geocoder (fails closed). It does not touch the 100 free or the 100 paid, and it
// is not applied to an admin, to the list/open reads, or to a request refused earlier (an invalid body, a spent trial).
//
// SAVED REPORTS (build step 6). A trial member may also LIST their brokerage's stored reports (`{ action: 'list' }`) and REOPEN one by its
// permanent id (`{ action: 'open', report_id }`). Both are reads through the one membership resolver (public.evaluation_reports_of and
// public.evaluation_report_open): they reach neither the engine, the geocoder, the credit rule nor the issue function, so opening a report
// can never charge, store or recompute anything, and the text shown is the text that was stored. An id that is not one of the caller's own
// brokerage's reports is "not found", the same for another brokerage's and for an unknown one.
import {
  assemble, parseRadius, RECENT_DAYS, REPORT_RADIUS_MI, REPORT_VERSION, validateAttribution,
} from '../_shared/national-report.ts';
import type { Jurisdiction } from '../_shared/source-applicability.ts';
import { readReportInputs } from '../_shared/report-run.ts';
import { creditDecision, CREDIT_RULE_VERSION } from '../_shared/credit-rule.ts';
import { authorizeReportCaller, trialSummary, MAX_BODY_BYTES, ALLOWED_ORIGINS, readBounded, reply, TOO_LARGE, corsFor } from '../_shared/admin-gate.ts';
import type { TrialState } from '../_shared/admin-gate.ts';
import { AllotmentComplete, EvaluationComplete, NotEntitled } from '../_shared/report-snapshot.ts';
import { planSummary } from '../_shared/billing-reads.ts';
import type { BillingUsage } from '../_shared/billing-reads.ts';
import type { RateVerdict } from '../_shared/rate-reads.ts';
import { UUID } from '../_shared/evaluation-reads.ts';
import { ArchiveInvalid, ARCHIVE_MAX_IDS, SavedReportNotFound } from '../_shared/evaluation-reads.ts';
import type { OpenedReport, ReportHeader, SavedReport } from '../_shared/evaluation-reads.ts';
import type { EvaluationIssue, PrivateContext } from '../_shared/report-snapshot.ts';
import { DataUnavailable } from '../_shared/service-rest.ts';
import { handleZipTrial } from './zip-trial.ts';
import type { ZipTrial } from '../_shared/admin-gate.ts';
import type {
  LedgerProject, ProjectRow, RadiusRow, ReportableEvent, SourceHealth, View,
} from '../_shared/national-report.ts';

export { MAX_BODY_BYTES, ALLOWED_ORIGINS, DataUnavailable };
export { RADIUS_ROW_LIMIT } from '../_shared/report-reads.ts';

export type Geocoded = { matchedAddress: string; lat: number; lng: number; zip: string };

export type Deps = {
  now: () => Date;
  attribution: unknown;
  authenticate: (token: string) => Promise<{ email: string } | null>;
  isAdmin: (email: string) => Promise<boolean>;
  geocode: (address: string) => Promise<Geocoded | null>;
  zipSupported: (zip: string) => Promise<boolean>;
  radius: (lat: number, lng: number, radiusMi: number) => Promise<RadiusRow[]>;
  hydrate: (keys: string[]) => Promise<ProjectRow[]>;
  jurisdictions?: (zip: string) => Promise<Jurisdiction[]>;
  ledger: (keys: string[]) => Promise<LedgerProject[]>;
  events: (keys: string[], sinceDay: string) => Promise<ReportableEvent[]>;
  health: (families: string[]) => Promise<SourceHealth[]>;
  // the trial (build step 5b)
  trialOf: (userId: string) => Promise<TrialState | null>;
  /** A person's own approved 10-report trial by their confirmed email (docs/trial-requests.sql). Optional: without it nobody has one. */
  zipTrialOf?: (email: string) => Promise<ZipTrial | null>;
  /** The reports a 10-report trial has already made, and the one atomic "record this one and take one from the trial". */
  zipTrialRunGet?: (trialId: string, addressHash: string) => Promise<Record<string, unknown> | null>;
  zipTrialConsume?: (trialId: string, zip: string, addressHash: string, body: Record<string, unknown>) => Promise<{ replayed: boolean; body?: Record<string, unknown>; reports_remaining: number }>;
  /** The member's plan (build step 11): public.billing_usage by auth user id. Null when the person is not a member of any account. */
  planOf: (userId: string) => Promise<BillingUsage | null>;
  /** The report rate limit (docs/report-rate-limit.sql): take one request from the person's and the brokerage's windows, or learn one is full. Throws DataUnavailable when it cannot say. */
  rateClaim: (userId: string) => Promise<RateVerdict>;
  issue: (userId: string, idempotencyKey: string, intelligence: Record<string, unknown>, privateContext: PrivateContext | null,
    opts: { reportVersion: string; engineInputs: Record<string, unknown> }) => Promise<EvaluationIssue>;
  storedReport: (reportId: string) => Promise<string | null>;
  contextMatches: (contextId: string, address: string) => Promise<'match' | 'mismatch' | 'unknown'>;
  // saved reports (build step 6)
  /** The caller's reports not removed from their own list, or (archived) the ones they removed. Filtered by the database, never by the page. */
  savedReports: (userId: string, archived?: boolean) => Promise<SavedReport[]>;
  /** Remove reports from the caller's own list (true) or restore them (false), all or nothing; returns how many rows this call changed. Writes no ledger, snapshot, share or watch. */
  archiveReports: (userId: string, reportIds: string[], archived: boolean) => Promise<number>;
  openSavedReport: (userId: string, reportId: string) => Promise<OpenedReport | null>;
  /** The address and client label a stored report was made for, while the private layer still keeps them; null once they have been purged. */
  subjectOf: (contextId: string | null) => Promise<{ address: string | null; label: string | null }>;
  // the header (build step 7): the brokerage's name and the person's own, read when a report is shown and stored nowhere
  headerOf: (userId: string) => Promise<ReportHeader>;
};

/** The longest client label a request may carry, and the longest one a stored report shows. */
export const LABEL_MAX = 80;

/** A random (v4) UUID the trial page mints once per report request, and repeats only when it retries that same request. */
const IDEMPOTENCY_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The geocoder itself could not be reached (distinct from "no match"). */
export class GeocoderUnavailable extends Error {}

export function capability() {
  return {
    product: 'HOMESIGNAL DEVELOPMENT ACTIVITY',
    method: 'POST { address, radius_mi?, view?, label?, idempotency_key? } | { action: "list", archived? } | { action: "open", report_id } | { action: "archive" | "restore", report_ids }',
    radius_mi: [REPORT_RADIUS_MI],
    recent_days: RECENT_DAYS,
    access: 'signed-in: an internal admin (dashboard_admins), or an invited trial member with an active trial (customer view only).',
    stores_reports: 'only a member\'s report that uses a report from the allotment (credit rule): a free one, or one of the paid month\'s; never an admin report',
    saved_reports: 'list: the stored reports of a trial member\'s trial that they have not removed from their own list (archived: true, the ones they removed); open: one of them by its id, as stored, never charged; archive / restore: take reports off or put them back on the caller\'s own list, changing nothing else',
    credit_rule: CREDIT_RULE_VERSION,
    rate_limit: 'a signed-in member\'s report requests are rate limited; a full window answers 429 rate_limited with retry_after_seconds (the limits are set in the database)',
  };
}

export function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export function makeHandler(deps: Deps) {
  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsFor(req) });
    if (req.method === 'GET') return reply(req, capability());
    if (req.method !== 'POST') return reply(req, { error: 'GET for the capability, POST to generate' }, 405);

    // 1. who is asking — the one shared gate: a signed-in user, then an admin or an active trial member
    const caller = await authorizeReportCaller(req, deps);
    if (caller instanceof Response) return caller;
    // a person's own 10-report trial is its own path (zip-trial.ts): locked to one ZIP, never stored in the brokerage's snapshot or credit ledger
    if (caller.kind === 'zip_trial') return handleZipTrial(req, deps, caller.trial);
    const trial = caller.kind === 'trial' ? caller : null;

    // 2. what they asked — bounded, validated, and nothing unknown accepted
    const raw = await readBounded(req);
    if (raw === TOO_LARGE) return reply(req, { error: 'request_too_large' }, 413);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return reply(req, { error: 'invalid_request' }, 400);
    const b = raw as Record<string, unknown>;
    // the member's plan (build step 11), read once: it rides every member answer, and a paid plan changes who may make a report
    let plan: BillingUsage | null = null;
    if (trial) {
      try { plan = await deps.planOf(trial.userId); } catch { return reply(req, { error: 'data_unavailable' }, 502); }
    }
    const planInfo = trial ? { plan: planSummary(plan) } : {};
    const paid = plan?.state === 'paid';
    // saved reports (build step 6): a request with an action reads what is already stored, and carries nothing else
    if (b.action !== undefined) {
      if (b.action !== 'list' && b.action !== 'open' && b.action !== 'archive' && b.action !== 'restore') return reply(req, { error: 'invalid_request', detail: 'action' }, 400);
      const allowed = b.action === 'open' ? ['action', 'report_id'] : b.action === 'list' ? ['action', 'archived'] : ['action', 'report_ids'];
      const extra = Object.keys(b).filter((k) => !allowed.includes(k));
      if (extra.length) return reply(req, { error: 'invalid_request', detail: 'unknown field: ' + extra[0] }, 400);
      // only a trial member has a brokerage's stored reports; an admin's reports are never stored
      if (!trial) return reply(req, { error: 'forbidden' }, 403);
      try {
        if (b.action === 'archive' || b.action === 'restore') {
          // the caller's OWN list: the user id is the verified sign-in's, never a field of the request
          const ids = b.report_ids;
          if (!Array.isArray(ids) || ids.length < 1 || ids.length > ARCHIVE_MAX_IDS || !ids.every((x) => typeof x === 'string' && UUID.test(x))) {
            return reply(req, { error: 'invalid_request', detail: 'report_ids' }, 400);
          }
          const changed = await deps.archiveReports(trial.userId, ids as string[], b.action === 'archive');
          return reply(req, { status: 'OK', action: b.action, requested: new Set((ids as string[]).map((x) => x.toLowerCase())).size, changed, trial: trialSummary(trial.trial), ...planInfo });
        }
        if (b.action === 'list') {
          if (b.archived !== undefined && typeof b.archived !== 'boolean') return reply(req, { error: 'invalid_request', detail: 'archived' }, 400);
          const archived = b.archived === true;
          const rows = await deps.savedReports(trial.userId, archived);
          const reports = await Promise.all(rows.map(async (r) => ({
            report_id: r.report_id, number: r.number, generated_at: r.generated_at, address: (await deps.subjectOf(r.private_context_id)).address,
          })));
          return reply(req, { status: 'OK', archived, reports, trial: trialSummary(trial.trial), ...planInfo });
        }
        if (typeof b.report_id !== 'string' || !UUID.test(b.report_id)) return reply(req, { error: 'invalid_request', detail: 'report_id' }, 400);
        const opened = await deps.openSavedReport(trial.userId, b.report_id);
        if (!opened) return reply(req, { error: 'not_found' }, 404);
        let stored: { coverage?: { state?: string } } | null;
        try { stored = JSON.parse(opened.body); } catch { throw new DataUnavailable('stored report'); }
        if (!stored || typeof stored !== 'object') throw new DataUnavailable('stored report');
        // the header is the viewer's own and is read now (build step 7): the stored report holds neither a name nor a label
        const subject = await deps.subjectOf(opened.private_context_id);
        const header = await deps.headerOf(trial.userId);
        return reply(req, {
          status: 'OK', coverage_state: stored.coverage?.state ?? null, report: stored,
          stored: true, reopened: true, report_id: opened.report_id, number: opened.number, generated_at: opened.generated_at,
          address: subject.address, client_label: subject.label, header, charged: false, trial: trialSummary(trial.trial), ...planInfo,
        });
      } catch (e) {
        if (e instanceof SavedReportNotFound) return reply(req, { error: 'not_found' }, 404);
        if (e instanceof ArchiveInvalid) return reply(req, { error: 'invalid_request', detail: 'report_ids' }, 400);
        if (e instanceof DataUnavailable) return reply(req, { error: 'data_unavailable' }, 502);
        return reply(req, { error: 'internal' }, 500);
      }
    }
    // a trial whose 100 free reports are used can make no more unless the brokerage has paid, and a paid month whose 100 are used can make no
    // more: refused here, before anything is read, geocoded or charged
    if (trial && trial.complete && !paid) return reply(req, { error: 'evaluation_complete', trial: trialSummary(trial.trial), ...planInfo }, 403);
    if (trial && paid && plan!.credits_remaining <= 0) return reply(req, { error: 'allotment_complete', trial: trialSummary(trial.trial), ...planInfo }, 403);
    const unknown = Object.keys(b).filter((k) => !['address', 'radius_mi', 'view', 'label', 'idempotency_key'].includes(k));
    if (unknown.length) return reply(req, { error: 'invalid_request', detail: 'unknown field: ' + unknown[0] }, 400);
    const address = typeof b.address === 'string' ? b.address.trim() : '';
    if (address.length < 8 || address.length > 200 || address.indexOf(' ') < 0) return reply(req, { error: 'invalid_request', detail: 'address' }, 400);
    // 100526 plan, ruling 7: a report is always 0.5 mile. `radius_mi` may be omitted or say 0.5; anything else is refused.
    const radius = b.radius_mi === undefined ? REPORT_RADIUS_MI : parseRadius(b.radius_mi);
    if (radius !== REPORT_RADIUS_MI) return reply(req, { error: 'invalid_request', detail: 'radius_mi must be ' + REPORT_RADIUS_MI }, 400);
    const view = (b.view === undefined ? 'customer' : b.view) as View;
    if (view !== 'customer' && view !== 'internal') return reply(req, { error: 'invalid_request', detail: 'view' }, 400);
    // a trial member sees exactly what a paying customer sees, and nothing an internal view would show
    if (trial && view !== 'customer') return reply(req, { error: 'forbidden' }, 403);
    // a trial report needs the page's key, so a retried request can never be charged twice; an admin report stores nothing and takes none
    let idempotencyKey: string | null = null;
    if (b.idempotency_key !== undefined || trial) {
      if (!trial) return reply(req, { error: 'invalid_request', detail: 'idempotency_key is for trial reports' }, 400);
      if (typeof b.idempotency_key !== 'string' || !IDEMPOTENCY_KEY.test(b.idempotency_key)) return reply(req, { error: 'invalid_request', detail: 'idempotency_key' }, 400);
      idempotencyKey = b.idempotency_key;
    }
    const trialInfo = trial ? { trial: trialSummary(trial.trial), ...planInfo } : {};
    let label: string | undefined;
    if (b.label !== undefined) {
      if (typeof b.label !== 'string' || b.label.length > LABEL_MAX) return reply(req, { error: 'invalid_request', detail: 'label' }, 400);
      label = b.label.trim() || undefined;
    }

    try {
      const attribution = validateAttribution(deps.attribution); // a malformed file fails the request: a required credit is never dropped

      // 2b. the rate limit: a member's request that has passed validation takes one from the person's and the brokerage's windows BEFORE any work is
      // done for it. A refusal consumed nothing; a claim that cannot be made is DataUnavailable (502) and the geocoder is never asked.
      if (trial) {
        const verdict = await deps.rateClaim(trial.userId);
        if (!verdict.allowed) {
          const limited = reply(req, {
            error: 'rate_limited', retry_after_seconds: verdict.retryAfterSeconds, limited_by: verdict.limitedBy, ...trialInfo,
          }, 429);
          limited.headers.set('Retry-After', String(verdict.retryAfterSeconds));
          return limited;
        }
      }

      // 3. resolve the address, then the ZIP — before any credit-shaped decision
      const g = await deps.geocode(address);
      if (!g) return reply(req, { status: 'ADDRESS_NOT_RESOLVED', report: null, stored: false, credit: creditDecision({ status: 'ADDRESS_NOT_RESOLVED' }), ...trialInfo });
      const supported = await deps.zipSupported(g.zip);
      if (!supported) return reply(req, { status: 'OUTSIDE_COVERAGE', zip: g.zip, report: null, stored: false, credit: creditDecision({ status: 'OUTSIDE_COVERAGE' }), ...trialInfo });

      // the header a trial member's report carries (build step 7): read now, before anything is charged, so a failed read is a 502 that
      // used no free report. Presentation only: it is sent with the response and written nowhere.
      const headerInfo = trial ? { header: await deps.headerOf(trial.userId) } : {};

      // 4. the canonical reads: the ONE ordering of them, shared with the Watch (_shared/report-run.ts)
      const { rows, projects, ledger, events, health, applicable_families, category_coverage } = await readReportInputs(deps, { lat: g.lat, lng: g.lng, radiusMi: radius, now: deps.now(), zip: g.zip });

      // 5. compose
      const out = assemble({
        now: deps.now(), view, zip_supported: true, radius_mi: radius, attribution,
        subject: { address, matched_address: g.matchedAddress, lat: g.lat, lng: g.lng, zip: g.zip, ...(label ? { label } : {}) },
        rows, projects, ledger, events, health, applicable_families, category_coverage,
      });
      const storable = out.storage_blockers.length === 0;
      // whether this report uses one of the free reports: the ONE rule (founder ruling R5). An admin is never charged and nothing is stored
      // for one; a trial report that the rule does not charge ("No data ingested", a report that cannot be stored) is also stored nowhere
      const credit = creditDecision({ status: 'OK', view, activity: out.intelligence?.activity, storable });
      if (!trial || !credit.uses_report) {
        return reply(req, {
          status: 'OK',
          coverage_state: out.coverage_state,
          report: out.intelligence,
          // for this response only: measured from the subject, so never part of the permanent report
          render: out.renderOnly,
          stored: false,
          report_id: null,
          storable,
          storage_blockers: out.storage_blockers,
          credit,
          charged: false,
          ...trialInfo,
          ...headerInfo,
        });
      }

      // 6. a member's report that uses a report from the allotment: stored and charged in ONE database transaction (brokerage_report_issue)
      let issued: EvaluationIssue;
      try {
        issued = await deps.issue(trial.userId, idempotencyKey!, out.intelligence!, out.privateContext,
          { reportVersion: REPORT_VERSION, engineInputs: out.engineInputs! });
      } catch (e) {
        // a refusal stores nothing and charges nothing, and returns no report (a report given anyway would be a free report)
        if (e instanceof EvaluationComplete) return reply(req, { error: 'evaluation_complete' }, 403);
        if (e instanceof AllotmentComplete) return reply(req, { error: 'allotment_complete' }, 403);
        if (e instanceof NotEntitled) return reply(req, { error: 'forbidden' }, 403);
        throw e;
      }
      // which allotment the report used is the database's answer. A free report moves the trial's figures; a paid one moves the month's and
      // leaves the trial as it was (the free reports do not count toward the plan, founder 2026-10-02).
      const c = issued.credit;
      const used = c.allotment === 'paid'
        ? { allotment: 'paid', trial: trialSummary(trial.trial),
            plan: { ...planSummary(plan), state: 'paid', credit_limit: c.credits_used + c.credits_remaining, credits_used: c.credits_used, credits_remaining: c.credits_remaining, period_ends_at: c.period_ends_at } }
        : { allotment: 'trial', trial: { status: c.evaluation_status, credits_used: c.credits_used, credits_remaining: c.credits_remaining }, ...planInfo };
      if (issued.replayed) {
        // the key was already charged: the answer is the FIRST report, and only if it is about this same property (D-L6)
        const same = issued.private_context_id ? await deps.contextMatches(issued.private_context_id, address) : 'unknown';
        if (same !== 'match') return reply(req, { error: 'idempotency_key_reused' }, 409);
        const body = await deps.storedReport(issued.report_id);
        if (body === null) throw new DataUnavailable('stored report');
        const stored = JSON.parse(body);
        return reply(req, {
          status: 'OK', coverage_state: stored?.coverage?.state ?? out.coverage_state, report: stored, render: out.renderOnly,
          stored: true, report_id: issued.report_id, storable: true, storage_blockers: [], credit, charged: false, replayed: true, ...used, ...headerInfo,
        });
      }
      return reply(req, {
        status: 'OK', coverage_state: out.coverage_state, report: issued.report, render: out.renderOnly,
        stored: true, report_id: issued.report_id, storable: true, storage_blockers: [], credit, charged: true, replayed: false, ...used, ...headerInfo,
      });
    } catch (e) {
      if (e instanceof GeocoderUnavailable) return reply(req, { error: 'geocoder_unavailable' }, 502);
      if (e instanceof DataUnavailable) return reply(req, { error: 'data_unavailable' }, 502);
      return reply(req, { error: 'internal' }, 500); // never the message: it can carry the address
    }
  };
}
